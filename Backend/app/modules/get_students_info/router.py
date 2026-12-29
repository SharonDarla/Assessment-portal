from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.modules.get_students_info import service
from app.modules.get_students_info.schemas import StudentOut

router = APIRouter(
    prefix="/students",
    tags=["Students"]
)


@router.get("/", response_model=list[StudentOut])
def get_students(
    college_name: str | None = None,
    roll_number: str | None = None,
    db: Session = Depends(get_db)
) -> list[StudentOut]:
    return service.get_all_students(db, college_name, roll_number)
