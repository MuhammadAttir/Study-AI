"""
Pydantic Schemas for Request/Response Validation
"""
from pydantic import BaseModel, EmailStr, Field
from typing import Optional, List, Any, Dict
from datetime import datetime


# ─── Auth Schemas ─────────────────────────────────────────────────────────────

class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=6)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    created_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


# ─── Subject Schemas ───────────────────────────────────────────────────────────

class SubjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=255)
    semester: Optional[str] = None
    color: Optional[str] = "#6366f1"


class SubjectUpdate(BaseModel):
    name: Optional[str] = None
    semester: Optional[str] = None
    color: Optional[str] = None


class SubjectOut(BaseModel):
    id: int
    user_id: int
    name: str
    semester: Optional[str]
    color: str
    created_at: datetime

    class Config:
        from_attributes = True


# ─── File Schemas ──────────────────────────────────────────────────────────────

class FileOut(BaseModel):
    id: int
    user_id: int
    subject_id: Optional[int]
    filename: str
    original_filename: str
    file_type: str
    file_size: Optional[int]
    uploaded_at: datetime

    class Config:
        from_attributes = True


# ─── Chat Schemas ──────────────────────────────────────────────────────────────

class ChatCreate(BaseModel):
    title: Optional[str] = "New Chat"
    subject_id: Optional[int] = None
    mode: Optional[str] = "explain"


class ChatUpdate(BaseModel):
    title: Optional[str] = None


class MessageOut(BaseModel):
    id: int
    chat_id: int
    sender: str
    message: str
    created_at: datetime

    class Config:
        from_attributes = True


class ChatOut(BaseModel):
    id: int
    user_id: int
    subject_id: Optional[int]
    title: str
    mode: str
    created_at: datetime
    messages: List[MessageOut] = []

    class Config:
        from_attributes = True


class ChatOutBrief(BaseModel):
    id: int
    title: str
    mode: str
    subject_id: Optional[int]
    created_at: datetime

    class Config:
        from_attributes = True


class SendMessage(BaseModel):
    message: str = Field(..., min_length=1)
    file_ids: Optional[List[int]] = []


# ─── AI Schemas ────────────────────────────────────────────────────────────────

class AIRequest(BaseModel):
    prompt: str = Field(..., min_length=1)
    mode: Optional[str] = "explain"
    file_ids: Optional[List[int]] = []
    language: Optional[str] = None  # for programming mode


class AIResponse(BaseModel):
    response: str
    mode: str
    sources: Optional[List[str]] = []


class CodeRequest(BaseModel):
    code: str
    language: str
    action: str  # explain, debug, optimize, convert, generate
    target_language: Optional[str] = None  # for convert action
    error_message: Optional[str] = None  # for debug action


# ─── Quiz Schemas ──────────────────────────────────────────────────────────────

class QuizCreate(BaseModel):
    title: str
    subject_id: Optional[int] = None
    file_ids: Optional[List[int]] = []
    quiz_type: str = "mcq"  # mcq, true_false, short, viva
    difficulty: str = "medium"
    num_questions: int = Field(default=10, ge=1, le=30)
    topic: Optional[str] = None


class QuizSubmit(BaseModel):
    quiz_id: int
    answers: Dict[int, Any]  # question_index -> answer
    time_taken: Optional[int] = None  # seconds


class QuizOut(BaseModel):
    id: int
    user_id: int
    subject_id: Optional[int]
    title: str
    quiz_type: str
    difficulty: str
    questions: Optional[List[Dict]]
    score: Optional[float]
    total_questions: int
    completed: bool
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Notes Schemas ─────────────────────────────────────────────────────────────

class NotesRequest(BaseModel):
    file_ids: List[int]
    note_type: str = "summary"  # summary, detailed, bullets, flashcards, keypoints, formulas, definitions, exam
    topic: Optional[str] = None


# ─── Search Schemas ────────────────────────────────────────────────────────────

class SearchQuery(BaseModel):
    query: str = Field(..., min_length=1)
    search_type: Optional[str] = "all"  # all, files, chats, notes
    subject_id: Optional[int] = None


# ─── AI Usage Schemas ──────────────────────────────────────────────────────────

class AIUsageOut(BaseModel):
    prompts_used: int
    daily_limit: int
    prompts_remaining: int
    resets_on: str


# ─── Assignment Schemas ──────────────────────────────────────────────────────────

class AssignmentCreate(BaseModel):
    topic: str = Field(..., min_length=2, max_length=500)
    academic_level: str  # School, College, University
    word_count: int      # 600, 800, 1200, 1400
    citation_style: str  # IEEE, APA, MLA, Harvard, Chicago
    template: str        # Formal Academic, Research Style, Minimal, University Report, Presentation Style

    # Student Details
    student_name: Optional[str] = None
    roll_number: Optional[str] = None
    department: Optional[str] = None
    course_name: Optional[str] = None
    instructor_name: Optional[str] = None
    institution_name: Optional[str] = None
    submission_date: Optional[str] = None
    file_ids: Optional[List[int]] = []


class AssignmentOut(BaseModel):
    id: int
    user_id: int
    topic: str
    academic_level: str
    word_count: int
    citation_style: str
    template: str
    student_name: Optional[str]
    roll_number: Optional[str]
    department: Optional[str]
    course_name: Optional[str]
    instructor_name: Optional[str]
    institution_name: Optional[str]
    submission_date: Optional[str]
    content: str
    created_at: datetime

    class Config:
        from_attributes = True

