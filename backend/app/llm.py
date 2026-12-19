from dataclasses import dataclass
from typing import Protocol

import groq


class LLMBusy(Exception):
    """Rate limit or quota reached."""


class LLMUnavailable(Exception):
    """The provider failed or couldn't be reached."""


class InvalidOutput(Exception):
    """The provider couldn't produce output matching the schema."""


@dataclass(frozen=True)
class Completion:
    text: str
    prompt_tokens: int
    completion_tokens: int


class LLM(Protocol):
    def complete(
        self, messages: list[dict[str, str]], schema: dict, max_tokens: int = 1500
    ) -> Completion: ...


class GroqLLM:
    def __init__(self, api_key: str, model: str):
        self.model = model
        # Retries are ours to control: each one costs scarce daily tokens.
        self.client = groq.Groq(api_key=api_key, timeout=45, max_retries=0)

    def complete(
        self, messages: list[dict[str, str]], schema: dict, max_tokens: int = 1500
    ) -> Completion:
        try:
            response = self.client.chat.completions.create(
                model=self.model,
                messages=messages,
                temperature=0.4,
                max_completion_tokens=max_tokens,
                reasoning_effort="low",
                include_reasoning=False,
                response_format={
                    "type": "json_schema",
                    "json_schema": {"name": "court", "strict": True, "schema": schema},
                },
            )
        except groq.RateLimitError as error:
            raise LLMBusy from error
        except groq.BadRequestError as error:
            if "json_validate_failed" in str(error):
                raise InvalidOutput from error
            raise LLMUnavailable from error
        except groq.APIError as error:
            raise LLMUnavailable from error
        usage = response.usage
        return Completion(
            text=response.choices[0].message.content or "",
            prompt_tokens=usage.prompt_tokens if usage else 0,
            completion_tokens=usage.completion_tokens if usage else 0,
        )
