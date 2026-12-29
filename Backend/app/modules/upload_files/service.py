"""PDF question import workflow and database persistence."""

from fastapi import HTTPException
from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.modules.exam.models import Question, QuestionOption
from app.modules.upload_files import pdf_questions

MAX_PDF_BYTES = 20 * 1024 * 1024
MAX_QUESTIONS = 500


def import_questions_pdf(db: Session, pdf_bytes: bytes, set_name: str) -> dict:
    """Extract, structure, validate, and atomically persist questions from a PDF."""
    if len(pdf_bytes) > MAX_PDF_BYTES:
        raise HTTPException(status_code=413, detail="PDF must be 20 MB or smaller")
    try:
        raw_text = pdf_questions.extract_pdf_text(pdf_bytes)
        coding_records = pdf_questions.parse_coding_questions(raw_text)
        coding_start = pdf_questions.CODING_SECTION.search(raw_text)
        mcq_source = raw_text[:coding_start.start()] if coding_start else raw_text
        has_mcq_questions = bool(pdf_questions.QUESTION_START.search(mcq_source))
        records = pdf_questions.parse_questions(raw_text) if has_mcq_questions else []
        if not records and not coding_records:
            raise ValueError("No supported MCQ or coding questions found")
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if len(records) + len(coding_records) > MAX_QUESTIONS:
        raise HTTPException(status_code=422, detail=f"A PDF can contain at most {MAX_QUESTIONS} questions")

    all_records = [*records, *coding_records]
    numbers = [record["question_no"] for record in all_records]
    section_slots = [
        and_(
            Question.section_name == record["section_name"],
            Question.question_number == record["question_number"],
        )
        for record in all_records
    ]
    existing = db.execute(
        select(Question.section_name, Question.question_number).where(
            Question.set_name == set_name, or_(*section_slots)
        )
    ).all()
    if existing:
        raise HTTPException(
            status_code=409,
            detail=f"Questions already exist in set {set_name}: {existing}",
        )

    try:
        for record in records:
            db.add(Question(
                set_name=set_name,
                section_name=record["section_name"],
                question_number=record["question_number"],
                question_text=record["question_text"],
                question_type="MCQ",
                marks=1,
                options=[QuestionOption(
                    option_label=option["option_label"],
                    option_text=option["option_text"],
                    is_correct=option["option_label"] == record["correct_option"],
                ) for option in record["options"]],
            ))
        for record in coding_records:
            db.add(Question(
                set_name=set_name,
                section_name=record["section_name"],
                question_number=record["question_number"],
                question_text=record["question_text"],
                question_type="Coding",
                marks=2,
                options=[],
            ))
        db.commit()
    except Exception:
        db.rollback()
        raise

    return {"set_name": set_name, "questions": numbers}
