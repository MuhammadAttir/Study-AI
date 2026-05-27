"""
AI Daily Prompt Limit Service
------------------------------
Each user may call AI endpoints at most settings.DAILY_AI_LIMIT times per calendar day.
Usage resets automatically on the first request of a new day.

Usage:
    from app.services.ai_limit_service import check_and_increment_usage, get_usage_status

    # In every AI route, call before hitting Gemini:
    allowed, message = check_and_increment_usage(db, current_user.id)
    if not allowed:
        return JSONResponse(status_code=429, content={"success": False, "message": message})
"""

from datetime import date, datetime, timezone
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.models import AIUsage


def _today() -> date:
    return datetime.now(timezone.utc).date()


def _get_or_create_usage(db: Session, user_id: int) -> AIUsage:
    """Fetch the AIUsage row for a user, creating it if it doesn't exist."""
    usage = db.query(AIUsage).filter(AIUsage.user_id == user_id).first()
    if not usage:
        usage = AIUsage(user_id=user_id, prompts_used=0, last_reset_date=_today())
        db.add(usage)
        db.commit()
        db.refresh(usage)
    return usage


def check_and_increment_usage(db: Session, user_id: int) -> tuple[bool, str]:
    """
    Check whether the user is within their daily limit.
    If yes → increment counter and return (True, "").
    If no  → return (False, friendly error message).
    Automatically resets the counter when a new calendar day starts.
    """
    usage = _get_or_create_usage(db, user_id)
    today = _today()

    # Reset counter if it's a new day
    if usage.last_reset_date < today:
        usage.prompts_used = 0
        usage.last_reset_date = today
        db.commit()
        db.refresh(usage)

    if usage.prompts_used >= settings.DAILY_AI_LIMIT:
        remaining_msg = (
            f"You have reached your daily AI limit of {settings.DAILY_AI_LIMIT} prompts. "
            "Your limit will reset at midnight UTC. Please try again tomorrow."
        )
        return False, remaining_msg

    # Increment usage
    usage.prompts_used += 1
    db.commit()
    return True, ""


def get_usage_status(db: Session, user_id: int) -> dict:
    """Return current usage stats for a user (safe to expose to frontend)."""
    usage = _get_or_create_usage(db, user_id)
    today = _today()

    # Auto-reset for display purposes
    if usage.last_reset_date < today:
        used = 0
    else:
        used = usage.prompts_used

    return {
        "prompts_used": used,
        "daily_limit": settings.DAILY_AI_LIMIT,
        "prompts_remaining": max(0, settings.DAILY_AI_LIMIT - used),
        "resets_on": str(today),
    }
