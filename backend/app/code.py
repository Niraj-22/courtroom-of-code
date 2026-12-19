"""Turning pasted code into numbered evidence."""

MAX_LINES = 150
MAX_CHARS = 8000

MESSAGES = {
    "empty": "Paste some code first.",
    "binary": "That doesn't look like source code. Paste text, not a file.",
    "too_long": f"That's over {MAX_LINES} lines. Paste the part you want judged.",
    "too_big": "That's too much text for one trial. Paste the part you want judged.",
}


class CodeError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code
        self.message = MESSAGES[code]


def prepare(code: str) -> list[str]:
    """Lines as the visitor sees them. Tabs become spaces so quotes and patches line up."""
    text = code.replace("\r\n", "\n").replace("\r", "\n").replace("\t", "    ")
    if "\x00" in text:
        raise CodeError("binary")
    if not text.strip():
        raise CodeError("empty")
    if len(text) > MAX_CHARS:
        raise CodeError("too_big")
    lines = text.rstrip("\n").split("\n")
    if len(lines) > MAX_LINES:
        raise CodeError("too_long")
    return lines


def _row(number: int, line: str) -> str:
    # The code sits inside <code> tags in the prompt. It can't be allowed to close them.
    return f"{number:>3}| {line.replace('</code>', '< /code>')}"


def numbered(lines: list[str]) -> str:
    return "\n".join(_row(i, line) for i, line in enumerate(lines, 1))


def context(lines: list[str], wanted: list[int], radius: int = 6) -> str:
    """Only the lines around the ones in question, with their real numbers and gaps marked."""
    spans: list[list[int]] = []
    for n in sorted(set(wanted)):
        start, end = max(1, n - radius), min(len(lines), n + radius)
        if spans and start <= spans[-1][1] + 1:
            spans[-1][1] = max(spans[-1][1], end)
        else:
            spans.append([start, end])
    parts = ["\n".join(_row(i, lines[i - 1]) for i in range(a, b + 1)) for a, b in spans]
    return "\n...\n".join(parts)
