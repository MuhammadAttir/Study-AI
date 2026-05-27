"""
AI Assistant Routes
All AI endpoints check the daily prompt limit before calling Gemini.
"""
import logging
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List

from app.database.session import get_db
from app.auth.jwt import get_current_user
from app.models.models import User, DocumentChunk, UploadedFile
from app.schemas.schemas import AIRequest, AIResponse, CodeRequest, NotesRequest
from app.ai import router as ai_router
from app.services.document_service import search_chunks
from app.services.ai_limit_service import check_and_increment_usage, get_usage_status

logger = logging.getLogger(__name__)
router = APIRouter()


def _get_context_chunks(file_ids: List[int], query: str, user_id: int, db: Session) -> List[str]:
    """Retrieve relevant chunks from specified files."""
    if not file_ids:
        return []
    chunks = (
        db.query(DocumentChunk)
        .join(UploadedFile, DocumentChunk.file_id == UploadedFile.id)
        .filter(
            DocumentChunk.file_id.in_(file_ids),
            UploadedFile.user_id == user_id,
        )
        .all()
    )
    chunks_with_text = [(c.id, c.chunk_text) for c in chunks]
    return search_chunks(chunks_with_text, query)


def _limit_response(message: str) -> JSONResponse:
    return JSONResponse(
        status_code=429,
        content={"success": False, "message": message},
    )


# ── Usage status (no AI cost) ────────────────────────────────────────────────

@router.get("/usage")
def ai_usage_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the current user's daily AI usage stats."""
    return get_usage_status(db, current_user.id)


# ── Ask ──────────────────────────────────────────────────────────────────────

@router.post("/ask", response_model=AIResponse)
async def ask_ai(
    request: AIRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Ask the AI assistant a question."""
    allowed, msg = check_and_increment_usage(db, current_user.id)
    if not allowed:
        return _limit_response(msg)

    try:
        context_chunks = _get_context_chunks(
            request.file_ids, request.prompt, current_user.id, db
        )
        response_text = await ai_router.generate(
            task="documents",
            prompt=request.prompt,
            context_chunks=context_chunks,
            mode=request.mode,
        )
        return AIResponse(
            response=response_text,
            mode=request.mode,
            sources=[f"chunk_{i}" for i in range(len(context_chunks))],
        )
    except Exception as exc:
        logger.error("ask_ai error: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail="AI request failed. Please try again.")


# ── Code assistant ────────────────────────────────────────────────────────────

@router.post("/code")
async def code_assistant(
    request: CodeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Programming assistant for code tasks."""
    allowed, msg = check_and_increment_usage(db, current_user.id)
    if not allowed:
        return _limit_response(msg)

    try:
        response_text = await ai_router.process_code_request(
            code=request.code,
            language=request.language,
            action=request.action,
            target_language=request.target_language,
            error_message=request.error_message,
        )
        return {"response": response_text, "action": request.action, "language": request.language}
    except Exception as exc:
        logger.error("code_assistant error: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail="Code assistant request failed.")


# ── Notes ─────────────────────────────────────────────────────────────────────

@router.post("/notes")
async def generate_study_notes(
    request: NotesRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate study notes from uploaded files."""
    allowed, msg = check_and_increment_usage(db, current_user.id)
    if not allowed:
        return _limit_response(msg)

    try:
        files = (
            db.query(UploadedFile)
            .filter(
                UploadedFile.id.in_(request.file_ids),
                UploadedFile.user_id == current_user.id,
            )
            .all()
        )
        if not files:
            raise HTTPException(status_code=404, detail="No files found")

        combined_text = "\n\n".join(
            f"[{f.original_filename}]\n{f.extracted_text or ''}" for f in files
        )
        notes = await ai_router.generate_notes(
            context=combined_text,
            note_type=request.note_type,
            topic=request.topic,
        )
        return {"notes": notes, "note_type": request.note_type}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("generate_study_notes error: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail="Notes generation failed.")


# ── Summarise ─────────────────────────────────────────────────────────────────

@router.post("/summarize/{file_id}")
async def summarize_file(
    file_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Quick-summarise a single file."""
    allowed, msg = check_and_increment_usage(db, current_user.id)
    if not allowed:
        return _limit_response(msg)

    try:
        db_file = (
            db.query(UploadedFile)
            .filter(UploadedFile.id == file_id, UploadedFile.user_id == current_user.id)
            .first()
        )
        if not db_file:
            raise HTTPException(status_code=404, detail="File not found")

        summary = await ai_router.generate_notes(
            context=db_file.extracted_text or "",
            note_type="summary",
        )
        return {"summary": summary, "file": db_file.original_filename}
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("summarize_file error: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail="Summarisation failed.")
