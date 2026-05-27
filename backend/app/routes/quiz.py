"""
Quiz Routes
Quiz generation calls Gemini and is subject to the daily AI prompt limit.
"""
import logging
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from typing import List

from app.database.session import get_db
from app.auth.jwt import get_current_user
from app.models.models import User, Quiz, UploadedFile
from app.schemas.schemas import QuizCreate, QuizSubmit, QuizOut
from app.ai import router as ai_router
from app.services.ai_limit_service import check_and_increment_usage

logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/generate", response_model=QuizOut, status_code=status.HTTP_201_CREATED)
async def create_quiz(
    data: QuizCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Generate a quiz from uploaded files using AI."""
    allowed, msg = check_and_increment_usage(db, current_user.id)
    if not allowed:
        return JSONResponse(status_code=429, content={"success": False, "message": msg})

    try:
        context_text = ""
        if data.file_ids:
            files = (
                db.query(UploadedFile)
                .filter(
                    UploadedFile.id.in_(data.file_ids),
                    UploadedFile.user_id == current_user.id,
                )
                .all()
            )
            context_text = "\n\n".join(f.extracted_text or "" for f in files)

        if not context_text and data.topic:
            context_text = f"Generate questions about: {data.topic}"

        if not context_text:
            raise HTTPException(
                status_code=400,
                detail="No content to generate quiz from. Upload files or specify a topic.",
            )

        questions = await ai_router.generate_quiz(
            context=context_text,
            quiz_type=data.quiz_type,
            difficulty=data.difficulty,
            num_questions=data.num_questions,
            topic=data.topic,
        )

        if not questions:
            raise HTTPException(
                status_code=500,
                detail="AI could not generate quiz questions. Please try again or use different content.",
            )

        quiz = Quiz(
            user_id=current_user.id,
            subject_id=data.subject_id,
            title=data.title,
            quiz_type=data.quiz_type,
            difficulty=data.difficulty,
            questions=questions,
            total_questions=len(questions),
        )
        db.add(quiz)
        db.commit()
        db.refresh(quiz)
        return quiz

    except HTTPException:
        raise
    except Exception as exc:
        logger.error("create_quiz error: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail="Quiz generation failed. Please try again.")


@router.get("/", response_model=List[QuizOut])
def list_quizzes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Quiz)
        .filter(Quiz.user_id == current_user.id)
        .order_by(Quiz.created_at.desc())
        .all()
    )


@router.get("/{quiz_id}", response_model=QuizOut)
def get_quiz(
    quiz_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return quiz


@router.post("/{quiz_id}/submit", response_model=QuizOut)
def submit_quiz(
    quiz_id: int,
    data: QuizSubmit,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Submit answers and calculate score (no AI cost)."""
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")

    questions = quiz.questions or []
    correct = 0

    for idx, question in enumerate(questions):
        user_answer = data.answers.get(idx)
        if quiz.quiz_type == "mcq":
            if user_answer == question.get("correct"):
                correct += 1
        elif quiz.quiz_type == "true_false":
            if str(user_answer).lower() == str(question.get("correct")).lower():
                correct += 1

    score = (correct / len(questions) * 100) if questions else 0
    quiz.score = round(score, 1)
    quiz.completed = True
    quiz.time_taken = data.time_taken
    db.commit()
    db.refresh(quiz)
    return quiz


@router.delete("/{quiz_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quiz(
    quiz_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.id == quiz_id, Quiz.user_id == current_user.id).first()
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    db.delete(quiz)
    db.commit()
