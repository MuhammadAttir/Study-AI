from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database.session import Base

class Assignment(Base):
    __tablename__ = "assignments"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    topic = Column(String(500), nullable=False)
    academic_level = Column(String(100), nullable=False)  # School, College, University
    word_count = Column(Integer, nullable=False)          # 600, 800, 1200, 1400
    citation_style = Column(String(100), nullable=False)  # IEEE, APA, MLA, Harvard, Chicago
    template = Column(String(100), nullable=False)        # Formal Academic, Research Style, Minimal, University Report, Presentation Style

    # Student details
    student_name = Column(String(255), nullable=True)
    roll_number = Column(String(100), nullable=True)
    department = Column(String(255), nullable=True)
    course_name = Column(String(255), nullable=True)
    instructor_name = Column(String(255), nullable=True)
    institution_name = Column(String(255), nullable=True)
    submission_date = Column(String(100), nullable=True)

    content = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    user = relationship("User", back_populates="assignments")
