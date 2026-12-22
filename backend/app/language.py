"""Guess what language some code is written in, to catch a wrong label before the court sits.

Cheap and deterministic: each language has a few telltale patterns, each worth some points. It only
overrides the visitor's choice when another language wins clearly. A short, ambiguous snippet keeps
the label it came with.
"""

import re

NAMES = {
    "python": "Python", "javascript": "JavaScript", "typescript": "TypeScript", "java": "Java",
    "go": "Go", "rust": "Rust", "c": "C", "cpp": "C++", "csharp": "C#", "php": "PHP",
    "ruby": "Ruby", "sql": "SQL", "other": "an unspecified language",
}  # fmt: skip

SIGNS: dict[str, list[tuple[str, int]]] = {
    "python": [
        (r"^\s*def \w+\(.*\)\s*(->.*)?:\s*$", 3), (r"^\s*class \w+(\(.*\))?:\s*$", 3), (r"\belif\b", 3),
        (r"^\s*(from [\w.]+ import |import [\w.]+\s*$)", 2), (r"__name__|\bself\.", 2),
        (r"^\s*print\(", 1), (r"\b(None|True|False)\b", 1), (r"^\s*@\w+", 1),
    ],
    "javascript": [
        (r"console\.(log|error|warn|info)\(", 3), (r"require\(['\"]", 3), (r"\b(const|let|var) \w+\s*=", 2),
        (r"=>", 2), (r"\bfunction\b\s*\w*\(", 2), (r"===|!==", 2), (r"\bdocument\.|\bwindow\.", 2),
        (r"^\s*(import .* from ['\"]|export (default )?)", 2), (r"\b(null|undefined)\b", 1),
    ],
    "typescript": [
        (r"^\s*(interface|type) \w+( =|\s*\{)", 3), (r":\s*(string|number|boolean|any|void)\b", 3),
        (r"\bas (string|number|const|unknown)\b", 2),
    ],
    "java": [
        (r"System\.out\.print", 3), (r"public static void main", 3), (r"^\s*public (final )?class \w+", 2),
        (r"^\s*import java\.", 3), (r"\bString\[\] args\b", 2),
    ],
    "go": [(r"^package \w+", 3), (r"^func (\(.*\) )?\w+\(", 3), (r"\bfmt\.", 3), (r":=", 2)],
    "rust": [(r"^\s*fn \w+", 3), (r"\blet mut\b", 3), (r"println!|vec!|format!", 3), (r"^\s*use \w+::", 2), (r"^\s*impl\b", 2)],
    "c": [(r"#include <std(io|lib)\.h>", 3), (r"\bint main\(", 2), (r"\bprintf\(", 2), (r"\bmalloc\(", 2)],
    "cpp": [(r"std::", 3), (r"#include <(iostream|vector|string)>", 3), (r"\bcout\b|\bcin\b", 3), (r"\bnamespace std\b", 3)],
    "csharp": [(r"^\s*using System", 3), (r"Console\.Write", 3), (r"^\s*namespace \w+", 2), (r"\bpublic (static )?(void|string|int|bool) \w+\(", 2)],
    "php": [(r"<\?php", 4), (r"\$\w+\s*=", 2), (r"^\s*echo ", 2), (r"->\w+\(", 1)],
    "ruby": [(r"^\s*puts ", 3), (r"^\s*end\s*$", 2), (r"\.each do\b|\bdo \|\w+\|", 3), (r"^\s*def \w+[^:]*$", 1), (r"@\w+\s*=", 1)],
    "sql": [(r"^\s*SELECT .+ FROM ", 3), (r"^\s*INSERT INTO ", 3), (r"^\s*CREATE TABLE ", 3), (r"^\s*UPDATE \w+ SET ", 3), (r"^\s*DELETE FROM ", 3)],
}  # fmt: skip

CLEAR_MARGIN = 3


def _scores(code: str) -> dict[str, int]:
    scores = {
        language: sum(
            w
            for pattern, w in signs
            if re.search(pattern, code, re.M | (re.I if language == "sql" else 0))
        )
        for language, signs in SIGNS.items()
    }
    if scores["typescript"] >= 3:  # TypeScript is JavaScript plus types
        scores["typescript"] += scores["javascript"]
    return scores


def detect_language(code: str, selected: str) -> str | None:
    """The language the code is really in, if it clearly isn't the one that was chosen."""
    scores = _scores(code)
    best, top = max(scores.items(), key=lambda item: item[1])
    if best == selected or top < CLEAR_MARGIN:
        return None
    chosen = 0 if selected == "other" else scores.get(selected, 0)
    return best if top >= chosen + CLEAR_MARGIN else None
