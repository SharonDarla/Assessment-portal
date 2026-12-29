"""SQLAlchemy mappings for the existing assessment portal tables."""
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Date,
    DateTime,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

SCHEMA = "assessment_portal"


class Student(Base):
    """Eligible student roster; identified by college and roll number."""

    __tablename__ = "students"
    __table_args__ = {"schema": SCHEMA}

    college_name: Mapped[str] = mapped_column(String(200), primary_key=True)
    roll_number: Mapped[str] = mapped_column(Text, primary_key=True)
    student_name: Mapped[str | None] = mapped_column(String(100))
    branch: Mapped[str | None] = mapped_column(String(100))
    gender: Mapped[str | None] = mapped_column(String(20))
    date_of_birth: Mapped[date | None] = mapped_column(Date)
    nationality: Mapped[str | None] = mapped_column(String(50))
    phone_number: Mapped[str | None] = mapped_column(String(15))
    email: Mapped[str | None] = mapped_column(String(255))
    ssc_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    inter_diploma_percent: Mapped[Decimal | None] = mapped_column(Numeric(5, 2))
    be_cgpa_upto_3rd_year: Mapped[Decimal | None] = mapped_column(Numeric(4, 2))
    backlogs: Mapped[int | None] = mapped_column(Integer)
    resume_link: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime | None] = mapped_column(DateTime, server_default=func.now())


class ExamRegistration(Base):
    """Exam-day registration using the documented registration columns."""

    __tablename__ = "exam_registrations"
    __table_args__ = (
        UniqueConstraint("college_name", "roll_number", name="uq_exam_registrations_college_roll"),
        {"schema": SCHEMA},
    )

    registration_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    college_name: Mapped[str] = mapped_column(String(200), nullable=False)
    roll_number: Mapped[str] = mapped_column(Text, nullable=False)
    registered_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
    started_at: Mapped[datetime | None] = mapped_column(DateTime)
    ends_at: Mapped[datetime | None] = mapped_column(DateTime)
    submitted_at: Mapped[datetime | None] = mapped_column(DateTime)
    total_score: Mapped[Decimal | None] = mapped_column(Numeric(6, 2))
    exam_status: Mapped[str | None] = mapped_column(Text)
