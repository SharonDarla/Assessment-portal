"""Exam start and round-robin set assignment."""
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.modules.exam.models import SetAssignment
from app.modules.exam.schemas import ExamStarted
from app.modules.students.models import ExamRegistration

SET_ORDER = ("A", "B", "C")


def assign_exam_set(db: Session, registration_id: int) -> ExamStarted:
    """Assign a set and mark the registration as started in the current transaction."""
    # Serialize assignment counts so simultaneous starts cannot receive the same turn.
    db.execute(text("SELECT pg_advisory_xact_lock(738291)"))
    registration = db.get(ExamRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="Registration not found")
    if registration.started_at is not None:
        raise HTTPException(status_code=409, detail="Exam already started for this registration")

    assignment_count = db.scalar(select(func.count()).select_from(SetAssignment)) or 0
    set_name = SET_ORDER[assignment_count % len(SET_ORDER)]
    now = datetime.now()
    db.add(SetAssignment(registration_id=registration_id, set_name=set_name, assigned_at=now))
    registration.started_at = now
    registration.exam_status = "in_progress"
    return ExamStarted(registration_id=registration_id, set_name=set_name)


def start_exam(db: Session, registration_id: int) -> ExamStarted:
    """Assign one question set and mark the registration as started."""
    with db.begin():
        response = assign_exam_set(db, registration_id)
    return response
