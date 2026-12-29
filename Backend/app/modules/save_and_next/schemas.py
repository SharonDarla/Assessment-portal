
from datetime import datetime
from pydantic import BaseModel, Field
from typing import Optional, List


class SaveAnswerRequest(BaseModel):
    registration_id: int
    set_name: str
    section_name: str
    question_id: Optional[int] = None
    option_id: Optional[int] = None
    submitted_code: Optional[str] = None
    skipped: bool = False
    time_expired: bool = False


class AutoSubmitRequest(BaseModel):
    registration_id: int
    reason: str = "violation_limit"


class AutoSubmitResponse(BaseModel):
    registration_id: int
    exam_status: str
    submitted_at: Optional[datetime] = None


class OptionResponse(BaseModel):
    option_id: int
    option_label: Optional[str] = None
    option_text: Optional[str] = None


class QuestionResponse(BaseModel):
    question_id: int
    section_name: Optional[str] = None
    question_number: Optional[int] = None
    question_text: Optional[str] = None
    question_type: Optional[str] = None
    starter_code: Optional[str] = None
    options: List[OptionResponse] = Field(default_factory=list)


class SaveAnswerResponse(BaseModel):
    message: str
    registration_id: int
    set_name: str
    next_question: Optional[QuestionResponse] = None
