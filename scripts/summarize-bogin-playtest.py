"""Aggregate coded observations from one fixed build. No data are sent."""
from argparse import ArgumentParser
from collections import Counter
import re
from bogin_protocol import (
    BASE, RC, PARTICIPANT, MISSING, PLATFORMS, anonymous, order_for,
    records, code, date_value, emit, measure, number, rate, require, counts,
)

STAGES = ("none", "entry", "drill", "success", "game", "review", "variation", "related", "retry")
OPS = ("mis_taps", "backs", "stops")
RATINGS = ("attack_1", "wait_1", "attack_2", "wait_2")
DEPENDENT = ("pre_set", "post_set", "form_state", "pre_correct", "post_correct")
QUESTIONS = ("fun", "play_again", "decision_mattered", "difficulty_rating")
MATCH = ("experience", "platform", "entry", "age_band", "network", "os_version", "browser_version")


def parse(row):
    identifier = row["anonymous_id"]
    base = identifier.startswith("B")
    n = anonymous(identifier, base)
    require(row["candidate_sha"] == (BASE if base else RC), "Wrong or mixed candidate SHA")
    day = date_value(row["day0"])
    code(row["age_band"], ("adult", "minor"), "age_band")
    code(row["consent"], ("self",) if row["age_band"] == "adult" else ("guardian+self",), "consent")
    code(row["experience"], ("new", "beginner", "experienced"), "experience")
    require(row["first_visit"] == "1", "This protocol requires first-time participants")
    code(row["platform"], PLATFORMS, "platform")
    code(row["network"], ("wifi", "wired", "mobile"), "network")
    for k in ("os_version", "browser_version"):
        require(re.fullmatch(r"[a-zA-Z0-9._ -]{1,32}", row[k]), k)
    code(row["entry"], ("first", "experienced", "skip", "model"), "entry", optional=True)
    code(row["last_without_help"], STAGES, "last_without_help", optional=True)
    code(row["difficulty"], ("intro", "easy", "normal"), "difficulty", optional=True)
    code(row["help_kind"], ("navigation", "move", "reading", "other"), "help_kind", optional=True)
    code(row["missing_reason"], MISSING, "missing_reason", optional=True)
    item = dict(row)
    for field in ("oral_help", "chapter", "related", "retry", "main_line_ok", "voluntary"):
        item[field] = number(row, field, high=1)
    for field in ("hints", "taps", *OPS, "fatal"):
        item[field] = number(row, field)
    for field in ("first_success_seconds", "help_seconds", "wait_seconds"):
        item[field] = number(row, field, integer=False)
    for field in QUESTIONS:
        item[field] = number(row, field, 1, 5)
    if item["oral_help"] == 1:
        require(row["help_kind"] and row["help_seconds"], "Record the first oral intervention")
    else:
        require(not row["help_kind"] and not row["help_seconds"], "Intervention fields disagree")
    if item["mis_taps"] is not None and item["taps"] is not None:
        require(item["taps"] >= item["mis_taps"], "Too many mis-taps")
    item["beginner"] = int(item["experience"] in ("new", "beginner"))
    stage = row["last_without_help"]
    reached = STAGES.index(stage) if stage else None
    if reached is not None and reached >= STAGES.index("success"):
        require(row["first_success_seconds"] or row["missing_reason"], "Missing success time")
    item["unassisted"] = (None if reached is None else int(reached >= STAGES.index("variation")))
    if item["unassisted"]:
        require(item["oral_help"] is not None, "Record help even if none was needed")
    item["operations"] = (100 * sum(item[k] for k in OPS) / item["taps"]
                          if item["taps"] and all(item[k] is not None for k in OPS) else None)
    if base:
        require(not any(row[k] for k in (*DEPENDENT, *RATINGS, "followup_day", "return_day", "voluntary")),
                "Baseline records are for operation measurement only")
        return item
    pre, post = order_for(n)
    require((row["pre_set"], row["post_set"]) == (pre, post), "Use odd AB, even BA")
    code(row["form_state"], ("valid", "hold", "missing", "pending"), "form_state")
    a, b = (number(row, k, 0, 10) for k in ("pre_correct", "post_correct"))
    valid = row["form_state"] == "valid"
    if valid:
        require(a is not None and b is not None, "Both ten-item scores required")
    item["change_pp"] = 10 * (b-a) if valid else None
    item["pre"], item["post"] = (a, b) if valid else (None, None)
    for field in ("rater_1", "rater_2"):
        require(not row[field] or re.fullmatch(r"R[0-9]{2}", row[field]), field)
    if row["rater_1"] and row["rater_2"]:
        require(row["rater_1"] != row["rater_2"], "Two different raters required")
    grades = [number(row, k, 0, 2) for k in RATINGS]
    for i, grade in enumerate(grades):
        if grade is not None:
            require(row["rater_"+str(1+i//2)], "A rating requires a rater ID")
    graded = None not in grades
    item["explained"] = int(min(grades) == 2) if graded else None
    item["disagreement"] = int(grades[:2] != grades[2:]) if graded else None
    if row["return_day"]:
        difference = (date_value(row["return_day"])-day).days
        require(difference > 0 and item["voluntary"] is not None, "Return must be on another day")
        item["revisit"] = int(difference <= 7 and item["voluntary"] == 1)
    else:
        require(item["voluntary"] != 1, "Voluntary return needs a date")
        item["revisit"] = item["voluntary"]
    if row["followup_day"]:
        end = date_value(row["followup_day"])
        require((end-day).days >= 8, "Check only after seven full subsequent calendar days")
        require(not row["return_day"] or date_value(row["return_day"]) <= end, "Return after follow-up")
    else:
        require(item["revisit"] is None, "Record follow-up date to close a return observation")
    if any(item[k] is None for k in ("first_success_seconds", "unassisted", "fun", "change_pp", "explained",
                                     "fatal", "revisit", "operations", "hints", "wait_seconds")):
        require(row["missing_reason"], "Flag missing data or pending observations")
    return item


def operational_comparison(items):
    pairs = []
    for n in range(1, 5):
        candidate = items.get(f"P{n:02d}")
        reference = items.get(f"B{n:02d}")
        if not (candidate and reference):
            continue
        if any(candidate[k] != reference[k] for k in MATCH):
            continue
        if any(r["operations"] is None or not r["unassisted"] for r in (candidate, reference)):
            continue
        pairs.append((reference["operations"], candidate["operations"]))
    change = measure(round(new-old, 5) for old, new in pairs)
    return {"baseline": BASE, "matched": len(pairs), "planned": 4,
            "base_events_per_100": measure(round(b, 3) for b, c in pairs),
            "candidate_events_per_100": measure(round(c, 3) for b, c in pairs),
            "paired_change": change, "improved": change["median"] < 0 if len(pairs) == 4 else None}


def describe(rows):
    results = {"registered": len(rows)}
    for field in ("first_success_seconds", "pre", "post", "change_pp", *QUESTIONS, "hints", "taps",
                  *OPS, "wait_seconds", "operations"):
        results[field] = measure(row[field] for row in rows)
    for field in ("unassisted", "chapter", "related", "retry", "main_line_ok", "oral_help",
                  "explained", "disagreement", "revisit"):
        results[field] = rate(row[field] for row in rows)
    return results


def summarize(source):
    items = {}
    for row in source:
        identifier = row["anonymous_id"]
        require(identifier not in items, "Duplicate registration")
        items[identifier] = parse(row)
    rows = [item for key, item in items.items() if key.startswith("P")]
    beginners = [r for r in rows if r["beginner"]]
    result = describe(rows)
    n = len(rows)
    eligible = (n >= 12 and len(beginners) >= 8 and any(r["experience"] == "new" for r in rows)
                and any(r["age_band"] == "adult" for r in rows))
    followup_pending = sum(not r["followup_day"] and r["missing_reason"] != "tracking" for r in rows)
    fatal = [r["fatal"] for r in rows if r["fatal"] is not None]
    operations = operational_comparison(items)
    def at_least(field, threshold):
        return result[field]["yes"] / n >= threshold if n else None

    def threshold(field, value, higher=True):
        middle = result[field]["median"]
        if middle is None:
            return None
        return middle >= value if higher else middle <= value

    checks = {
        "cohort": eligible if n else None,
        "success_180s": threshold("first_success_seconds", 180, False),
        "unassisted_80pct": at_least("unassisted", .8),
        "fun_4": threshold("fun", 4),
        "voluntary_return_50pct": at_least("revisit", .5) if not followup_pending else None,
        "transfer_15pp": threshold("change_pp", 15),
        "explanation_80pct": at_least("explained", .8),
        "zero_fatal": sum(fatal) == 0 if n and len(fatal) == n else (False if sum(fatal) else None),
        "improved_operations": operations["improved"],
    }
    # An incomplete record may be described. It must never result in a release verdict.
    incomplete = any(r["form_state"] != "valid" or not r["followup_day"] or
                     (r["unassisted"] and r["main_line_ok"] is None) or
                     any(r[k] is None for k in ("fun", "first_success_seconds", "explained", "unassisted",
                                                "operations", "fatal")) for r in rows)
    return {
        "candidate": RC,
        "status": "unmeasured" if not n else "incomplete" if incomplete or not eligible or None in checks.values()
                  else "for_independent_review",
        "criteria_descriptive_only": checks,
        "cohort": {"registered": n, "beginners": len(beginners), "baseline_records": len(items)-n,
                   **{key: counts(rows, key) for key in ("age_band", "experience", "platform", "network",
                        "entry", "pre_set", "form_state", "difficulty", "last_without_help", "help_kind", "missing_reason")}},
        "outcomes": result,
        "pending_followup": followup_pending,
        "enrolment_gaps": sorted({f"P{i:02d}" for i in range(1,n+1)}-items.keys()),
        "fatal": {"observed": len(fatal), "events": sum(fatal) if fatal else None},
        "operations": operations,
        "subgroups": {group: describe(subset) for group, subset in (
            ("beginner", beginners), ("chapter_finished", [r for r in rows if r["chapter"]]),
            ("AB", [r for r in rows if r["pre_set"] == "A"]), ("BA", [r for r in rows if r["pre_set"] == "B"])
        ) if subset},
        "change_histogram_pp": dict(sorted(Counter(r["change_pp"] for r in rows if r["change_pp"] is not None).items())),
        "missing_transfer_as_minus_100pp_sensitivity": measure(
            r["change_pp"] if r["change_pp"] is not None else -100 for r in rows),
    }


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("csv")
    parser.add_argument("--out")
    args = parser.parse_args()
    emit(summarize(records(args.csv, PARTICIPANT)), args.out)
