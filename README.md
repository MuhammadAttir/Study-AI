# StudyAI — AI-Powered Study & Programming Assistant

A full-stack, production-ready application that lets you chat with documents, generate quizzes, get AI-powered explanations, write and debug code, and generate smart study notes — powered by **Google Gemini 2.5 Flash**.

---

## What's in Study Ai

| Change | Detail |
|--------|--------|
| **Gemini 2.5 Flash** | Upgraded from deprecated `google-generativeai` SDK to modern `google-genai` SDK |
| **Daily AI Limit** | Each user gets 20 AI prompts/day (configurable); resets at midnight UTC |
| **Friendly limit messages** | 429 responses return `{"success": false, "message": "..."}` — no raw server errors |
| **Usage meter** | Sidebar shows live prompt usage bar with colour coding |
| **AIUsage DB table** | New table tracks per-user daily usage with auto-reset |
| **Structured logging** | All AI errors logged with full tracebacks, not silently swallowed |
| **Lazy Gemini client** | Client initialises on first use; missing API key gives a clear message, not a crash |

---

## Tech Stack

| Layer | Tech |
|-------|------|
| Frontend | React 18, Vite, Tailwind CSS, React Router v6, Axios |
| Backend | FastAPI 0.115, SQLAlchemy 2, Pydantic v2, JWT |
| Database | MySQL 8 |
| AI Router | Provider Architecture: OpenRouter (DeepSeek) & Google Gemini 2.5 Flash (`google-genai` SDK) |
| Deployment | Vercel (frontend) · Railway / Render (backend) |

---

## Features

- **JWT Authentication** — register/login, bcrypt hashing, protected routes
- **AI Chat** — ChatGPT-style UI, 5 modes: Explain · Exam Prep · Research · Programming · Quiz
- **Document Upload** — PDF, DOCX, PPTX, TXT, code files; drag-and-drop with progress bar
- **RAG System** — text extraction + sentence-aware chunking + keyword retrieval
- **Quiz Generator** — MCQ, True/False, Short Answer, Viva; timer + score tracking
- **Notes Generator** — 8 types: Summary · Detailed · Bullets · Flashcards · Key Points · Formulas · Glossary · Exam Prep
- **Code Assistant** — Monaco editor; Explain · Debug · Optimise · Convert · Generate
- **Subject Organisation** — group files and chats by subject / semester
- **Global Search** — across documents, chats, and content
- **Daily AI Limit** — 20 prompts/day per user, resets at midnight UTC
- **Dark / Light mode**

---

## Project Structure

```
studyai/
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI entry point
│   │   ├── core/
│   │   │   └── config.py                # All settings (Pydantic Settings)
│   │   ├── database/
│   │   │   └── session.py               # Engine, SessionLocal, Base
│   │   ├── models/
│   │   │   └── models.py                # ORM models incl. AIUsage
│   │   ├── schemas/
│   │   │   └── schemas.py               # Pydantic request/response schemas
│   │   ├── auth/
│   │   │   └── jwt.py                   # JWT creation, verification
│   │   ├── ai/
│   │   │   └── gemini_service.py        # Gemini 2.5 Flash (google-genai SDK)
│   │   ├── services/
│   │   │   ├── document_service.py      # Text extraction + chunking
│   │   │   └── ai_limit_service.py      # Daily prompt limit logic
│   │   └── routes/
│   │       ├── auth.py                  # /api/auth
│   │       ├── files.py                 # /api/files
│   │       ├── ai.py                    # /api/ai  ← limit enforced
│   │       ├── chat.py                  # /api/chat ← limit enforced
│   │       ├── quiz.py                  # /api/quiz ← limit enforced
│   │       ├── subjects.py              # /api/subjects
│   │       └── search.py               # /api/search
│   ├── uploads/                         # User file storage (git-ignored)
│   ├── requirements.txt
│   ├── .env.example
│   ├── railway.toml
│   └── render.yaml
│
└── frontend/
    ├── src/
    │   ├── main.jsx
    │   ├── App.jsx
    │   ├── index.css
    │   ├── context/
    │   │   ├── AuthContext.jsx
    │   │   └── ThemeContext.jsx
    │   ├── services/
    │   │   └── api.js          # Handles 429 limit responses with toast
    │   ├── layouts/
    │   │   └── AppLayout.jsx   # Sidebar with live usage meter
    │   └── pages/
    │       ├── LoginPage.jsx
    │       ├── RegisterPage.jsx
    │       ├── DashboardPage.jsx
    │       ├── ChatPage.jsx
    │       ├── FilesPage.jsx
    │       ├── QuizPage.jsx
    │       ├── SubjectsPage.jsx
    │       ├── NotesPage.jsx
    │       └── CodePage.jsx
    ├── package.json
    ├── tailwind.config.js
    └── vercel.json
```

---

## Quick Start

### Prerequisites

- Python 3.11+
- Node.js 18+
- MySQL 8.0+
- Gemini API key → [aistudio.google.com](https://aistudio.google.com/app/apikey)

### 1. Database

```bash
mysql -u root -p < backend/database_setup.sql
```

### 2. Backend

```bash
cd backend

python -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate

pip install -r requirements.txt

cp .env.example .env
# Edit .env — set DATABASE_URL, GEMINI_API_KEY, secret keys

uvicorn app.main:app --reload --port 8000
```

On first start, SQLAlchemy creates all tables automatically, including the new `ai_usage` table.

Visit **http://localhost:8000/docs** for the interactive API docs.

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env            # Set VITE_API_URL=http://localhost:8000
npm run dev
```

Visit **http://localhost:3000**

---

## Environment Variables

### Backend `.env`

```env
# Database
DATABASE_URL=mysql+pymysql://root:password@localhost:3306/studyai

# Google Gemini — MUST use google-genai SDK, model gemini-2.5-flash
GEMINI_API_KEY=your-gemini-api-key-here
GEMINI_MODEL=gemini-2.5-flash

# OpenRouter API (DeepSeek integration)
OPENROUTER_API_KEY=your-openrouter-api-key-here
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_CHAT_MODEL=deepseek/deepseek-chat
OPENROUTER_CODE_MODEL=deepseek/deepseek-coder
OPENROUTER_ASSIGNMENT_MODEL=deepseek/deepseek-chat

# Daily AI prompt limit per user (resets midnight UTC)
DAILY_AI_LIMIT=20

# Security
JWT_SECRET_KEY=random-32-char-string
SECRET_KEY=another-random-32-char-string

# CORS
CORS_ORIGINS=["http://localhost:3000","https://your-app.vercel.app"]
```

### Frontend `.env`

```env
VITE_API_URL=http://localhost:8000
```

---

## API Reference

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register — returns JWT |
| POST | `/api/auth/login` | Login — returns JWT |
| GET | `/api/auth/me` | Current user profile |

### Files
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/files/upload` | Upload file (multipart/form-data) |
| GET | `/api/files/` | List files (optional `?subject_id=`) |
| DELETE | `/api/files/{id}` | Delete file + chunks |

### AI *(all count toward daily limit)*
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/ai/usage` | Current usage stats (no AI cost) |
| POST | `/api/ai/ask` | Ask AI with optional file context |
| POST | `/api/ai/code` | Code explain/debug/optimise/convert/generate |
| POST | `/api/ai/notes` | Generate study notes (8 types) |
| POST | `/api/ai/summarize/{id}` | Summarise a single file |

### Chat *(messages count toward daily limit)*
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/chat/` | List chats |
| POST | `/api/chat/` | Create chat |
| GET | `/api/chat/{id}` | Get chat + all messages |
| POST | `/api/chat/{id}/messages` | Send message, receive AI reply |
| PATCH | `/api/chat/{id}` | Rename chat |
| DELETE | `/api/chat/{id}` | Delete chat |

### Quiz *(generate counts toward daily limit)*
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/quiz/generate` | Generate quiz with AI |
| GET | `/api/quiz/` | List quizzes |
| GET | `/api/quiz/{id}` | Get quiz |
| POST | `/api/quiz/{id}/submit` | Submit answers, get score |
| DELETE | `/api/quiz/{id}` | Delete quiz |

### Assignments *(max 2 generations/day, resets midnight UTC)*
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/assignments/generate` | Generate long-form academic assignment sequentially |
| GET | `/api/assignments/` | List assignments |
| GET | `/api/assignments/{id}` | Get assignment details |
| GET | `/api/assignments/{id}/export/{format}` | Download assignment as DOCX or PDF |
| DELETE | `/api/assignments/{id}` | Delete assignment |

---

## Daily AI Limit — How It Works

1. `AIUsage` table stores one row per user: `prompts_used` + `last_reset_date`.
2. On every AI request, `ai_limit_service.check_and_increment_usage()` is called **before** Gemini.
3. If `last_reset_date < today (UTC)` → counter is reset to 0.
4. If `prompts_used >= DAILY_AI_LIMIT` → returns `(False, friendly_message)`.
5. Routes return **HTTP 429** with:
   ```json
   {
     "success": false,
     "message": "You have reached your daily AI limit of 20 prompts. Your limit will reset at midnight UTC. Please try again tomorrow."
   }
   ```
6. Frontend `api.js` interceptor catches 429 and shows a toast notification automatically.
7. Sidebar usage meter (`/api/ai/usage`) shows live `prompts_used / daily_limit`.

To change the limit, set `DAILY_AI_LIMIT=30` in `.env` and restart.

---

## Gemini SDK Migration Notes

| Old (broken) | New (v2.0) |
|---|---|
| `pip install google-generativeai` | `pip install google-genai` |
| `import google.generativeai as genai` | `from google import genai` + `from google.genai import types` |
| `genai.configure(api_key=...)` | `client = genai.Client(api_key=...)` |
| `genai.GenerativeModel("gemini-1.5-flash")` | Removed — model passed per call |
| `model.generate_content(prompt, generation_config=genai.GenerationConfig(...))` | `client.models.generate_content(model=..., contents=..., config=types.GenerateContentConfig(...))` |
| `gemini-1.5-flash` / `gemini-1.5-pro` | `gemini-2.5-flash` |

All model names are read from `settings.GEMINI_MODEL` — **no hardcoded strings** anywhere in the codebase.

---

## Deployment

### Backend → Railway

```bash
# Push to GitHub, connect repo in Railway dashboard
# Set env vars (DATABASE_URL, GEMINI_API_KEY, JWT_SECRET_KEY, etc.)
# railway.toml is already configured
```

### Backend → Render

```bash
# render.yaml is already configured
# New Web Service → connect repo → set env vars
```

### Frontend → Vercel

```bash
cd frontend
npm run build          # verify build locally first
# Push to GitHub → connect to Vercel
# Set env var: VITE_API_URL=https://your-backend.railway.app
```

---

## Upgrading Existing Installations

If you have an existing database from v1.0:

```bash
# The AIUsage table is created automatically on startup via SQLAlchemy
# No manual migration needed — just restart the backend after updating
uvicorn app.main:app --reload
```

Existing users will get their `AIUsage` row created on their first AI request.

---

## License

MIT

To run it:

cd backend
venv\Scripts\activate
uvicorn app.main:app --reload --port 8000

open new terminal:
cd frontend
npm run dev