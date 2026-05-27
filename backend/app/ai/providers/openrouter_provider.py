import asyncio
import logging
from typing import Optional
import httpx

from app.core.config import settings
from app.ai.providers.base_provider import BaseProvider

logger = logging.getLogger(__name__)

class OpenRouterProvider(BaseProvider):
    async def generate(
        self,
        prompt: str,
        system_prompt: str,
        model: str,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        task: Optional[str] = None,
    ) -> str:
        if not settings.OPENROUTER_API_KEY:
            raise RuntimeError(
                "OPENROUTER_API_KEY is not set. "
                "Add it to your .env file and restart the server."
            )

        headers = {
            "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
            "Content-Type": "application/json",
            "HTTP-Referer": "https://studyai.com",
            "X-Title": "StudyAI",
        }

        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        url = f"{settings.OPENROUTER_BASE_URL.rstrip('/')}/chat/completions"

        # Construct the fallback chain
        model_chain = [model]
        if task == "assignment" or model == settings.OPENROUTER_ASSIGNMENT_MODEL or "deepseek-r1" in model:
            chain = [
                "deepseek/deepseek-r1:free",
                "qwen/qwen3-235b-a22b:free",
                "meta-llama/llama-3.3-70b-instruct:free"
            ]
            # Strip model if it is already in the fallback chain to prevent duplication
            if model in chain:
                chain.remove(model)
            model_chain = [model] + chain

        max_retries = 3
        last_exception = None

        for current_model in model_chain:
            logger.info("Attempting generation with OpenRouter model: %s", current_model)
            payload = {
                "model": current_model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": max_tokens,
            }

            for attempt in range(max_retries):
                try:
                    # Timeout of 60 seconds per request, balancing slow reasoning and user timeout tolerance
                    async with httpx.AsyncClient(timeout=60.0) as client:
                        response = await client.post(url, headers=headers, json=payload)
                        response.raise_for_status()
                        data = response.json()

                        if "choices" in data and len(data["choices"]) > 0:
                            text = data["choices"][0]["message"]["content"].strip()
                            if text:
                                return text

                        raise RuntimeError("Invalid or empty response structure from OpenRouter")
                except (httpx.HTTPStatusError, httpx.TimeoutException, Exception) as exc:
                    last_exception = exc
                    
                    status_code = None
                    if isinstance(exc, httpx.HTTPStatusError):
                        status_code = exc.response.status_code
                        
                    is_rate_limit_or_overloaded = status_code in [429, 502, 503, 504]
                    is_timeout = isinstance(exc, httpx.TimeoutException) or (status_code == 408)

                    logger.warning(
                        "Model %s failed on attempt %d/%d (status_code=%s, timeout=%s): %s",
                        current_model, attempt + 1, max_retries, status_code, is_timeout, exc
                    )
                    
                    if attempt < max_retries - 1:
                        # Exponential backoff: 1.5s, 3.0s, 6.0s
                        wait_time = (2 ** attempt) * 1.5
                        logger.info("Retrying model %s in %.1fs...", current_model, wait_time)
                        await asyncio.sleep(wait_time)
                    else:
                        logger.error(
                            "Model %s failed completely after %d attempts. Moving to next model in fallback chain.",
                            current_model, max_retries
                        )
                        break  # Fall back to next model in the model_chain

        if last_exception:
            raise last_exception
        raise RuntimeError("OpenRouter generation failed: no model in the fallback chain returned a valid response.")
