"""Reconcile private evidence offline. Only the independent assessor supplies points and gates."""
from argparse import ArgumentParser
from collections import Counter
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
import json
import re
from bogin_protocol import (
    RC, DEVICE, TIMING, PARTICIPANT, date_value, code, emit, number, records, require, pin_json,
)

LIMITS = dict(zip("ABCDEFGH", [15, 20, 15, 15, 10, 10, 10, 5]))
TARGETS = dict(zip("ABCDEFGH", [13, 16, 12, 12, 8, 8, 7, 4]))
GATES = tuple("HG"+str(i) for i in range(1, 8))
DECISION = "candidate_sha,criterion,reviewer_id,independent,decision_date,value,evidence_ref,reason_code".split(",")
ISSUE = ("issue_id,candidate_sha,record_date,area,item_id,severity,repro_code,evidence_ref,triage,fix_sha,"
         "recheck_date,recheck_result").split(",")
BLIND = "candidate_sha,card,reviewer_id,plan_or_class,usi,alternatives,confidence,difficulty,reason".split(",")
REASONS = "anonymous_id,candidate_sha,prompt,board_fact,response_or_risk,observation_code".split(",")
PAIRS = "left,right,reason,left_goal,right_goal,decision,finding_code".split(",")
CLASSES = ("loss", "exchange", "check", "mate", "defense", "defer")


def load(name):
    spec = spec_from_file_location(name, Path(__file__).with_name(name+".py"))
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


study = load("summarize-bogin-playtest")
devices = load("summarize-bogin-devices")
forms = load("score-bogin-forms")


def decisions(rows):
    points = dict.fromkeys(LIMITS)
    gates = dict.fromkeys(GATES)
    seen, judges = set(), set()
    for row in rows:
        key = row["criterion"]
        require(row["candidate_sha"] == RC, "Wrong decision SHA")
        require(key not in seen and (key in points or key in gates), "Wrong or duplicate criterion")
        seen.add(key)
        if not row["value"]:
            continue
        require(row["independent"] == "1" and re.fullmatch(r"R\d{2}", row["reviewer_id"]),
                "Independent assessor required")
        judges.add(row["reviewer_id"])
        date_value(row["decision_date"])
        require(row["evidence_ref"], "Reference the assessor evidence")
        if key in points:
            points[key] = number(row, "value", 0, LIMITS[key])
            if points[key] not in (0, LIMITS[key]//2, TARGETS[key]):
                require(row["reason_code"], "Document the rationale for full or intermediate points")
        else:
            gates[key] = code(row["value"], ("pass", "fail", "pending"), key)
    total = None if None in points.values() else sum(points.values())
    return {"assessors": len(judges), "points": points, "total": total, "gates": gates,
            "numerical_thresholds": None if total is None else
            total >= 80 and all(points[k] >= TARGETS[k] for k in "ABCDFG"),
            "all_gates": all(v == "pass" for v in gates.values())}


def check_issues(rows):
    seen, critical = set(), 0
    for row in rows:
        key = row["issue_id"]
        require(key not in seen and re.fullmatch(r"I\d{3}", key), "Duplicate or invalid issue")
        seen.add(key)
        require(row["candidate_sha"] == RC and row["area"] and row["repro_code"] and row["evidence_ref"],
                "Supply issue context and version")
        date_value(row["record_date"])
        level = code(row["severity"], ("P0", "P1", "P2", "P3"), "severity")
        if row["recheck_result"]:
            require(re.fullmatch(r"[0-9a-f]{40}", row["fix_sha"]), "Fix must be identifiable")
            date_value(row["recheck_date"])
            code(row["recheck_result"], ("pending", "pass", "fail"), "recheck_result")
        # Fixes on a different release cannot clear the original release.
        if level in ("P0", "P1") and not (row["fix_sha"] == RC and row["recheck_result"] == "pass"):
            critical += 1
    return seen, critical


def reconcile(rows, scores, reasons):
    participants = {r["anonymous_id"]: r for r in rows if r["anonymous_id"].startswith("P")}
    require(set(scores) <= participants.keys(), "Answers without registration")
    evidence = set()
    for row in reasons:
        identifier, prompt = row["anonymous_id"], row["prompt"]
        require(identifier in participants and row["candidate_sha"] == RC, "Wrong explanation source")
        code(prompt, ("attack", "wait"), "reason prompt")
        require((identifier, prompt) not in evidence, "Duplicate explanation")
        require(row["board_fact"] or row["response_or_risk"] or row["observation_code"],
                "Record a reason or the absence of an answer")
        evidence.add((identifier, prompt))
    for identifier, row in participants.items():
        observed = scores.get(identifier)
        if observed:
            require(row["form_state"] == observed["form_state"], "Unresolved form status")
            for field in ("pre_correct", "post_correct"):
                require(number(row, field, 0, 10) == observed[field], "Recorded total differs from the answer sheet")
        else:
            require(row["form_state"] in ("pending", "missing") and not row["pre_correct"]
                    and not row["post_correct"], "Totals need supporting answers")
        for prompt in ("attack", "wait"):
            if row[prompt+"_1"] or row[prompt+"_2"]:
                require((identifier, prompt) in evidence, "Ratings need an observation")
    return len(evidence)


def blind(private, review):
    mapping = json.loads((private/"blind-map.json").read_text(encoding="utf-8-sig"))
    pin_json(mapping, "3547ad92d259a31dbda1eed3c8d73c985d534385622c9f32cafc0461c7ce83e6", "blind card mapping")
    model = {r["id"]: r["kind"] for r in json.loads((private/"coach-results.json").read_text(encoding="utf-8-sig"))["rows"]}
    rows = records(private/"BLIND.csv", BLIND)
    require(len(rows) == len(set(mapping.values())) == 94 and {r["card"] for r in rows} == set(mapping),
            "Check blind card list")
    labels, judged = {}, 0
    for row in rows:
        require(row["candidate_sha"] == RC, "Wrong blind review version")
        if not row["plan_or_class"]:
            continue
        require(re.fullmatch(r"R\d{2}", row["reviewer_id"]), "Missing blind assessor")
        item = mapping[row["card"]]
        labels[item] = code(row["plan_or_class"], CLASSES if item in model else
                            ("攻める", "受ける", "待つ", "未確定"), "blind label")
        if item not in model:
            confidence = number(row, "confidence", 1, 3)
            difficulty = number(row, "difficulty", 1, 5)
            judged += bool(confidence and difficulty and row["reason"])
        else:
            judged += bool(row["reason"])
    evaluated = [k for k in model if k in labels and model[k] != "defer"]
    matches = sum(labels[k] == model[k] for k in evaluated)
    complete = len(model.keys() & labels.keys()) == len(model) == 36
    verified = [row["assertion_accuracy"] for row in review if row["item_id"] in model and row["decision"]]
    return {"answered": len(labels), "with_rationale": judged, "total": len(mapping),
            "coach_labels": len(model.keys() & labels.keys()),
            "coach_evaluated": len(evaluated), "coach_matches": matches,
            "coach_precision": matches / len(evaluated) if complete and evaluated else None,
            "model_deferred": sum(k == "defer" for k in model.values()),
            "assertions_reviewed": len(verified), "assertion_issues": verified.count("issue") if verified else None}


def run(base):
    folder, private = base/"records", base/"private"
    results = forms.run(base)
    review = records(private/"REVIEW.csv", forms.REVIEW)
    ratings = blind(private, review)
    pairs = records(private/"PAIRS.csv", PAIRS)
    pin_json(sorted([row[k] for k in PAIRS[:5]] for row in pairs),
             "f2109f9df438b93cc7e31ea0433d379cb51141f1357b1eb3201323abf256a4ae", "36 comparison pairs")
    for row in pairs:
        code(row["decision"], ("distinct", "overlap", "hold"), "decision pair", optional=True)
        if row["decision"] in ("overlap", "hold"):
            require(row["finding_code"], "Give a finding ID for a disputed pair")
    comparisons = Counter(r["decision"] or "pending" for r in pairs)
    participants = records(folder/"PLAYTEST_RECORD.csv", PARTICIPANT)
    play = study.summarize(participants)
    observed = reconcile(participants, results["scores"], records(folder/"PLAYTEST_REASONS.csv", REASONS))
    sessions = records(folder/"DEVICE_RECORD.csv", DEVICE)
    matrix = devices.summarize(sessions, records(folder/"DEVICE_TIMINGS.csv", TIMING))
    verdict = decisions(records(folder/"INDEPENDENT_DECISION.csv", DECISION))
    issues, critical = check_issues(records(folder/"ISSUE_RECORD.csv", ISSUE))
    require(all(not r["issue_code"] or r["issue_code"] in issues for r in sessions), "Unlinked hardware issue")
    require(all(not r["finding_code"] or r["finding_code"] in issues for r in review+pairs), "Unlinked finding")
    checks = {
        "scores_and_mandatory_minima": verdict["numerical_thresholds"],
        "seven_gates": verdict["all_gates"],
        "all_reviews_approved": results["review"]["all_approved"],
        "blind_review_complete": ratings["with_rationale"] == ratings["total"],
        "independent_coach_check": ratings["coach_precision"] is not None and ratings["coach_precision"] >= .8
                                  and ratings["assertions_reviewed"] == 36 and ratings["assertion_issues"] == 0,
        "judgment_overlap_review": comparisons["distinct"] == len(pairs) == 36,
        "three_platforms": matrix["status"] == "for_independent_review",
        "cohort_and_followup": play["status"] == "for_independent_review" and not play["enrolment_gaps"]
                               and all(play["criteria_descriptive_only"].values()),
        "observed_clear_and_retained_record": play["outcomes"]["chapter"]["yes"] > 0
                                             and play["outcomes"]["main_line_ok"]["share_observed"] == 1,
        "no_open_critical_reports": critical == 0,
    }
    return {
        "candidate": RC, "archive": devices.BUILD, "result": "recorded_pass" if all(checks.values()) else "withheld",
        "decision": verdict, "unmet_or_unknown": [k for k, v in checks.items() if not v],
        "review": results["review"], "blind": ratings, "pairs": dict(comparisons),
        "participants": play["cohort"]["registered"], "responses": results["responses"],
        "reason_records": observed, "playtest_status": play["status"], "manual_devices": matrix["manual_devices"],
        "device_status": matrix["status"], "issues_recorded": len(issues), "unresolved_critical": critical,
    }


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("kit", type=Path)
    parser.add_argument("--out")
    args = parser.parse_args()
    emit(run(args.kit), args.out)
