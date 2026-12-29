"""Registration business rules and transaction boundary."""
from datetime import datetime

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import DomainError
from app.modules.exam.models import SetAssignment
from app.modules.exam.service import assign_exam_set
from app.modules.students.models import ExamRegistration, Student
from app.modules.students.schemas import RegistrationCreate, RegistrationCreated


def register_student(db: Session, payload: RegistrationCreate) -> RegistrationCreated:
    """Register an existing roster student exactly once for this college."""
    try:
        with db.begin():
            db.execute(text("LOCK TABLE assessment_portal.exam_registrations IN EXCLUSIVE MODE"))
            student = db.scalar(
                select(Student).where(
                    Student.college_name == payload.college_name,
                    Student.roll_number == payload.roll_number,
                )
            )
            if student is None:
                raise DomainError(
                    404,
                    "student_not_found",
                    "That roll number is not listed for the selected college. Please check both details and try again.",
                )

            existing_registration = db.scalar(
                select(ExamRegistration).where(
                    ExamRegistration.college_name == payload.college_name,
                    ExamRegistration.roll_number == payload.roll_number,
                )
            )
            if existing_registration is not None:
                # Existing registrations are returned as-is; registration remains
                # idempotent and does not restart an exam already in progress.
                assignment = db.scalar(
                    select(SetAssignment).where(
                        SetAssignment.registration_id == existing_registration.registration_id
                    )
                )
                if assignment is None:
                    raise DomainError(
                        404,
                        "set_assignment_not_found",
                        "The existing registration has no assigned exam set.",
                    )
                return RegistrationCreated(
                    registration_id=existing_registration.registration_id,
                    college_name=existing_registration.college_name,
                    roll_number=existing_registration.roll_number,
                    registered_at=existing_registration.registered_at,
                    set_name=assignment.set_name,
                    exam_status=existing_registration.exam_status,
                    submitted_at=existing_registration.submitted_at,
                )

            # Allocate under the table lock so a rolled-back registration does
            # not consume a serial ID. Keep the serial sequence aligned for any
            # other code that may rely on its database default.
            registration_id = db.scalar(
                text(
                    "SELECT COALESCE(MAX(registration_id), 0) + 1 "
                    "FROM assessment_portal.exam_registrations"
                )
            )
            db.execute(
                text(
                    "SELECT setval(pg_get_serial_sequence "
                    "('assessment_portal.exam_registrations', 'registration_id'), :id, true)"
                ),
                {"id": registration_id},
            )

            registration = ExamRegistration(
                registration_id=registration_id,
                college_name=payload.college_name,
                roll_number=payload.roll_number,
                registered_at=datetime.now(),
                exam_status="registered",
            )
            db.add(registration)
            db.flush()
            db.refresh(registration)
            # Start the exam within this transaction so registration and its set
            # assignment either both succeed or both roll back.
            assignment = assign_exam_set(db, registration.registration_id)
            # Validate the public response before the transaction commits. If
            # the stored row cannot satisfy the contract, the insert rolls back.
            result = RegistrationCreated(
                registration_id=registration.registration_id,
                college_name=registration.college_name,
                roll_number=registration.roll_number,
                registered_at=registration.registered_at,
                set_name=assignment.set_name,
                exam_status=registration.exam_status,
                submitted_at=registration.submitted_at,
            )
        return result
    except IntegrityError as exc:
        db.rollback()
        constraint = str(getattr(getattr(exc.orig, "diag", None), "constraint_name", "") or "")
        if "college" in constraint.lower() or "roll" in constraint.lower():
            raise DomainError(
                409,
                "already_registered",
                "This student is already registered for the exam.",
            ) from exc
        raise
