"""
Legacy Gemini service wrapper for backward compatibility.
Delegates all calls to the new provider-based router in app/ai/router.py.
"""
from typing import List, Optional

from app.ai.router import (
    generate,
    generate_quiz as router_generate_quiz,
    generate_notes as router_generate_notes,
    process_code_request as router_process_code_request,
)

async def generate_response(
    prompt: str,
    context_chunks: Optional[List[str]] = None,
    mode: str = "explain",
    system_override: Optional[str] = None,
) -> str:
    """Delegates to router.generate with task documents/chat mapping."""
    # Determine appropriate task for router
    if mode == "programming":
        task = "code"
    elif mode == "notes":
        task = "notes"
    elif mode in ["explain", "exam", "research"]:
        # If called from chat context, map to chat
        task = "chat"
    else:
        task = "documents"

    return await generate(
        task=task,
        prompt=prompt,
        context_chunks=context_chunks,
        system_override=system_override,
        mode=mode,
    )

async def generate_quiz(
    context: str,
    quiz_type: str = "mcq",
    difficulty: str = "medium",
    num_questions: int = 10,
    topic: Optional[str] = None,
) -> list:
    """Delegates to router.generate_quiz."""
    return await router_generate_quiz(
        context=context,
        quiz_type=quiz_type,
        difficulty=difficulty,
        num_questions=num_questions,
        topic=topic,
    )

async def generate_notes(
    context: str,
    note_type: str = "summary",
    topic: Optional[str] = None,
) -> str:
    """Delegates to router.generate_notes."""
    return await router_generate_notes(
        context=context,
        note_type=note_type,
        topic=topic,
    )

async def process_code_request(
    code: str,
    language: str,
    action: str,
    target_language: Optional[str] = None,
    error_message: Optional[str] = None,
) -> str:
    """Delegates to router.process_code_request."""
    return await router_process_code_request(
        code=code,
        language=language,
        action=action,
        target_language=target_language,
        error_message=error_message,
    )
