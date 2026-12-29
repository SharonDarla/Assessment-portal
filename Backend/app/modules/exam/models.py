"""SQLAlchemy mappings for exam questions and their answer options."""
from decimal import Decimal
from datetime import datetime

from sqlalchemy import BigInteger, Boolean, ForeignKey, Integer, Numeric, String, Text, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

SCHEMA = "assessment_portal"


class Question(Base):
    __tablename__ = "questions"
    __table_args__ = {"schema": SCHEMA}

    question_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    set_name: Mapped[str] = mapped_column(Text, nullable=False)
    section_name: Mapped[str] = mapped_column(Text, nullable=False)
    question_number: Mapped[int] = mapped_column(Integer, nullable=False)
    question_text: Mapped[str] = mapped_column(Text, nullable=False)
    question_type: Mapped[str] = mapped_column(Text, nullable=False)
    marks: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    starter_code: Mapped[str | None] = mapped_column(Text, nullable=True)

    options: Mapped[list["QuestionOption"]] = relationship(
        order_by="QuestionOption.option_label"
    )


class QuestionOption(Base):
    __tablename__ = "question_options"
    __table_args__ = {"schema": SCHEMA}

    option_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question_id: Mapped[int] = mapped_column(
        ForeignKey(f"{SCHEMA}.questions.question_id"), nullable=False
    )
    option_label: Mapped[str] = mapped_column(Text, nullable=False)
    option_text: Mapped[str] = mapped_column(Text, nullable=False)
    is_correct: Mapped[bool] = mapped_column(nullable=False)


class CodingTestCase(Base):
    """Existing evaluator cases for coding questions."""
    __tablename__ = "coding_test_cases"
    __table_args__ = {"schema": SCHEMA}

    test_case_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    question_id: Mapped[int] = mapped_column(
        ForeignKey(f"{SCHEMA}.questions.question_id"), nullable=False
    )
    expected_result: Mapped[str] = mapped_column(Text, nullable=False)
    test_case_type: Mapped[str] = mapped_column(String(10), nullable=False)
    test_case_number: Mapped[int] = mapped_column(Integer, nullable=False)
    is_active: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=True)
    created_at: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True, server_default=func.now()
    )


class SetAssignment(Base):
    __tablename__ = "set_assignments"
    __table_args__ = {"schema": SCHEMA}

    assignment_id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    registration_id: Mapped[int] = mapped_column(
        ForeignKey(f"{SCHEMA}.exam_registrations.registration_id"), nullable=False, unique=True
    )
    set_name: Mapped[str] = mapped_column(Text, nullable=False)
    assigned_at: Mapped[datetime] = mapped_column(DateTime, nullable=False, server_default=func.now())
