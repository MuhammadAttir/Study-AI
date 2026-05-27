"""
Application Configuration Settings
"""
from pydantic_settings import BaseSettings
from typing import List


class Settings(BaseSettings):
    # App
    APP_NAME: str = "StudyAI"
    DEBUG: bool = False
    SECRET_KEY: str = "your-super-secret-key-change-in-production"

    # JWT
    JWT_SECRET_KEY: str = "jwt-secret-key-change-in-production"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours

    # Database
    DATABASE_URL: str = "mysql+pymysql://root:password@localhost:3306/studyai"

    # Google Gemini — modern SDK (google-genai)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"  # default; override via .env

    # OpenRouter API
    OPENROUTER_API_KEY: str = ""
    OPENROUTER_BASE_URL: str = "https://openrouter.ai/api/v1"
    OPENROUTER_CHAT_MODEL: str = "qwen/qwen3-235b-a22b:free"
    OPENROUTER_CODE_MODEL: str = "qwen/qwen3-coder:free"
    OPENROUTER_ASSIGNMENT_MODEL: str = "deepseek/deepseek-r1:free"


    # Daily AI Prompt Limit
    DAILY_AI_LIMIT: int = 20  # prompts per user per day

    # File Upload
    UPLOAD_DIR: str = "uploads"
    MAX_FILE_SIZE_MB: int = 50
    ALLOWED_EXTENSIONS: List[str] = [
        "pdf", "docx", "pptx", "txt", "py", "js", "ts",
        "java", "cpp", "c", "cs", "go", "rs", "md",
    ]

    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:5173",
        "https://your-frontend.vercel.app",
    ]

    # Chunking
    CHUNK_SIZE: int = 1000
    CHUNK_OVERLAP: int = 200

    class Config:
        env_file = ".env"
        case_sensitive = True


settings = Settings()
