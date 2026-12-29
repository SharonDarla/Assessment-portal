
"""Queries for student information."""
from sqlalchemy.orm import Session

from app.modules.get_students_info.models import Student


def get_all_students(
    db: Session,
    college_name: str | None = None,
    roll_number: str | None = None
) -> list[Student]:
    query = db.query(Student)

    if college_name is not None:
        query = query.filter(Student.college_name == college_name)

    if roll_number is not None:
        query = query.filter(Student.roll_number == roll_number)

    return query.all()
