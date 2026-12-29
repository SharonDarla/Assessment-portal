from datetime import datetime
from decimal import Decimal
import logging
from fastapi import HTTPException
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from app.modules.exam.models import CodingTestCase, Question, QuestionOption, SetAssignment
from app.modules.save_and_next.models import StudentAnswer
from app.modules.students.models import ExamRegistration

ALLOWED_SECTIONS = {"technical", "logical", "verbal", "coding"}
SECTION_ORDER = ("technical", "logical", "verbal", "coding")
logger = logging.getLogger(__name__)


def mark_unanswered_skipped(db: Session, registration_id: int, set_name: str, section_name: str | None = None):
    """Persist unanswered questions as skipped so they are not left in progress."""
    query = db.query(Question).filter(Question.set_name == set_name)
    if section_name:
        query = query.filter(func.lower(Question.section_name) == section_name)
    questions = query.all()
    existing_answers = {
        row.question_id: row for row in db.query(StudentAnswer).filter(
            StudentAnswer.registration_id == registration_id,
            StudentAnswer.question_id.in_([q.question_id for q in questions]),
        ).all()
    } if questions else {}
    for question in questions:
        answer = existing_answers.get(question.question_id)
        if answer is not None and (answer.option_id is not None or answer.submitted_code is not None):
            continue
        if answer is None:
            answer = StudentAnswer(registration_id=registration_id, question_id=question.question_id)
            db.add(answer)
        answer.option_id = None
        answer.submitted_code = None
        answer.question_type = "Skipped"
        answer.answered_at = datetime.utcnow()
        answer.score = Decimal("0")


def auto_submit_exam(db: Session, registration_id: int, reason: str = "violation_limit"):
    """Persist an exam termination initiated by the client, such as violations."""
    try:
        registration = (
            db.query(ExamRegistration)
            .filter(ExamRegistration.registration_id == registration_id)
            .with_for_update()
            .first()
        )
        if registration is None:
            raise HTTPException(status_code=404, detail="Exam registration not found")
        if registration.submitted_at is None:
            assignment = db.query(SetAssignment).filter(
                SetAssignment.registration_id == registration_id
            ).first()
            if assignment and assignment.set_name:
                mark_unanswered_skipped(db, registration_id, assignment.set_name)
            registration.submitted_at = datetime.utcnow()
        registration.exam_status = "submitted" if reason == "time_expired" else "auto_submitted"
        registration.total_score = (
            db.query(func.coalesce(func.sum(StudentAnswer.score), 0))
            .filter(StudentAnswer.registration_id == registration_id)
            .scalar()
        )
        db.commit()
        return {
            "registration_id": registration.registration_id,
            "exam_status": registration.exam_status or "submitted",
            "submitted_at": registration.submitted_at,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        logger.exception("Unable to auto-submit exam")
        raise HTTPException(status_code=500, detail="Unable to auto-submit exam")


def _normalize_code(value: str) -> str:
    """Ignore whitespace differences when comparing submitted and expected code."""
    return "".join((value or "").split())

def get_section_questions(db: Session, set_name: str, section_name: str):
    question_type = "CODING" if section_name == "coding" else "MCQ"
    return (
        db.query(Question)
        .filter(
            Question.set_name == set_name,
            func.upper(Question.question_type) == question_type,
            func.lower(Question.section_name) == section_name,
        )
        .order_by(Question.question_number, Question.question_id)
        .all()
    )


def get_question_response(db: Session, question: Question):
    options = []
    if str(question.question_type).upper() == "MCQ":
        options = (
            db.query(QuestionOption)
            .filter(QuestionOption.question_id == question.question_id)
            .order_by(QuestionOption.option_id)
            .all()
        )

    return {
        "question_id": question.question_id,
        "section_name": question.section_name,
        "question_number": question.question_number,
        "question_text": question.question_text,
        "question_type": question.question_type,
        "starter_code": question.starter_code,
        "options": [
            {
                "option_id": option.option_id,
                "option_label": option.option_label,
                "option_text": option.option_text,
            }
            for option in options
        ],
    }


def get_first_unanswered_question(db: Session, registration_id: int, questions: list):
    answered_ids = {
        row[0]
        for row in (
            db.query(StudentAnswer.question_id)
            .filter(
                StudentAnswer.registration_id == registration_id,
                or_(
                    StudentAnswer.option_id.isnot(None),
                    StudentAnswer.submitted_code.isnot(None),
                    StudentAnswer.question_type == "Skipped",
                ),
            )
            .all()
        )
    }
    return next((q for q in questions if q.question_id not in answered_ids), None)


def get_exam_current_question(db: Session, registration_id: int, set_name: str):
    """Return the first unanswered question across the exam's fixed section order."""
    for section in SECTION_ORDER:
        questions = get_section_questions(db, set_name, section)
        question = get_first_unanswered_question(db, registration_id, questions)
        if question is not None:
            return question
    return None


def is_exam_complete(db: Session, registration_id: int, set_name: str) -> bool:
    exam_questions = (
        db.query(Question)
        .filter(Question.set_name == set_name)
        .all()
    )
    answer_rows = (
        db.query(
            StudentAnswer.question_id,
            StudentAnswer.option_id,
            StudentAnswer.submitted_code,
            StudentAnswer.question_type,
        )
        .filter(StudentAnswer.registration_id == registration_id)
        .all()
    )
    answers_by_question = {
        question_id: (option_id, submitted_code, answer_type)
        for question_id, option_id, submitted_code, answer_type in answer_rows
    }

    for question in exam_questions:
        option_id, submitted_code, answer_type = answers_by_question.get(
            question.question_id, (None, None, None)
        )
        if answer_type == "Skipped":
            continue
        if str(question.question_type).upper() == "CODING":
            if submitted_code is None:
                return False
        elif str(question.question_type).upper() == "MCQ":
            if option_id is None:
                return False

    return bool(exam_questions)


def _load_result(
    message: str,
    db: Session,
    question: Question | None,
    registration_id: int,
    set_name: str,
):
    return {
        "message": message,
        "registration_id": registration_id,
        "set_name": set_name,
        "next_question": get_question_response(db, question) if question else None,
    }


def save_answer(
    db: Session,
    registration_id: int,
    set_name: str,
    section_name: str,
    question_id: int = None,
    option_id: int = None,
    submitted_code: str = None,
    skipped: bool = False,
    time_expired: bool = False,
):
    try:
        section_name = section_name.strip().lower()
        if skipped and not time_expired:
            raise HTTPException(
                status_code=400,
                detail="Questions cannot be skipped manually; unanswered questions are skipped when time expires.",
            )
        if time_expired and not skipped:
            raise HTTPException(
                status_code=400,
                detail="Timer expiry can only be used to mark an unanswered question as skipped.",
            )
        if section_name not in ALLOWED_SECTIONS:
            raise HTTPException(
                status_code=400,
                detail="Invalid section name. Allowed sections are Technical, Logical, Verbal and Coding.",
            )

        registration = (
            db.query(ExamRegistration)
            .filter(ExamRegistration.registration_id == registration_id)
            .with_for_update()
            .first()
        )
        if not registration:
            raise HTTPException(status_code=404, detail="Exam registration not found")
        if registration.submitted_at is not None:
            raise HTTPException(status_code=400, detail="This exam has already been submitted")

        assignment = (
            db.query(SetAssignment)
            .filter(SetAssignment.registration_id == registration_id)
            .first()
        )
        if not assignment or not assignment.set_name:
            raise HTTPException(status_code=404, detail="Question set not assigned to this student")

        # The assigned set is authoritative; the request's set_name is retained for API compatibility.
        is_load_request = question_id is None and option_id is None and submitted_code is None and not skipped
        if is_load_request:
            section_questions = get_section_questions(
                db, assignment.set_name, section_name
            )
            if not section_questions:
                raise HTTPException(
                    status_code=404,
                    detail=f"No {section_name} questions found",
                )
            current_question = get_first_unanswered_question(
                db, registration_id, section_questions
            )
            if current_question is None:
                return _load_result(
                    f"All {section_name} questions have already been completed.",
                    db,
                    None,
                    registration_id,
                    assignment.set_name,
                )
            return _load_result(
                f"Current {section_name} question loaded successfully.",
                db,
                current_question,
                registration_id,
                assignment.set_name,
            )

        questions = get_section_questions(db, assignment.set_name, section_name)
        if not questions:
            raise HTTPException(status_code=404, detail=f"No {section_name} questions found")

        current_question = get_first_unanswered_question(db, registration_id, questions)
        if question_id is None:
            raise HTTPException(status_code=400, detail="question_id is required")
        if current_question is None:
            raise HTTPException(status_code=400, detail="All questions in this section have already been answered")
        if question_id != current_question.question_id:
            raise HTTPException(
                status_code=403,
                detail=(
                    "You can only answer the current question in this section. "
                    "Previous questions cannot be revisited and future questions cannot be skipped."
                ),
            )

        answer = (
            db.query(StudentAnswer)
            .filter(
                StudentAnswer.registration_id == registration_id,
                StudentAnswer.question_id == question_id,
            )
            .first()
        )

        if skipped:
            if option_id is not None or submitted_code is not None:
                raise HTTPException(status_code=400, detail="Skipped answers cannot include a response")
            if answer is None:
                answer = StudentAnswer(registration_id=registration_id, question_id=question_id)
                db.add(answer)
            answer.option_id = None
            answer.question_type = "Skipped"
            answer.submitted_code = None
            answer.answered_at = datetime.utcnow()
            answer.score = Decimal("0")
        elif section_name == "coding":
            if submitted_code is None:
                raise HTTPException(status_code=400, detail="submitted_code is required for coding questions")
            if option_id is not None:
                raise HTTPException(status_code=400, detail="option_id must not be provided for coding questions")

            expected_rows = (
                db.query(
                    CodingTestCase.test_case_number,
                    CodingTestCase.expected_result,
                )
                .filter(
                    CodingTestCase.question_id == question_id,
                )
                .order_by(CodingTestCase.test_case_number, CodingTestCase.test_case_id)
                .all()
            )
            if not expected_rows:
                raise HTTPException(status_code=400, detail="No expected lines configured for this coding question")

            # A test-case row may contain either one expected line or multiple lines.
            # Flatten non-empty expected lines, while preserving submitted blank slots
            # so a student can submit only line 2 with a leading newline.
            expected_lines = [
                line.strip()
                for _, expected_result in expected_rows
                for line in (expected_result or "").splitlines()
                if line.strip()
            ]
            submitted_lines = submitted_code.splitlines()
            matched_lines = sum(
                1
                for index, expected_line in enumerate(expected_lines)
                if index < len(submitted_lines)
                and _normalize_code(submitted_lines[index]) == _normalize_code(expected_line)
            )
            # Scale partial credit so each coding question is worth at most 1 mark.
            score = (
                Decimal("1") * Decimal(matched_lines) / Decimal(len(expected_lines))
                if expected_lines
                else Decimal("0")
            )

            if answer is None:
                answer = StudentAnswer(registration_id=registration_id, question_id=question_id)
                db.add(answer)
            answer.option_id = None
            answer.question_type = "Coding"
            answer.submitted_code = submitted_code
            answer.answered_at = datetime.utcnow()
            answer.score = score
        else:
            if submitted_code is not None:
                raise HTTPException(status_code=400, detail="submitted_code is only valid for coding questions")
            if option_id is None:
                raise HTTPException(status_code=400, detail="option_id is required to answer the question")

            selected_option = (
                db.query(QuestionOption)
                .filter(
                    QuestionOption.question_id == question_id,
                    QuestionOption.option_id == option_id,
                )
                .first()
            )
            if not selected_option:
                raise HTTPException(status_code=400, detail="Invalid option selected for this question")

            score = (
                (current_question.marks or Decimal("0"))
                if selected_option.is_correct
                else Decimal("0")
            )
            if answer is None:
                answer = StudentAnswer(registration_id=registration_id, question_id=question_id)
                db.add(answer)
            answer.option_id = option_id
            answer.question_type = "MCQ"
            answer.submitted_code = None
            answer.answered_at = datetime.utcnow()
            answer.score = score

        db.flush()
        # Advance within the section supplied by the caller. This lets the client
        # request Verbal (for example) even when earlier sections are complete or
        # answers already exist in that section.
        next_question = get_first_unanswered_question(db, registration_id, questions)
        exam_submitted = False
        if section_name == "coding" and next_question is None:
            exam_submitted = is_exam_complete(db, registration_id, assignment.set_name)
            if exam_submitted:
                registration.submitted_at = datetime.utcnow()
                registration.exam_status = "submitted"
                registration.total_score = (
                    db.query(func.coalesce(func.sum(StudentAnswer.score), 0))
                    .filter(StudentAnswer.registration_id == registration_id)
                    .scalar()
                )

        db.commit()
        if exam_submitted:
            message = "Exam submitted successfully."
        elif next_question is None:
            message = "Answer saved successfully. All questions in this section have been completed."
        else:
            message = "Answer saved successfully. Next question loaded."
        return {
            "message": message,
            "registration_id": registration_id,
            "set_name": assignment.set_name,
            "next_question": get_question_response(db, next_question) if next_question else None,
        }

    except HTTPException:
        db.rollback()
        raise
    except Exception:
        db.rollback()
        logger.exception("Unable to save answer")
        raise HTTPException(status_code=500, detail="Unable to save answer")
