"""Request and response schemas for question PDF uploads."""

from pydantic import BaseModel


class PDFImportResponse(BaseModel):
    set_name: str
    questions: list[int]
