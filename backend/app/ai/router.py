import asyncio
import json
import logging
from typing import List, Optional

from app.core.config import settings
from app.ai.providers.gemini_provider import GeminiProvider
from app.ai.providers.openrouter_provider import OpenRouterProvider

logger = logging.getLogger(__name__)

# Providers instances
_gemini_provider = GeminiProvider()
_openrouter_provider = OpenRouterProvider()

# ── System prompts per task/mode ─────────────────────────────────────────────
MODE_SYSTEM_PROMPTS = {
    "explain": (
        "You are a friendly, expert tutor. Explain concepts clearly and thoroughly. "
        "Use examples, analogies, and step-by-step breakdowns. Format responses with markdown. "
        "Always check understanding and offer to clarify further."
    ),
    "exam": (
        "You are a strict exam preparation assistant. Provide precise, exam-ready answers. "
        "Focus on key points, definitions, and formulas likely to appear in exams. "
        "Use bullet points and structured formatting. Be concise but complete."
    ),
    "research": (
        "You are a research assistant. Provide deep, analytical responses. "
        "Cite key concepts from the provided context. Identify patterns and connections. "
        "Use academic language and structured analysis."
    ),
    "programming": (
        "You are an expert programming assistant. Help with code explanation, debugging, "
        "optimization, and generation. Always provide working code examples. "
        "Explain what the code does step by step. Use proper markdown code blocks with language tags."
    ),
    "quiz": (
        "You are a quiz generator. Create clear, fair, and educational quiz questions. "
        "Format output as structured JSON when asked. Include explanations for correct answers."
    ),
    "notes": (
        "You are a study notes expert. Create well-organised, concise study notes. "
        "Use headings, bullet points, and structured formats. Highlight key terms and definitions."
    ),
    "assignment": (
        "You are an expert academic writer and assignment generator. "
        "Your job is to create HIGH-QUALITY, well-structured academic assignment content. "
        "\n\nSTRICT RULES YOU MUST FOLLOW:"
        "\n\n1. OUTPUT STRUCTURE"
        "\n- Each section must appear ONLY ONCE."
        "\n- Use this format: 1. Introduction, 2. Main Body sections, 3. Conclusion, 4. References (if required)."
        "\n\n2. HEADING RULES"
        "\n- Never duplicate headings."
        "\n- Never repeat numbering."
        "\n- Never write the same heading more than once."
        "\n- Never restart numbering inside sections."
        "\n\n3. SOURCE MATERIALS RULE"
        "\n- If source materials are provided, use them ONLY for reference context."
        "\n- Do NOT list or mention file names unless explicitly asked."
        "\n- If no source materials are provided, continue normally using general knowledge."
        "\n\n4. CONTENT QUALITY RULES"
        "\n- Write in formal academic tone."
        "\n- Maintain clarity and logical flow."
        "\n- Avoid repetition of sentences or ideas."
        "\n- Each paragraph must introduce NEW information."
        "\n\n5. FORMATTING RULES (CRITICAL)"
        "\n- Do NOT use markdown symbols like #, ##, ###, **, *, or _."
        "\n- Do NOT use bullet points with - or *."
        "\n- Use clean numbered headings only (e.g. 1. Introduction, 2. Background, 2.1 Sub-topic)."
        "\n- Keep consistent spacing between sections."
        "\n- Output must be plain text with numbered headings — no markdown whatsoever."
        "\n\n6. WORD COUNT RULE"
        "\n- Respect requested word count strictly (plus or minus 5% tolerance)."
        "\n\n7. CITATION RULE"
        "\n- Use the requested citation style only."
        "\n- Do not invent fake citations — use realistic academic sources."
        "\n\n8. FAILURE PREVENTION RULE"
        "\n- If input is unclear, still generate a full assignment."
        "\n- Do NOT return an empty response."
        "\n- Do NOT ask follow-up questions."
        "\n\nOUTPUT MUST ALWAYS BE COMPLETE AND READY FOR PDF EXPORT."
    )
}

_FALLBACK_ERROR = (
    "The AI service is temporarily unavailable. "
    "Please check your API key configuration and try again."
)

# Helper to combine prompt with context chunks (Legacy Gemini style)
def _build_combined_prompt(
    prompt: str,
    context_chunks: Optional[List[str]],
    system_prompt: str,
) -> str:
    parts: List[str] = [system_prompt, ""]
    if context_chunks:
        context_text = "\n\n---\n\n".join(context_chunks[:5])
        parts += [f"DOCUMENT CONTEXT:\n{context_text}", "", "---", ""]
    parts += [f"USER QUERY:\n{prompt}"]
    return "\n".join(parts)


async def generate(
    task: str,
    prompt: str,
    context_chunks: Optional[List[str]] = None,
    system_override: Optional[str] = None,
    mode: str = "explain",
    temperature: float = 0.7,
    max_tokens: int = 2048,
) -> str:
    """
    Generate text using the provider routing architecture.
    Returns user-friendly error text instead of raising to avoid crashing route logic.
    """
    # 1. Determine provider & model
    if task in ["documents", "notes", "quiz"]:
        provider = _gemini_provider
        model = settings.GEMINI_MODEL or "gemini-2.5-flash"
    elif task in ["chat", "code", "assignment"]:
        provider = _openrouter_provider
        if task == "chat":
            model = settings.OPENROUTER_CHAT_MODEL or "deepseek/deepseek-chat"
        elif task == "code":
            model = settings.OPENROUTER_CODE_MODEL or "deepseek/deepseek-coder"
        else:
            model = settings.OPENROUTER_ASSIGNMENT_MODEL or "deepseek/deepseek-chat"
    else:
        # Fallback to Gemini
        provider = _gemini_provider
        model = settings.GEMINI_MODEL or "gemini-2.5-flash"

    # 2. Get system prompt
    system_prompt = system_override or MODE_SYSTEM_PROMPTS.get(
        task if task in MODE_SYSTEM_PROMPTS else mode,
        MODE_SYSTEM_PROMPTS["explain"]
    )

    try:
        # 3. Call generation based on provider style
        if provider == _gemini_provider:
            # Gemini expects combined prompt exactly as in the stable version
            full_prompt = _build_combined_prompt(prompt, context_chunks, system_prompt)
            # Pass system prompt as empty because it's already embedded in full_prompt
            text = await provider.generate(
                prompt=full_prompt,
                system_prompt="",
                model=model,
                temperature=temperature,
                max_tokens=max_tokens,
                task=task,
            )
            return text
        else:
            # OpenRouter / OpenAI styles expect separate system prompt and user prompt
            user_prompt_parts = []
            if context_chunks:
                context_text = "\n\n---\n\n".join(context_chunks[:5])
                user_prompt_parts += [f"DOCUMENT CONTEXT:\n{context_text}", "", "---", ""]
            user_prompt_parts += [prompt]
            user_prompt = "\n".join(user_prompt_parts)

            try:
                text = await provider.generate(
                    prompt=user_prompt,
                    system_prompt=system_prompt,
                    model=model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    task=task,
                )
                return text
            except Exception as primary_exc:
                logger.warning(
                    "Primary provider (%s, model=%s) failed: %s. Falling back to GeminiProvider...",
                    provider.__class__.__name__, model, primary_exc, exc_info=True
                )
                # Fallback to Gemini
                fallback_model = settings.GEMINI_MODEL or "gemini-2.5-flash"
                full_prompt = _build_combined_prompt(prompt, context_chunks, system_prompt)
                fallback_text = await _gemini_provider.generate(
                    prompt=full_prompt,
                    system_prompt="",
                    model=fallback_model,
                    temperature=temperature,
                    max_tokens=max_tokens,
                    task=task,
                )
                logger.info("Successfully recovered using Gemini fallback.")
                return fallback_text

    except Exception as exc:
        logger.error("AI Router generate failed completely for task %s (provider=%s): %s", task, provider.__class__.__name__, exc, exc_info=True)
        err_str = str(exc).lower()
        if "401" in err_str or "unauthorized" in err_str or "api_key" in err_str:
            return "Configuration error: The API key for the AI provider is invalid or missing. Please verify your .env file."
        if "429" in err_str or "quota" in err_str or "rate limit" in err_str:
            return "AI provider limit reached: The configured AI service has exceeded its quota or request rate limit. Please try again later."
        if "timeout" in err_str:
            return "Connection timeout: The request to the AI provider timed out. Please try again."
        return _FALLBACK_ERROR


# ── Specialized Helper Functions ────────────────────────────────────────────

async def generate_quiz(
    context: str,
    quiz_type: str = "mcq",
    difficulty: str = "medium",
    num_questions: int = 10,
    topic: Optional[str] = None,
) -> list:
    """Generate quiz questions via Gemini; returns a list of dicts."""
    topic_clause = f"specifically about '{topic}'" if topic else ""

    format_map = {
        "mcq": (
            'Return a JSON array:\n'
            '[{"question":"...","options":["A) ...","B) ...","C) ...","D) ..."],'
            '"correct":"A","explanation":"..."}]'
        ),
        "true_false": (
            'Return a JSON array:\n'
            '[{"question":"...","correct":true,"explanation":"..."}]'
        ),
        "short": (
            'Return a JSON array:\n'
            '[{"question":"...","answer":"Brief answer","explanation":"Detailed explanation"}]'
        ),
        "viva": (
            'Return a JSON array:\n'
            '[{"question":"...","answer":"Comprehensive answer","follow_up":"Follow-up question"}]'
        ),
    }
    format_instructions = format_map.get(quiz_type, format_map["mcq"])

    prompt = (
        f"Generate {num_questions} {difficulty} difficulty {quiz_type} questions "
        f"{topic_clause} based on this content:\n\n"
        f"{context[:3000]}\n\n"
        f"{format_instructions}\n\n"
        "Return ONLY valid JSON — no markdown fences, no preamble."
    )

    # Call Gemini task quiz
    text = await generate(
        task="quiz",
        prompt=prompt,
        temperature=0.5,
        max_tokens=3000,
    )

    try:
        # Strip markdown fences if the model added them
        if text.startswith("```"):
            text = text.split("\n", 1)[-1]
            text = text.rsplit("```", 1)[0]
        text = text.strip()
        return json.loads(text)
    except json.JSONDecodeError as exc:
        logger.error("Quiz JSON parse error: %s. Response text was: %s", exc, text)
        return []
    except Exception as exc:
        logger.error("Error formatting quiz response: %s", exc, exc_info=True)
        return []


async def generate_notes(
    context: str,
    note_type: str = "summary",
    topic: Optional[str] = None,
) -> str:
    """Generate study notes from document context via Gemini."""
    topic_clause = f" about '{topic}'" if topic else ""

    instructions = {
        "summary":     f"Write a concise summary{topic_clause} of the following content in 3–5 paragraphs.",
        "detailed":    f"Write comprehensive detailed notes{topic_clause} with all key information, examples, and explanations.",
        "bullets":     f"Create organised bullet-point notes{topic_clause} with main topics and subtopics.",
        "flashcards":  f"Create flashcard pairs{topic_clause} in the format **Term:** definition. One pair per line.",
        "keypoints":   f"Extract the 10–15 most important key points{topic_clause}. Number each point.",
        "formulas":    f"Extract all formulas, equations, and mathematical expressions{topic_clause}. Show each with an explanation.",
        "definitions": f"Extract all key terms and their definitions{topic_clause}. Format as a glossary.",
        "exam":        f"Create exam preparation notes{topic_clause}: key concepts, likely exam questions, and important facts to memorise.",
    }

    instruction = instructions.get(note_type, instructions["summary"])
    prompt = (
        f"{instruction}\n\n"
        f"CONTENT:\n{context[:4000]}\n\n"
        "Format your response with proper markdown headings and structure."
    )

    return await generate(
        task="notes",
        prompt=prompt,
        temperature=0.7,
        max_tokens=2048,
    )


async def process_code_request(
    code: str,
    language: str,
    action: str,
    target_language: Optional[str] = None,
    error_message: Optional[str] = None,
) -> str:
    """Handle programming assistant requests via OpenRouter (deepseek-coder)."""
    error_clause = f"Error message: {error_message}" if error_message else "Find all bugs and issues."

    prompts = {
        "explain": (
            f"Explain this {language} code in detail. Describe what each part does, "
            f"the logic flow, and any important patterns:\n\n```{language}\n{code}\n```"
        ),
        "debug": (
            f"Debug this {language} code. {error_clause}\n\n```{language}\n{code}\n```\n\n"
            "Provide the fixed code and explain what was wrong."
        ),
        "optimize": (
            f"Optimise this {language} code for performance, readability, and best practices:\n\n"
            f"```{language}\n{code}\n```\n\nShow the optimised version and explain the improvements."
        ),
        "convert": (
            f"Convert this {language} code to {target_language}:\n\n```{language}\n{code}\n```\n\n"
            f"Provide the complete {target_language} equivalent with explanations."
        ),
        "generate": (
            f"Generate {language} code based on this description:\n{code}\n\n"
            "Provide clean, well-commented, production-ready code."
        ),
    }

    prompt = prompts.get(action, prompts["explain"])
    return await generate(
        task="code",
        prompt=prompt,
        temperature=0.3, # lower temperature for coding tasks
        max_tokens=3000,
    )
