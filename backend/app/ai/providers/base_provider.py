from abc import ABC, abstractmethod
from typing import Optional

class BaseProvider(ABC):
    @abstractmethod
    async def generate(
        self,
        prompt: str,
        system_prompt: str,
        model: str,
        temperature: float = 0.7,
        max_tokens: int = 2048,
        task: Optional[str] = None,
    ) -> str:
        """
        Core text generation method.
        Should handle its own retries and raise errors to be handled by the router.
        """
        pass
