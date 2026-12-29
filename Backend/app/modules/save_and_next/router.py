
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.modules.save_and_next.schemas import (AutoSubmitRequest, AutoSubmitResponse, SaveAnswerRequest, SaveAnswerResponse)
from app.modules.save_and_next import service

answers_router = APIRouter(
    prefix="/answers",
    tags=["Answers"]
)

@answers_router.post(
    "",
    response_model=SaveAnswerResponse
)
def save_student_answer(
    request: SaveAnswerRequest,
    db: Session = Depends(get_db)
):
    return service.save_answer(
        db=db,
        registration_id=request.registration_id,
        set_name=request.set_name,
        section_name=request.section_name,
        question_id=request.question_id,
        option_id=request.option_id,
        submitted_code=request.submitted_code,
        skipped=request.skipped,
        time_expired=request.time_expired,
    )


@answers_router.post("/auto-submit", response_model=AutoSubmitResponse)
def auto_submit_student_exam(
    request: AutoSubmitRequest,
    db: Session = Depends(get_db),
):
    return service.auto_submit_exam(
        db=db,
        registration_id=request.registration_id,
        reason=request.reason,
    )
