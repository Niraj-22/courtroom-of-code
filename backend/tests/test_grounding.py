from app.grounding import apply_patch, ground_answers, ground_charges, ground_rulings, verdict_of
from app.schemas import Answer, Charge, Edit, Ruling

LINES = ["import os", "", 'q = "SELECT * FROM t WHERE n = \'" + name + "\'"', "run(q)", "x = 1"]


def charge(line=3, quote="SELECT * FROM t", issue="SQL injection", severity="high"):
    return Charge(line=line, quote=quote, issue=issue, severity=severity)


def test_keeps_a_charge_that_points_at_real_code():
    kept, dropped = ground_charges([charge()], LINES)
    assert len(kept) == 1 and not dropped


def test_quote_may_differ_in_spacing_and_quotes():
    kept, _ = ground_charges([charge(quote='"select * from t where n"')], LINES)
    assert len(kept) == 1


def test_drops_invented_lines_blank_lines_and_wrong_quotes():
    kept, dropped = ground_charges(
        [
            charge(line=99),
            charge(line=2, quote="anything"),
            charge(line=3, quote="DROP TABLE"),
            charge(line=0),
        ],
        LINES,
    )
    assert kept == []
    assert sorted(dropped) == [
        "blank_line",
        "line_out_of_range",
        "line_out_of_range",
        "quote_not_on_line",
    ]


def test_drops_duplicates_and_keeps_at_most_four():
    many = [
        charge(line=ln, quote=q, issue=f"issue {ln}")
        for ln, q in ((1, "import os"), (3, "SELECT"), (4, "run"), (5, "x = 1"))
    ]
    dup = charge(line=3, quote="SELECT", issue="SQL injection")
    kept, dropped = ground_charges([*many, dup, dup], LINES)
    assert len(kept) == 4
    assert "duplicate" in dropped or "too_many" in dropped


def test_every_charge_gets_an_answer():
    answers = ground_answers(
        [
            Answer(charge=2, argument="Fine.", concede=False),
            Answer(charge=9, argument="?", concede=True),
        ],
        2,
    )
    assert [a.charge for a in answers] == [1, 2]
    assert answers[0].argument and answers[0].concede is False


def test_every_charge_gets_a_ruling_and_silence_means_not_guilty():
    rulings = ground_rulings(
        [Ruling(charge=1, guilty=True, severity="high", reason="Yes.")],
        [charge(), charge(line=4, quote="run")],
    )
    assert [(r.charge, r.guilty) for r in rulings] == [(1, True), (2, False)]


def test_patch_replaces_lines_near_a_guilty_charge():
    new, used, dropped = apply_patch(
        LINES,
        [Edit(start_line=3, end_line=3, replacement='q = "SELECT * FROM t WHERE n = ?"')],
        [3],
    )
    assert new[2].endswith('?"') and len(new) == len(LINES) and len(used) == 1 and not dropped


def test_patch_may_change_the_number_of_lines():
    new, _, _ = apply_patch(
        LINES, [Edit(start_line=3, end_line=4, replacement="a = 1\nb = 2\nc = 3")], [3]
    )
    assert new[2:5] == ["a = 1", "b = 2", "c = 3"] and len(new) == len(LINES) + 1


def test_patch_cannot_touch_unrelated_code_or_leave_the_file():
    _, used, dropped = apply_patch(
        LINES,
        [
            Edit(start_line=1, end_line=1, replacement="x"),
            Edit(start_line=4, end_line=99, replacement="x"),
            Edit(start_line=5, end_line=3, replacement="x"),
        ],
        [5],
    )
    assert used == [] and len(dropped) == 3


def test_overlapping_edits_keep_the_first_only():
    new, used, dropped = apply_patch(
        LINES,
        [
            Edit(start_line=3, end_line=4, replacement="a"),
            Edit(start_line=4, end_line=4, replacement="b"),
        ],
        [3],
    )
    assert len(used) == 1 and dropped == ["overlap"] and "b" not in new


def test_oversized_replacement_is_dropped():
    _, used, dropped = apply_patch(
        LINES, [Edit(start_line=3, end_line=3, replacement="\n".join(["x"] * 60))], [3]
    )
    assert used == [] and dropped == ["too_long"]


def test_verdict_is_decided_by_code():
    guilty = [Ruling(charge=1, guilty=True, severity="high", reason="x")]
    clear = [Ruling(charge=1, guilty=False, severity="low", reason="x")]
    assert verdict_of(clear, 0) == "not_guilty"
    assert verdict_of(guilty, 0) == "guilty"
    assert verdict_of(guilty, 1) == "guilty_with_fixes"
