import logging
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse, StreamingResponse
from sqlalchemy.orm import Session
from typing import List

from app.database.session import get_db
from app.auth.jwt import get_current_user
from app.models.models import User
from app.models.assignment import Assignment
from app.schemas.schemas import AssignmentCreate, AssignmentOut
from app.services import assignment_service

from app.services.ai_limit_service import check_and_increment_usage

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/generate", response_model=AssignmentOut, status_code=status.HTTP_201_CREATED)
async def generate_assignment(
    data: AssignmentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Generate an assignment using the section-based AI engine.
    Checks the global daily prompt limit.
    """
    # ── Check and increment global daily prompt limit ───────────────────
    allowed, message = check_and_increment_usage(db, current_user.id)
    if not allowed:
        return JSONResponse(
            status_code=429,
            content={
                "success": False,
                "message": message
            }
        )

    try:
        # Generate the academic content sequentially
        content = await assignment_service.generate_assignment_content(
            db=db,
            user_id=current_user.id,
            topic=data.topic,
            academic_level=data.academic_level,
            word_count=data.word_count,
            citation_style=data.citation_style,
            template=data.template,
            file_ids=data.file_ids,
        )

        # Create Assignment record
        assignment = Assignment(
            user_id=current_user.id,
            topic=data.topic,
            academic_level=data.academic_level,
            word_count=data.word_count,
            citation_style=data.citation_style,
            template=data.template,
            student_name=data.student_name,
            roll_number=data.roll_number,
            department=data.department,
            course_name=data.course_name,
            instructor_name=data.instructor_name,
            institution_name=data.institution_name,
            submission_date=data.submission_date,
            content=content,
        )
        db.add(assignment)
        db.commit()
        db.refresh(assignment)

        return assignment

    except Exception as exc:
        logger.error("generate_assignment error: %s", exc, exc_info=True)
        raise HTTPException(
            status_code=500,
            detail="Failed to generate assignment. Please verify your OpenRouter configuration and try again."
        )


@router.get("/", response_model=List[AssignmentOut])
def list_assignments(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all assignments for the current user."""
    return (
        db.query(Assignment)
        .filter(Assignment.user_id == current_user.id)
        .order_by(Assignment.created_at.desc())
        .all()
    )


@router.get("/{id}", response_model=AssignmentOut)
def get_assignment(
    id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve details of a specific assignment."""
    assignment = (
        db.query(Assignment)
        .filter(Assignment.id == id, Assignment.user_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    return assignment


@router.get("/{id}/export/{export_format}")
def export_assignment(
    id: int,
    export_format: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Export the assignment to either DOCX, PDF, or LaTeX format."""
    assignment = (
        db.query(Assignment)
        .filter(Assignment.id == id, Assignment.user_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    export_format = export_format.lower()
    if export_format == "docx":
        file_stream = assignment_service.export_to_docx(assignment)
        filename = f"Assignment_{id}.docx"
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    elif export_format == "pdf":
        file_stream = assignment_service.export_to_pdf(assignment)
        filename = f"Assignment_{id}.pdf"
        media_type = "application/pdf"
    elif export_format == "tex":
        file_stream = assignment_service.export_to_tex(assignment)
        filename = f"Assignment_{id}.tex"
        media_type = "application/x-latex"
    else:
        raise HTTPException(status_code=400, detail="Invalid export format. Use 'docx', 'pdf', or 'tex'.")

    return StreamingResponse(
        file_stream,
        media_type=media_type,
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@router.delete("/{id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_assignment(
    id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a specific assignment."""
    assignment = (
        db.query(Assignment)
        .filter(Assignment.id == id, Assignment.user_id == current_user.id)
        .first()
    )
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")

    db.delete(assignment)
    db.commit()
