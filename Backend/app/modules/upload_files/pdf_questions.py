"""Extract selectable PDF text and structure MCQs and code-correction questions."""

from __future__ import annotations

import re
from typing import TypedDict


class ParsedOption(TypedDict):
    option_label: str
    option_text: str


class ParsedQuestion(TypedDict):
    question_no: int
    question_number: int
    section_name: str
    question_text: str
    options: list[ParsedOption]
    correct_option: str


class ParsedCodingQuestion(TypedDict):
    question_no: int
    question_number: int
    section_name: str
    question_text: str


QUESTION_START = re.compile(r"(?m)^[ \t]*(?:Q(?:uestion)?\s*)?([1-9]\d{0,2})\s*[.)]\s+")
OPTION_START = re.compile(r"(?m)^[ \t]*([A-D])\s*[).]\s*")
ANSWER_KEY_PAIR = re.compile(r"(?m)^[ \t]*(\d{1,3})\s+([A-D])\s*$")
CODING_SECTION = re.compile(r"(?im)^\s*Section\s+D\s+Coding\b")
PDF_DECORATION = re.compile(
    r"^(?:Campus Recruitment Assessment\s*\|\s*Set\s+[A-Z]|Page\s+\d+|"
    r"Section\s+[A-C]\b.*)$",
    re.IGNORECASE,
)


def extract_pdf_text(pdf_bytes: bytes) -> str:
    """Extract selectable text with PyMuPDF; scanned PDFs require OCR first."""
    import pymupdf

    with pymupdf.open(stream=pdf_bytes, filetype="pdf") as document:
        if document.is_encrypted:
            raise ValueError("Password-protected PDFs are not supported")
        text = "\n".join(page.get_text("text") for page in document).replace("\r", "")
    if not text.strip():
        raise ValueError("No selectable text found; scanned PDFs are not supported")
    return text


def _clean_question_block(text: str) -> str:
    lines = []
    for line in text.splitlines():
        cleaned = line.strip()
        if not cleaned or PDF_DECORATION.fullmatch(cleaned):
            continue
        lines.append(re.sub(r"[ \t]+", " ", cleaned))
    return "\n".join(lines).strip()


def parse_questions(raw_text: str) -> list[ParsedQuestion]:
    """Parse the three MCQ sections and the evaluator answer key, skipping coding."""
    correct_answers = {int(number): label for number, label in ANSWER_KEY_PAIR.findall(raw_text)}
    coding_start = CODING_SECTION.search(raw_text)
    mcq_text = raw_text[:coding_start.start()] if coding_start else raw_text
    starts = []
    expected_number = 1
    for candidate in QUESTION_START.finditer(mcq_text):
        # Numbered math can wrap across a PDF line (for example, ``x >\n2.``).
        # Keep the actual question sequence and ignore those incidental numbers.
        if int(candidate.group(1)) == expected_number:
            starts.append(candidate)
            expected_number += 1
    if not starts:
        raise ValueError("No numbered MCQ questions found")

    parsed: list[ParsedQuestion] = []
    for index, match in enumerate(starts):
        end = starts[index + 1].start() if index + 1 < len(starts) else len(mcq_text)
        number = int(match.group(1))
        block = _clean_question_block(mcq_text[match.end():end])

        if number <= 15:
            section_name, question_number = "technical", number
        elif number <= 40:
            section_name, question_number = "logical", number - 15
        elif number <= 50:
            section_name, question_number = "verbal", number - 40
        else:
            raise ValueError(f"Question {number} is outside the supported MCQ sections")
        correct_option = correct_answers.get(number)
        if correct_option is None:
            raise ValueError(f"Answer key is missing an entry for question {number}")

        option_matches = list(OPTION_START.finditer(block))
        labels = [option.group(1) for option in option_matches]
        if labels != list("ABCD"):
            raise ValueError(
                f"Question {number} must have exactly four options labeled A, B, C, and D in order"
            )

        question_text = _clean_question_block(block[:option_matches[0].start()])
        if not question_text:
            raise ValueError(f"Question {number} has no question text")

        options: list[ParsedOption] = []
        for option_index, option_match in enumerate(option_matches):
            option_end = (
                option_matches[option_index + 1].start()
                if option_index + 1 < len(option_matches)
                else len(block)
            )
            option_text = re.sub(
                r"\s+", " ", block[option_match.end():option_end]
            ).strip()
            if not option_text:
                raise ValueError(f"Question {number} option {option_match.group(1)} is empty")
            options.append({"option_label": option_match.group(1), "option_text": option_text})

        parsed.append({
            "question_no": number,
            "question_number": question_number,
            "section_name": section_name,
            "question_text": question_text,
            "options": options,
            "correct_option": correct_option,
        })

    numbers = [question["question_no"] for question in parsed]
    if len(set(numbers)) != len(numbers):
        raise ValueError("Question numbers must be unique")
    return parsed


def parse_coding_questions(raw_text: str) -> list[ParsedCodingQuestion]:
    """Parse Section D coding prompts, without requiring or importing answer keys."""
    coding_start = CODING_SECTION.search(raw_text)
    if not coding_start:
        return []

    coding_text = raw_text[coding_start.end():]
    answer_sheet = re.search(r"(?im)^\s*(?:Set\s+[A-Z]\s+)?Evaluator answer sheet\s*$", coding_text)
    prompt_text = coding_text[:answer_sheet.start()] if answer_sheet else coding_text

    question_start = re.compile(r"(?m)^\s*(\d{1,3})\.\s+([^\n]+)")
    prompts = list(question_start.finditer(prompt_text))
    if not prompts:
        raise ValueError("No numbered coding questions found in Section D")

    parsed: list[ParsedCodingQuestion] = []
    for index, match in enumerate(prompts):
        prompt_end = prompts[index + 1].start() if index + 1 < len(prompts) else len(prompt_text)
        block = _clean_question_block(prompt_text[match.end():prompt_end])
        if not block:
            raise ValueError(f"Coding question {match.group(1)} has no prompt")
        number = int(match.group(1))
        title = match.group(2).strip()
        question_text = f"{title}\n{block}" if not block.startswith(title) else block

        parsed.append({
            "question_no": number,
            "question_number": number - 50 if number > 50 else number,
            "section_name": "coding",
            "question_text": question_text,
        })
    return parsed
