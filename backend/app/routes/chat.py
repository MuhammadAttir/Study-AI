"""
Chat Routes
AI message endpoint checks daily prompt limit before calling Gemini.
"""
import logging
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List

from app.database.session import get_db
from app.auth.jwt import get_current_user
from app.models.models import User, Chat, Message, DocumentChunk, UploadedFile
from app.schemas.schemas import (
    ChatCreate, ChatUpdate, ChatOut, ChatOutBrief, SendMessage, MessageOut,
)
from app.ai import router as ai_router
from app.services.document_service import search_chunks
from app.services.ai_limit_service import check_and_increment_usage

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/", response_model=ChatOutBrief, status_code=status.HTTP_201_CREATED)
def create_chat(
    data: ChatCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new chat session."""
    chat = Chat(
        user_id=current_user.id,
        subject_id=data.subject_id,
        title=data.title,
        mode=data.mode,
    )
    db.add(chat)
    db.commit()
    db.refresh(chat)
    return chat


@router.get("/", response_model=List[ChatOutBrief])
def list_chats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all chats for the user (most recent first)."""
    return (
        db.query(Chat)
        .filter(Chat.user_id == current_user.id)
        .order_by(Chat.created_at.desc())
        .limit(50)
        .all()
    )


@router.get("/{chat_id}", response_model=ChatOut)
def get_chat(
    chat_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get a chat with all its messages."""
    chat = (
        db.query(Chat)
        .filter(Chat.id == chat_id, Chat.user_id == current_user.id)
        .first()
    )
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    return chat


@router.patch("/{chat_id}", response_model=ChatOutBrief)
def update_chat(
    chat_id: int,
    data: ChatUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Rename a chat."""
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == current_user.id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    if data.title:
        chat.title = data.title
    db.commit()
    db.refresh(chat)
    return chat


@router.delete("/{chat_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chat(
    chat_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a chat and all its messages."""
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == current_user.id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")
    db.delete(chat)
    db.commit()


@router.post("/{chat_id}/messages", response_model=MessageOut)
async def send_message(
    chat_id: int,
    data: SendMessage,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Send a user message and receive an AI reply."""
    chat = db.query(Chat).filter(Chat.id == chat_id, Chat.user_id == current_user.id).first()
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found")

    # ── Check daily limit BEFORE touching Gemini ──────────────────────────
    allowed, limit_msg = check_and_increment_usage(db, current_user.id)
    if not allowed:
        # Return a 429 with a friendly JSON body; frontend can display this
        return JSONResponse(
            status_code=429,
            content={"success": False, "message": limit_msg},
        )

    # Save user message
    user_msg = Message(chat_id=chat_id, sender="user", message=data.message)
    db.add(user_msg)
    db.commit()
    db.refresh(user_msg)

    # Auto-title on first message
    if chat.title == "New Chat":
        all_msgs = db.query(Message).filter(Message.chat_id == chat_id).count()
        if all_msgs <= 1:
            chat.title = data.message[:60] + ("..." if len(data.message) > 60 else "")
            db.commit()

    # Build document context chunks
    context_chunks: List[str] = []
    if data.file_ids:
        chunks = (
            db.query(DocumentChunk)
            .join(UploadedFile, DocumentChunk.file_id == UploadedFile.id)
            .filter(
                DocumentChunk.file_id.in_(data.file_ids),
                UploadedFile.user_id == current_user.id,
            )
            .all()
        )
        chunks_with_text = [(c.id, c.chunk_text) for c in chunks]
        context_chunks = search_chunks(chunks_with_text, data.message)

    # Build recent conversation history for context
    history_msgs = (
        db.query(Message)
        .filter(Message.chat_id == chat_id, Message.id != user_msg.id)
        .order_by(Message.created_at.desc())
        .limit(8)
        .all()
    )
    history_msgs.reverse()
    history_context = "\n".join(
        f"{'User' if m.sender == 'user' else 'Assistant'}: {m.message}"
        for m in history_msgs
    )

    prompt = data.message
    if history_context:
        prompt = f"Conversation history:\n{history_context}\n\nCurrent question: {data.message}"

    try:
        ai_text = await ai_router.generate(
            task="chat",
            prompt=prompt,
            context_chunks=context_chunks,
            mode=chat.mode,
        )
    except Exception as exc:
        logger.error("send_message AI error: %s", exc, exc_info=True)
        ai_text = "Sorry, the AI service encountered an error. Please try again."

    # Save AI reply
    ai_msg = Message(chat_id=chat_id, sender="assistant", message=ai_text)
    db.add(ai_msg)
    db.commit()
    db.refresh(ai_msg)
    return ai_msg
