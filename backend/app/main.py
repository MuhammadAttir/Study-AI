"""
StudyAI — Main FastAPI Application Entry Point
"""
import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.database.session import engine, Base
from app.routes import auth, files, ai, chat, quiz, subjects, search, assignments

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(name)s — %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create all DB tables (including new AIUsage table)
    Base.metadata.create_all(bind=engine)
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
    logger.info("StudyAI started — model: %s | daily limit: %d prompts/user",
                settings.GEMINI_MODEL, settings.DAILY_AI_LIMIT)
    yield
    logger.info("StudyAI shutting down")


app = FastAPI(
    title="StudyAI API",
    description="AI-powered Study & Programming Assistant — Gemini 2.5 Flash",
    version="2.0.0",
    lifespan=lifespan,
)

# ── CORS ────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Static file serving for uploads ─────────────────────────────────────────
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# ── API routes ───────────────────────────────────────────────────────────────
app.include_router(auth.router,     prefix="/api/auth",     tags=["Authentication"])
app.include_router(files.router,    prefix="/api/files",    tags=["File Management"])
app.include_router(ai.router,       prefix="/api/ai",       tags=["AI Assistant"])
app.include_router(chat.router,     prefix="/api/chat",     tags=["Chat"])
app.include_router(quiz.router,     prefix="/api/quiz",     tags=["Quiz"])
app.include_router(subjects.router, prefix="/api/subjects", tags=["Subjects"])
app.include_router(search.router,   prefix="/api/search",   tags=["Search"])
app.include_router(assignments.router, prefix="/api/assignments", tags=["Assignments"])



@app.get("/", tags=["Health"])
async def root():
    return {
        "app": settings.APP_NAME,
        "version": "2.0.0",
        "model": settings.GEMINI_MODEL,
        "status": "running",
    }


@app.get("/health", tags=["Health"])
async def health_check():
    return {"status": "healthy", "model": settings.GEMINI_MODEL}
