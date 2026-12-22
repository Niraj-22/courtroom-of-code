import json
from pathlib import Path

import pytest

from app.language import detect_language

SAMPLES = json.loads((Path(__file__).parents[2] / "frontend/src/samples.json").read_text("utf-8"))


def test_console_log_in_a_python_box_is_javascript():
    assert detect_language('console.log("Hello")', "python") == "javascript"


@pytest.mark.parametrize(
    ("code", "expected"),
    [
        ("def add(a, b):\n    return a + b\n", "python"),
        ('package main\nimport "fmt"\nfunc main() { fmt.Println("hi") }', "go"),
        ('fn main() {\n    let mut x = 1;\n    println!("{}", x);\n}', "rust"),
        ('<?php\n$name = "a";\necho $name;', "php"),
        ("SELECT id, email FROM users WHERE name = 1", "sql"),
        (
            'public class A {\n  public static void main(String[] args) {\n    System.out.println("x");\n  }\n}',
            "java",
        ),
        ('interface User { name: string }\nconst u: User = { name: "a" }', "typescript"),
    ],
)
def test_clear_cases_are_recognised_whatever_was_chosen(code, expected):
    chosen = "javascript" if expected != "javascript" else "python"
    assert detect_language(code, chosen) == expected


def test_a_correct_label_is_left_alone():
    assert detect_language("const a = 1\nconsole.log(a)", "javascript") is None
    assert detect_language("def f():\n    return 1", "python") is None


def test_unknown_label_takes_the_detected_language():
    assert detect_language("def f():\n    return 1", "other") == "python"


@pytest.mark.parametrize("code", ["x = 1", "a + b", "", "hello world", "return 1"])
def test_short_or_ambiguous_snippets_keep_their_label(code):
    assert detect_language(code, "python") is None
    assert detect_language(code, "go") is None


def test_sql_inside_python_is_still_python():
    code = 'def find(n):\n    return db.execute("SELECT id FROM users WHERE name = " + n)\n'
    assert detect_language(code, "python") is None


@pytest.mark.parametrize("sample", SAMPLES, ids=lambda s: s["id"])
def test_the_shipped_samples_are_never_relabelled(sample):
    assert detect_language(sample["code"], sample["language"]) is None
