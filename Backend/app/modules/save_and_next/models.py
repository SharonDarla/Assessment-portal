
from sqlalchemy import Column, DateTime, Integer, Numeric, Text

from app.core.database import Base


class StudentAnswer(Base):
    __tablename__ = "student_answers"
    __table_args__ = {"schema": "assessment_portal"}

    answer_id = Column(Integer, primary_key=True)
    registration_id = Column(Integer, nullable=False)
    question_id = Column(Integer, nullable=False)
    option_id = Column(Integer, nullable=True)
    question_type = Column(Text, nullable=True)
    submitted_code = Column(Text, nullable=True)
    answered_at = Column(DateTime, nullable=True)
    score = Column(Numeric, nullable=True)
    
