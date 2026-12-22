"""The public side of a case: a page that works without scripts, and its link-preview image."""

import io
import re
from functools import cache
from pathlib import Path
from typing import Any

from jinja2 import Environment, FileSystemLoader
from PIL import Image, ImageDraw, ImageFont

from app.db import Case

HERE = Path(__file__).parent
ASSETS = HERE / "assets"
templates = Environment(loader=FileSystemLoader(HERE / "templates"), autoescape=True)

STAMPS = {"guilty": "GUILTY", "not_guilty": "NOT GUILTY", "guilty_with_fixes": "GUILTY WITH FIXES"}
NEEDED = [
    *(
        ASSETS / name
        for name in ("alfa-slab-one.ttf", "hanken-500.ttf", "hanken-700.ttf", "jetbrains-500.ttf")
    ),
    HERE / "templates" / "case.html",
    HERE.parent / "schema.sql",
]


def assets_present() -> bool:
    """Whether the deployed bundle kept the files the case page and image are made from."""
    return all(path.is_file() for path in NEEDED)


def headline_of(result: dict[str, Any]) -> str:
    """The one line a link preview leads with: the worst charge, or the judge's words."""
    charges = result["charges"]["charges"]
    if charges:
        order = {"high": 0, "medium": 1, "low": 2}
        return min(charges, key=lambda c: order[c["severity"]])["issue"]
    return result["verdict"]["summary"]


KEYWORDS = frozenset(
    [
        "def",
        "class",
        "return",
        "if",
        "elif",
        "else",
        "for",
        "while",
        "in",
        "not",
        "and",
        "or",
        "is",
        "import",
        "from",
        "as",
        "with",
        "try",
        "except",
        "finally",
        "raise",
        "lambda",
        "yield",
        "pass",
        "break",
        "continue",
        "async",
        "await",
        "None",
        "True",
        "False",
        "function",
        "const",
        "let",
        "var",
        "new",
        "this",
        "typeof",
        "null",
        "undefined",
        "true",
        "false",
        "switch",
        "case",
        "default",
        "throw",
        "catch",
        "export",
        "public",
        "private",
        "static",
        "void",
        "int",
        "string",
        "bool",
        "package",
        "func",
        "fn",
        "struct",
        "impl",
        "use",
        "mut",
        "match",
        "enum",
        "interface",
        "type",
        "extends",
        "implements",
        "select",
        "insert",
        "update",
        "delete",
        "where",
        "create",
        "table",
        "values",
        "set",
        "join",
        "into",
        "echo",
        "end",
        "do",
        "puts",
    ]
)
_TOKEN = re.compile(
    r"(?P<comment>#.*|//.*|--\s.*)|(?P<string>\"(?:[^\"\\\\]|\\\\.)*\"?|'(?:[^'\\\\]|\\\\.)*'?|`[^`]*`?)"
    r"|(?P<number>\b\d[\d_.]*\b)|(?P<word>[A-Za-z_$][\w$]*)"
)


def highlight(text: str) -> list[tuple[str, str]]:
    """Split a line into (kind, text) pieces for colouring. Good enough for one line at a time."""
    out: list[tuple[str, str]] = []
    pos = 0
    for m in _TOKEN.finditer(text):
        if m.start() > pos:
            out.append(("", text[pos : m.start()]))
        kind, piece = m.lastgroup or "", m.group()
        if kind == "word":
            kind = (
                "keyword"
                if piece in KEYWORDS or (piece.lower() in KEYWORDS and piece.isupper())
                else "function"
                if text[m.end() : m.end() + 1] == "("
                else ""
            )
        out.append((kind, piece))
        pos = m.end()
    if pos < len(text):
        out.append(("", text[pos:]))
    return out


def _diff_rows(diff: str | None) -> list[dict[str, str]]:
    """No diff means no rows. An empty string must not become one blank row, which reads as a fix."""
    if not diff or not diff.strip():
        return []
    rows = []
    for line in (diff or "").split("\n"):
        if line.startswith(("---", "+++")):
            continue
        kind = (
            "hunk"
            if line.startswith("@@")
            else "add"
            if line.startswith("+")
            else "del"
            if line.startswith("-")
            else "ctx"
        )
        rows.append({"kind": kind, "text": line})
    return rows


def view_of(case: Case) -> dict[str, Any]:
    result = case.result
    charges = result["charges"]["charges"]
    charged = {c["line"] for c in charges}
    defence = result.get("defence") or {}
    verdict = result["verdict"]
    return {
        "id": case.id,
        "verdict": verdict["verdict"],
        "stamp": STAMPS[verdict["verdict"]],
        "summary": verdict["summary"],
        "headline": case.headline,
        "description": f"{STAMPS[verdict['verdict']].capitalize()}. {len(charges)} "
        f"charge{'s' if len(charges) != 1 else ''} in {len(result['code'].splitlines())} lines of {case.language}. "
        "Put your own code on trial.",
        "language": case.language,
        "rows": [
            {"number": n, "text": text, "tokens": highlight(text), "charged": n in charged}
            for n, text in enumerate(result["code"].replace("\t", "    ").split("\n"), 1)
        ],
        "prosecution_opening": result["charges"]["opening"],
        "charges": charges,
        "defence_opening": defence.get("opening", ""),
        "answers": defence.get("answers", []),
        "rulings": verdict["rulings"],
        "diff": _diff_rows(verdict.get("diff")),
    }


def case_page(case: Case | None, base_url: str) -> str:
    return templates.get_template("case.html").render(
        view=view_of(case) if case else None, base_url=base_url.rstrip("/")
    )


@cache
def _font(name: str, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(ASSETS / f"{name}.ttf", size)


BASE, TEXT, DIM = "#16191e", "#eeeae0", "#b9b5a8"
COLOURS = {"guilty": "#f0665b", "not_guilty": "#4bc7d3", "guilty_with_fixes": "#ecc65e"}
SPLIT, LEFT, TEXT_WIDTH = 470, 534, 600


def drawable(text: str) -> str:
    """Only what the image fonts can draw. Anything else would appear as an empty box."""
    kept = "".join(c for c in text if c <= "\u00ff" or c in "–—‘’“”…€™")
    return " ".join(kept.split()) or "A case was heard."


def _wrap(text: str, font: ImageFont.FreeTypeFont, width: int) -> list[str]:
    lines: list[str] = []
    for word in text.split():
        longer = f"{lines[-1]} {word}" if lines else word
        if lines and font.getlength(longer) <= width:
            lines[-1] = longer
            continue
        while font.getlength(word) > width:  # one enormous word
            fits = next(n for n in range(len(word), 0, -1) if font.getlength(word[:n]) <= width)
            lines.append(word[:fits])
            word = word[fits:]
        lines.append(word)
    return lines


def _fit(
    text: str, name: str, sizes: range, width: int, height: float
) -> tuple[str, ImageFont.FreeTypeFont]:
    for size in sizes:
        font = _font(name, size)
        lines = _wrap(text, font, width)
        if len(lines) * size * 1.25 <= height:
            break
    return "\n".join(lines), font


def preview_image(case: Case) -> bytes:
    """The verdict stamped on its colour, the charge in words."""
    colour = COLOURS[case.verdict]
    image = Image.new("RGB", (1200, 630), BASE)
    draw = ImageDraw.Draw(image)
    draw.rectangle((0, 0, SPLIT, 630), colour)

    stamp, font = _fit(STAMPS[case.verdict], "alfa-slab-one", range(86, 30, -4), SPLIT - 90, 330)
    draw.multiline_text(
        (SPLIT / 2, 300), stamp, BASE, font, anchor="mm", align="center", spacing=font.size * 0.12
    )

    draw.text((LEFT, 56), "Courtroom of Code", DIM, _font("hanken-700", 32), anchor="ls")
    body, font = _fit(drawable(case.headline), "hanken-700", range(58, 25, -3), TEXT_WIDTH, 360)
    draw.multiline_text((LEFT, 315), body, TEXT, font, anchor="lm", spacing=font.size * 0.18)
    draw.text((LEFT, 580), drawable(case.language), colour, _font("jetbrains-500", 28), anchor="ls")

    out = io.BytesIO()
    image.quantize(64, dither=Image.Dither.NONE).save(out, "PNG", optimize=True)
    return out.getvalue()
