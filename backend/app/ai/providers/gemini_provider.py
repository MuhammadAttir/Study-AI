import asyncio
import logging
from typing import Optional
from google import genai
from google.genai import types

from app.core.config import settings
from app.ai.providers.base_provider import BaseProvider

logger = logging.getLogger(__name__)

class GeminiProvider(BaseProvider):
    def __init__(self):
        self._client: Optional[genai.Client] = None

    def _get_client(self) -> genai.Client:
        if self._client is None:
            if not settings.GEMINI_API_KEY:
                raise RuntimeError(
                    "GEMINI_API_KEY is not set. "
                    "Add it to your .env file and restart the server."
                )
            self._client = genai.Client(api_key=settings.GEMINI_API_KEY)
        return self._client

    async def generate(
        self,
        prompt: str,
        system_prompt: str,
        model: str,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        task: Optional[str] = None,
    ) -> str:
        # Note: If system_prompt is provided separately, we set it in the config.
        # But if the router already combined it into the prompt (legacy behavior),
        # we can just pass the prompt directly.
        config_args = {
            "temperature": temperature,
            "max_output_tokens": max_tokens,
        }
        if system_prompt:
            config_args["system_instruction"] = system_prompt

        max_retries = 3
        for attempt in range(max_retries):
            try:
                client = self._get_client()
                response = client.models.generate_content(
                    model=model or settings.GEMINI_MODEL or "gemini-2.5-flash",
                    contents=prompt,
                    config=types.GenerateContentConfig(**config_args),
                )
                text = (response.text or "").strip()
                if not text:
                    raise RuntimeError("AI returned empty response")
                return text
            except Exception as exc:
                if attempt < max_retries - 1:
                    wait_time = (attempt + 1) * 2
                    logger.warning(
                        "GeminiProvider API error: %s. Retrying in %ds (Attempt %d/%d)...",
                        exc, wait_time, attempt + 1, max_retries
                    )
                    await asyncio.sleep(wait_time)
                else:
                    logger.error("GeminiProvider generate error after %d attempts: %s", max_retries, exc)
                    raise exc
