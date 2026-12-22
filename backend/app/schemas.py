from typing import Literal

from pydantic import BaseModel, ConfigDict

Severity = Literal["low", "medium", "high"]
VerdictName = Literal["not_guilty", "guilty", "guilty_with_fixes"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Charge(Strict):
    line: int
    quote: str  # copied from that line, so the charge can be checked against the code
    issue: str
    severity: Severity


class Prosecution(Strict):
    opening: str
    charges: list[Charge]


class Answer(Strict):
    charge: int
    argument: str
    concede: bool


class Defence(Strict):
    opening: str
    answers: list[Answer]


class Ruling(Strict):
    charge: int
    guilty: bool
    severity: Severity
    reason: str


class Edit(Strict):
    start_line: int
    end_line: int
    replacement: str


class Verdict(Strict):
    summary: str
    rulings: list[Ruling]
    patch: list[Edit]


def _plain(node: object) -> object:
    """Drop limits that constrained decoding may not support. Pydantic still enforces them."""
    unsupported = {"minItems", "maxItems", "minLength", "maxLength", "minimum", "maximum", "title"}
    if isinstance(node, dict):
        return {k: _plain(v) for k, v in node.items() if k not in unsupported}
    if isinstance(node, list):
        return [_plain(item) for item in node]
    return node


SCHEMAS = {model: _plain(model.model_json_schema()) for model in (Prosecution, Defence, Verdict)}


Language = Literal[
    "python", "javascript", "typescript", "java", "go", "rust",
    "c", "cpp", "csharp", "php", "ruby", "sql", "other",
]  # fmt: skip


class ChargeOut(Strict):
    number: int
    line: int
    quote: str
    issue: str
    severity: Severity


class ChargesEvent(Strict):
    opening: str
    language: str | None = None  # what the court judged it as, if not what the visitor chose
    charges: list[ChargeOut]


class DefenceEvent(Strict):
    opening: str
    answers: list[Answer]


class VerdictEvent(Strict):
    summary: str
    verdict: VerdictName
    rulings: list[Ruling]
    edits: list[Edit]
    patched_code: str | None
    diff: str | None


class SharedTrial(Strict):
    """A finished trial, as the page that ran it sends it back to be shared."""

    code: str
    language: Language
    charges: ChargesEvent
    defence: DefenceEvent | None
    verdict: VerdictEvent
