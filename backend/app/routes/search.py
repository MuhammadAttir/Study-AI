"""
Global Search Routes
"""
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import or_

from app.database.session import get_db
from app.auth.jwt import get_current_user
from app.models.models import User, UploadedFile, Chat, Message, DocumentChunk
from app.schemas.schemas import SearchQuery

router = APIRouter()


@router.post("/")
def search(
    query: SearchQuery,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Global search across files, chats, and content."""
    results = {"files": [], "chats": [], "chunks": []}
    q = query.query.strip()

    if not q:
        return results

    # Search files
    if query.search_type in ("all", "files"):
        file_query = db.query(UploadedFile).filter(
            UploadedFile.user_id == current_user.id,
            UploadedFile.original_filename.ilike(f"%{q}%"),
        )
        if query.subject_id:
            file_query = file_query.filter(UploadedFile.subject_id == query.subject_id)
        results["files"] = [
            {"id": f.id, "name": f.original_filename, "type": f.file_type, "uploaded_at": str(f.uploaded_at)}
            for f in file_query.limit(10).all()
        ]

    # Search chats
    if query.search_type in ("all", "chats"):
        chat_results = db.query(Chat).filter(
            Chat.user_id == current_user.id,
            Chat.title.ilike(f"%{q}%"),
        ).limit(10).all()
        results["chats"] = [
            {"id": c.id, "title": c.title, "mode": c.mode, "created_at": str(c.created_at)}
            for c in chat_results
        ]

    # Search document content
    if query.search_type in ("all", "content"):
        chunk_results = (
            db.query(DocumentChunk)
            .join(UploadedFile, DocumentChunk.file_id == UploadedFile.id)
            .filter(
                UploadedFile.user_id == current_user.id,
                DocumentChunk.chunk_text.ilike(f"%{q}%"),
            )
            .limit(10)
            .all()
        )
        results["chunks"] = [
            {
                "file_id": c.file_id,
                "text_preview": c.chunk_text[:200] + "..." if len(c.chunk_text) > 200 else c.chunk_text,
            }
            for c in chunk_results
        ]

    return results
