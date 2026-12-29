"""Request and response schemas for assigning an exam question set."""
from pydantic import BaseModel


class ExamStarted(BaseModel):
    registration_id: int
    set_name: str
