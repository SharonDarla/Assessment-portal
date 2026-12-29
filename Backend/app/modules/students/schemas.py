"""Request and response schemas for exam registration."""
from datetime import datetime
import re

from pydantic import BaseModel, ConfigDict, Field, field_validator


def clean_text(value: object) -> object:
    if isinstance(value, str):
        return re.sub(r"\s+", " ", value).strip()
    return value


class RegistrationCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")

    college_name: str = Field(min_length=1, max_length=200)
    roll_number: str = Field(min_length=1)

    @field_validator("college_name", "roll_number", mode="before")
    @classmethod
    def normalize_fields(cls, value: object) -> object:
        return clean_text(value)


class RegistrationCreated(BaseModel):
    registration_id: int
    college_name: str
    roll_number: str
    registered_at: datetime
    set_name: str
    exam_status: str | None = None
    submitted_at: datetime | None = None
