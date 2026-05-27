"""
File Upload & Management Routes
"""
import os
import uuid
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session
from typing import List, Optional

from app.database.session import get_db
from app.auth.jwt import get_current_user
from app.models.models import User, UploadedFile, DocumentChunk
from app.schemas.schemas import FileOut
from app.services.document_service import extract_text_from_file, chunk_text
from app.core.config import settings

router = APIRouter()


@router.post("/upload", response_model=FileOut, status_code=status.HTTP_201_CREATED)
async def upload_file(
    file: UploadFile = File(...),
    subject_id: Optional[int] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Upload a document file."""
    # Validate extension
    ext = file.filename.split(".")[-1].lower()
    if ext not in settings.ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"File type '{ext}' not allowed. Supported: {', '.join(settings.ALLOWED_EXTENSIONS)}",
        )

    # Check file size
    content = await file.read()
    size_mb = len(content) / (1024 * 1024)
    if size_mb > settings.MAX_FILE_SIZE_MB:
        raise HTTPException(status_code=400, detail=f"File too large. Max {settings.MAX_FILE_SIZE_MB}MB")

    # Save file
    user_dir = os.path.join(settings.UPLOAD_DIR, str(current_user.id))
    os.makedirs(user_dir, exist_ok=True)

    unique_filename = f"{uuid.uuid4().hex}.{ext}"
    filepath = os.path.join(user_dir, unique_filename)

    with open(filepath, "wb") as f:
        f.write(content)

    # Extract text
    extracted_text = extract_text_from_file(filepath, ext)

    # Save to DB
    db_file = UploadedFile(
        user_id=current_user.id,
        subject_id=subject_id,
        filename=unique_filename,
        original_filename=file.filename,
        filepath=filepath,
        file_type=ext,
        file_size=len(content),
        extracted_text=extracted_text,
    )
    db.add(db_file)
    db.commit()
    db.refresh(db_file)

    # Chunk text and store
    if extracted_text:
        chunks = chunk_text(extracted_text)
        for idx, chunk in enumerate(chunks):
            db_chunk = DocumentChunk(
                file_id=db_file.id,
                chunk_text=chunk,
                chunk_index=idx,
            )
            db.add(db_chunk)
        db.commit()

    return db_file


@router.get("/", response_model=List[FileOut])
def list_files(
    subject_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all uploaded files for the current user."""
    query = db.query(UploadedFile).filter(UploadedFile.user_id == current_user.id)
    if subject_id:
        query = query.filter(UploadedFile.subject_id == subject_id)
    return query.order_by(UploadedFile.uploaded_at.desc()).all()


@router.get("/{file_id}", response_model=FileOut)
def get_file(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get file details."""
    db_file = db.query(UploadedFile).filter(
        UploadedFile.id == file_id,
        UploadedFile.user_id == current_user.id,
    ).first()
    if not db_file:
        raise HTTPException(status_code=404, detail="File not found")
    return db_file


@router.delete("/{file_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_file(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a file."""
    db_file = db.query(UploadedFile).filter(
        UploadedFile.id == file_id,
        UploadedFile.user_id == current_user.id,
    ).first()
    if not db_file:
        raise HTTPException(status_code=404, detail="File not found")

    # Delete physical file
    if os.path.exists(db_file.filepath):
        os.remove(db_file.filepath)

    db.delete(db_file)
    db.commit()
