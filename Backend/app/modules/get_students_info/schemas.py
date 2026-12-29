from pydantic import BaseModel, ConfigDict


class StudentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    college_name: str
    roll_number: str
    student_name: str | None
    email: str | None
    branch: str | None