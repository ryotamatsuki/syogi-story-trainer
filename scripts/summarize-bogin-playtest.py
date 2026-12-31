"""Aggregate a single candidate's anonymous pilot records without filling missing observations."""

import argparse
import csv
import json
from statistics import median

parser = argparse.ArgumentParser()
parser.add_argument("csv")
args = parser.parse_args()
with open(args.csv, encoding="utf-8-sig", newline="") as source:
    rows = [row for row in csv.DictReader(source) if row["anonymous_id"].strip()]
if not rows:
    print(json.dumps({"participants": 0, "status": "no-observations"}))
    raise SystemExit
assert len({row["anonymous_id"] for row in rows}) == len(rows), "Duplicate anonymous ID"
versions = {row["candidate_sha"].strip() for row in rows}
assert len(versions) == 1 and "" not in versions, "Use one frozen candidate"


def values(key):
    return [float(row[key]) for row in rows if row[key].strip()]


def measure(key):
    samples = values(key)
    return {"n": len(samples), "median": median(samples) if samples else None}


def yes(key):
    filled = [row[key].strip() for row in rows if row[key].strip()]
    assert all(value in {"0", "1"} for value in filled), key
    return {"yes": filled.count("1"), "observed": len(filled), "enrolled": len(rows)}


changes = []
for row in rows:
    keys = ("pre_correct", "pre_total", "post_correct", "post_total")
    if all(row[key].strip() for key in keys):
        pre, pre_total, post, post_total = (int(row[key]) for key in keys)
        assert 0 <= pre <= pre_total and 0 <= post <= post_total and pre_total and post_total
        changes.append(100 * (post / post_total - pre / pre_total))

print(json.dumps({
    "candidate": versions.pop(), "participants": len(rows), "beginner": yes("beginner"),
    "first_success_seconds": measure("first_success_seconds"),
    "unassisted_route": yes("completed_without_verbal_help"),
    "chapter_completed": yes("chapter_completed"),
    "hints": measure("hint_count"), "misoperations": measure("misoperations"),
    "play_again": measure("play_again_1_to_5"), "decision_mattered": measure("decision_mattered_1_to_5"),
    "retry": measure("retry_1_to_5"), "next_chapter": measure("next_chapter_1_to_5"),
    "explained_reason": yes("explained_reason"), "revisit": yes("returned_other_day_within_7_days"),
    "transfer_pp": {"n": len(changes), "median": median(changes) if changes else None}
}, ensure_ascii=False, indent=2))
