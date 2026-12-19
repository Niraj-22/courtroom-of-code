"""Checks that hold the model to the code in front of it. The prompt asks; this enforces."""

import re

from app.schemas import Answer, Charge, Edit, Ruling, VerdictName

MAX_CHARGES = 4
MAX_REPLACEMENT_LINES = 40
PATCH_REACH = 3  # an edit must sit within this many lines of a charge it answers


def _squash(text: str) -> str:
    return re.sub(r"[\W_]+", "", text.casefold())


def ground_charges(charges: list[Charge], lines: list[str]) -> tuple[list[Charge], list[str]]:
    """Keep charges that point at real, non-blank lines and quote them. Returns (kept, reasons dropped)."""
    kept: list[Charge] = []
    dropped: list[str] = []
    seen_lines: set[int] = set()
    for charge in charges:
        if not 1 <= charge.line <= len(lines):
            dropped.append("line_out_of_range")
        elif not lines[charge.line - 1].strip():
            dropped.append("blank_line")
        elif len(_squash(charge.quote)) < 2 or _squash(charge.quote) not in _squash(
            lines[charge.line - 1]
        ):
            dropped.append("quote_not_on_line")
        elif charge.line in seen_lines:
            dropped.append("duplicate")
        elif len(kept) >= MAX_CHARGES:
            dropped.append("too_many")
        else:
            seen_lines.add(charge.line)
            kept.append(charge)
    return kept, dropped


def ground_answers(answers: list[Answer], count: int) -> list[Answer]:
    """Exactly one answer per charge, in order. A charge nobody answered is left unanswered."""
    by_charge: dict[int, Answer] = {}
    for answer in answers:
        by_charge.setdefault(answer.charge, answer)
    return [
        by_charge.get(n)
        or Answer(charge=n, argument="The defence offered no argument.", concede=False)
        for n in range(1, count + 1)
    ]


def ground_rulings(rulings: list[Ruling], charges: list[Charge]) -> list[Ruling]:
    """Exactly one ruling per charge. Silence is not guilt."""
    by_charge: dict[int, Ruling] = {}
    for ruling in rulings:
        by_charge.setdefault(ruling.charge, ruling)
    return [
        by_charge.get(n)
        or Ruling(
            charge=n,
            guilty=False,
            severity=charge.severity,
            reason="The court made no ruling on this charge.",
        )
        for n, charge in enumerate(charges, 1)
    ]


def apply_patch(
    lines: list[str], edits: list[Edit], guilty_lines: list[int]
) -> tuple[list[str], list[Edit], list[str]]:
    """Apply the edits that are safe. Returns (new lines, edits used, reasons dropped)."""
    used: list[Edit] = []
    dropped: list[str] = []
    taken: list[tuple[int, int]] = []
    for edit in edits:
        replacement = edit.replacement.split("\n") if edit.replacement else []
        if not 1 <= edit.start_line <= edit.end_line <= len(lines):
            dropped.append("out_of_range")
        elif not any(
            edit.start_line - PATCH_REACH <= n <= edit.end_line + PATCH_REACH for n in guilty_lines
        ):
            dropped.append("unrelated")
        elif len(replacement) > MAX_REPLACEMENT_LINES:
            dropped.append("too_long")
        elif any(edit.start_line <= b and a <= edit.end_line for a, b in taken):
            dropped.append("overlap")
        else:
            taken.append((edit.start_line, edit.end_line))
            used.append(edit)
    new = list(lines)
    for edit in sorted(used, key=lambda e: e.start_line, reverse=True):
        replacement = edit.replacement.split("\n") if edit.replacement else []
        new[edit.start_line - 1 : edit.end_line] = replacement
    return new, used, dropped


def verdict_of(rulings: list[Ruling], edits_used: int) -> VerdictName:
    """The verdict follows from the rulings and the patch. The model does not get to announce it."""
    if not any(r.guilty for r in rulings):
        return "not_guilty"
    return "guilty_with_fixes" if edits_used else "guilty"
