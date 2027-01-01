"""Offline answer checker. Run in the facilitator kit, never on a public web server."""
import hashlib
import re
import json
from pathlib import Path
from argparse import ArgumentParser
from collections import Counter
from bogin_protocol import ANSWER, RC, anonymous, records, code, number, order_for, date_value, emit, require, pin_json

REVIEW = ("candidate_sha,item_id,reviewer_id,review_date,qualification,legality,goal_and_plan,allowed_alternatives,"
          "reply_and_reason,hint_leak,overlap,difficulty_pair,assertion_accuracy,decision,severity,finding_code,"
          "fix_sha,recheck_date,recheck_result").split(",")
CHECKS = REVIEW[5:13]
# Canonical digest of the private, provisional key. No answers in the repository.
EXPECTED_KEY = "31b3951b82759049c4b02eb80cb352689ec715e70f8e03d5a9ba95c1d7474021"
FILES = {"private/form-design.psv", "private/assignment.json", "private/answer-key.json",
         "private/key.csv", "present/A.html", "present/B.html"}


def load_kit(base):
    private = base / "private"

    def data(name):
        return json.loads((private / name).read_text(encoding="utf-8-sig"))

    lock = data("FORM_LOCK.json")
    require(lock["candidate"] == RC and set(lock["files"]) == FILES, "Wrong form manifest")
    for file in sorted(FILES):
        require(hashlib.sha256((base/file).read_bytes()).hexdigest() == lock["files"][file], "Changed " + file)
    routes = data("assignment.json")
    require(routes["candidate"] == RC and routes["manifest"] == lock["forms"], "Wrong assignment")
    pin_json(routes["order"], "60ddace7ba4a217af554da0969a448fb846e06fbe1f04a481af8d3532a5ac8b6", "A/B order")
    keys = data("answer-key.json")
    canonical = json.dumps(keys, ensure_ascii=False, separators=(",", ":")) + "\n"
    require(hashlib.sha256(canonical.encode("utf-8")).hexdigest() == EXPECTED_KEY == lock["forms"]["keySha256"],
            "Key changed. Re-audit the forms before scoring")
    items = {item["id"]: item for item in keys}
    for form in ("A", "B"):
        order = routes["order"][form]
        require(len(order) == len(set(order)) == 10 and all(i in items and i.startswith(form) for i in order),
                "Each form needs 10 unique items")
    expected = {item["id"] for file in ("bogin-bank-audit.json", "bogin-assessor-ledger.json") for item in data(file)}
    expected.update(item["id"] for item in data("coach-results.json")["rows"])
    require(len(expected) == 114, "Missing review entries")
    return items, routes["order"], expected


def audit_review(rows, expected, form_ids):
    require(len(rows) == len(expected) and {r["item_id"] for r in rows} == expected, "Review IDs do not match")
    decisions, reviewers = Counter(), set()
    for row in rows:
        require(row["candidate_sha"] == RC, "Wrong review version")
        if not row["decision"]:
            decisions["pending"] += 1
            continue
        code(row["decision"], ("approve", "revise", "reject", "hold"), "decision")
        require(re.fullmatch(r"R[0-9]{2}", row["reviewer_id"]), "Use a reviewer ID")
        reviewers.add(row["reviewer_id"])
        date_value(row["review_date"])
        code(row["qualification"], ("dan", "instructor"), "qualification")
        for field in CHECKS:
            code(row[field], ("ok", "issue", "na", "uncertain"), field)
        if row["decision"] == "approve":
            require(all(row[k] in ("ok", "na") for k in CHECKS), "Unresolved issue in approved review")
            require(row["legality"] == "ok" and row["assertion_accuracy"] == "ok", "Missing critical checks")
            if row["item_id"] in form_ids:
                require(all(row[k] == "ok" for k in CHECKS), "Incomplete A/B equivalence review")
        else:
            require(re.fullmatch(r"I[0-9]{3}", row["finding_code"]), "Missing finding ID")
            code(row["severity"], ("P0", "P1", "P2", "P3"), "severity")
        if row["recheck_result"]:
            require(re.fullmatch(r"[0-9a-f]{40}", row["fix_sha"]), "Record the revised SHA")
            date_value(row["recheck_date"])
            code(row["recheck_result"], ("pass", "fail", "pending"), "recheck_result")
        decisions[row["decision"]] += 1
    forms = [r for r in rows if r["item_id"] in form_ids]
    return {"planned": len(rows), "reviewers": len(reviewers), "decided": len(rows)-decisions["pending"],
            "decisions": dict(decisions), "form_approvals": sum(r["decision"] == "approve" for r in forms),
            "all_approved": decisions["approve"] == len(expected),
            "suitable_for_scoring": len(forms) == 20 and all(r["decision"] == "approve" for r in forms)}


def score(rows, items, order):
    grouped = {}
    for row in rows:
        n = anonymous(row["anonymous_id"])
        require(row["candidate_sha"] == RC, "Wrong response version")
        stage = code(row["stage"], ("pre", "post"), "stage")
        form = order_for(n)[int(stage == "post")]
        require(row["form"] == form, "Form order conflict")
        i = number(row, "number", 1, 10)
        require(i is not None, "Question number required")
        positions = grouped.setdefault(row["anonymous_id"], {"pre": {}, "post": {}})[stage]
        require(i not in positions, "Duplicate response")
        key = items[order[form][i-1]]
        disputed = code(row["disputed"], ("0", "1"), "disputed")
        if row["missing_reason"]:
            require(not row["plan"] and not row["usi"], "Missing answer contains a response")
            code(row["missing_reason"], ("pass", "timeout", "exit", "device", "declined"), "missing_reason")
            point = 0 if row["missing_reason"] in ("pass", "timeout") else None
        else:
            code(row["plan"], ("攻める", "受ける", "待つ"), "plan")
            require(re.fullmatch(r"(?:[PLNSGBR]\*[1-9][a-i]|[1-9][a-i][1-9][a-i]\+?|illegal)", row["usi"]),
                    "Use a USI move or the code illegal")
            point = int(key["plan"] == row["plan"] and row["usi"] in key["legal"] and row["usi"] in key["answers"])
        positions[i] = "hold" if disputed == "1" else point
    results = {}
    for identifier, phases in grouped.items():
        result = {}
        state = "valid"
        for phase, values in phases.items():
            if "hold" in values.values():
                state = "hold"
                result[phase+"_correct"] = None
            elif len(values) != 10 or None in values.values():
                if state != "hold":
                    state = "missing"
                result[phase+"_correct"] = None
            else:
                result[phase+"_correct"] = sum(values.values())
        results[identifier] = {**result, "form_state": state}
    return results


def run(base):
    items, order, ids = load_kit(base)
    review = audit_review(records(base/"private/REVIEW.csv", REVIEW), ids, set(items))
    rows = records(base/"private/RESPONSES.csv", ANSWER)
    require(not rows or review["suitable_for_scoring"], "Wait for independent A/B approval before scoring")
    return {"candidate": RC, "review": review, "responses": len(rows), "scores": score(rows, items, order)}


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("kit", type=Path)
    parser.add_argument("--out")
    args = parser.parse_args()
    emit(run(args.kit), args.out)
