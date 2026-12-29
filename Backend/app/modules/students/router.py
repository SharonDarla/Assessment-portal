from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.modules.students.schemas import RegistrationCreate, RegistrationCreated
from app.modules.students.service import register_student

router = APIRouter()


@router.post("", response_model=RegistrationCreated, status_code=status.HTTP_201_CREATED)
def create_registration(payload: RegistrationCreate, db: Session = Depends(get_db)) -> RegistrationCreated:
    """Register a student and return the next step."""
    return register_student(db, payload)
