"""Offline-only definitions for RC2. Never upload raw records."""
import csv
import hashlib
import json
import math
import re
from collections import Counter
from datetime import date
from pathlib import Path
from statistics import median

RC = "4c13cab13c135de84974e9147a49b948fafa4eaf"
BASE = "27d2e852d37e946dd34ce739948cc1c09f54d5ea"
PARTICIPANT = "anonymous_id,candidate_sha,day0,age_band,consent,experience,first_visit,platform,os_version,browser_version,network,entry,pre_set,pre_correct,post_set,post_correct,form_state,first_success_seconds,last_without_help,oral_help,help_seconds,help_kind,hints,taps,mis_taps,backs,stops,wait_seconds,chapter,related,retry,main_line_ok,difficulty,difficulty_rating,fun,play_again,decision_mattered,rater_1,attack_1,wait_1,rater_2,attack_2,wait_2,fatal,followup_day,return_day,voluntary,missing_reason".split(",")
DEVICE = "device_id,candidate_sha,test_day,platform,model,os_version,browser_version,network,build_id,first_launch,move,drop,promote,decline_promotion,checkmate,resign,review,retry,suspend,resume,rotation,zoom_200,safe_area,touch_44,board_visible,no_horizontal_scroll,mute,motion_off,engine_loading,engine_failure,engine_retry,p0,p1,issue_code".split(",")
TIMING = "device_id,candidate_sha,test_day,temperature,run,entry,board_ms,reply_ms,analysis_ms,reply_source,analysis_source,missing_reason".split(",")
ANSWER = "anonymous_id,candidate_sha,stage,form,number,plan,usi,missing_reason,disputed".split(",")
PLATFORMS = ("ios-safari", "android-chrome", "pc")
MISSING = ("declined", "exit", "device", "time", "dispute", "tracking", "pending", "no_success", "other")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def pin_json(value, expected, label):
    canonical = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    require(hashlib.sha256(canonical).hexdigest() == expected, "Recheck the original " + label)


def records(path, fields):
    with Path(path).open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        require(reader.fieldnames == fields, "Use the unchanged header of " + Path(path).name)
        rows = []
        for line, row in enumerate(reader, 2):
            require(None not in row and None not in row.values(), f"Invalid column count in row {line}")
            cleaned = {key: value.strip() for key, value in row.items()}
            if not any(cleaned.values()):
                continue
            require(cleaned[fields[0]], f"Missing ID in row {line}")
            rows.append(cleaned)
        return rows


def date_value(value):
    result = date.fromisoformat(value)
    require(value == result.isoformat(), "Use YYYY-MM-DD")
    return result


def code(value, allowed, label, optional=False):
    require((optional and value == "") or value in allowed, "Check " + label)
    return value or None


def number(row, name, low=0, high=None, integer=True):
    value = row[name]
    if not value:
        return None
    require(bool(re.fullmatch(r"\d+" if integer else r"\d+(?:\.\d+)?", value)), "Invalid " + name)
    parsed = int(value) if integer else float(value)
    require(math.isfinite(parsed) and low <= parsed and (high is None or parsed <= high), "Out of range " + name)
    return parsed


def anonymous(value, baseline=False):
    require(bool(re.fullmatch(("B" if baseline else "P")+r"\d{2,3}", value)), "Use anonymous P01 or B01 identifiers")
    n = int(value[1:])
    require(n > 0 and value[1:] == f"{n:02d}", "Use sequential numbers with two digits minimum")
    return n


def order_for(n):
    return "AB" if n % 2 else "BA"


def measure(values):
    values = list(values)
    valid = [value for value in values if value is not None]
    return {"n": len(valid), "missing": len(values)-len(valid), "median": median(valid) if valid else None}


def fraction(yes, total):
    return round(yes/total, 4) if total else None


def rate(values):
    values = list(values)
    yes = sum(value == 1 for value in values)
    observed = sum(value is not None for value in values)
    return {"yes": yes, "observed": observed, "registered": len(values), "missing": len(values)-observed,
            "share_observed": fraction(yes, observed), "share_registered": fraction(yes, len(values))}


def counts(rows, key):
    return dict(Counter(row[key] or "missing" for row in rows))


def emit(data, filename=None):
    payload = json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False)
    if filename:
        Path(filename).write_text(payload+"\n", encoding="utf-8")
    else:
        print(payload)
