"""Manual device sessions only. Emulated and automated runs belong to separate evidence."""
import math
import re
from argparse import ArgumentParser
from bogin_protocol import RC, DEVICE, TIMING, PLATFORMS, MISSING, records, require, emit, code, number, date_value

BUILD = "f37798534f1fcd94cbb91fbfa27c8d82478ca2c61b917f37685403eaa6dde68c"
CHECKS = DEVICE[DEVICE.index("first_launch"):DEVICE.index("p0")]
METRICS = ("board_ms", "reply_ms", "analysis_ms")


def quantiles(values):
    values = list(values)
    measured = sorted(n for n in values if n is not None)
    return {"n": len(measured), "missing": len(values)-len(measured),
            **{key: measured[math.ceil(p*len(measured))-1] if measured else None
               for p, key in ((.5, "p50"), (.9, "p90"))}}


def summarize(devices, observations):
    sessions = {}
    for row in devices:
        identifier = row["device_id"]
        require(re.fullmatch(r"D[0-9]{2}", identifier) and identifier not in sessions, "Duplicate or invalid device ID")
        require(row["candidate_sha"] == RC and row["build_id"] == BUILD, "Wrong candidate or archive digest")
        date_value(row["test_day"])
        code(row["platform"], PLATFORMS, "platform")
        code(row["network"], ("wifi", "mobile", "wired"), "network")
        for key in ("model", "os_version", "browser_version"):
            require(re.fullmatch(r"[a-zA-Z0-9._ /()-]{1,48}", row[key]), key)
        for key in CHECKS:
            code(row[key], ("0", "1"), key, optional=True)
        p0, p1 = (number(row, key) for key in ("p0", "p1"))
        failed = [key for key in CHECKS if row[key] == "0"]
        missing = [key for key in CHECKS if not row[key]]
        if failed or p0 or p1:
            require(re.fullmatch(r"I[0-9]{3}", row["issue_code"]), "Enter a reproduction issue ID")
        sessions[identifier] = {
            "test_day": row["test_day"], "platform": row["platform"], "network": row["network"],
            "model": row["model"], "os": row["os_version"], "browser": row["browser_version"],
            "failed": failed, "missing": missing, "p0": p0, "p1": p1,
            "cold": {}, "warm": {},
        }
    for row in observations:
        require(row["candidate_sha"] == RC and row["device_id"] in sessions, "Unregistered device or wrong build")
        session = sessions[row["device_id"]]
        require(row["test_day"] == session["test_day"], "Wrong date")
        temp = code(row["temperature"], ("cold", "warm"), "temperature")
        run = number(row, "run", 1)
        require(run and run not in session[temp], "Duplicate or missing run")
        code(row["entry"], ("first",) if run % 2 else ("experienced",), "entry")
        code(row["missing_reason"], MISSING, "missing_reason", optional=True)
        sample = {k: number(row, k, low=1) for k in METRICS}
        for stage in ("reply", "analysis"):
            source = code(row[stage+"_source"], ("usi", "practice", "failed"), stage+"_source", optional=True)
            if source != "usi":
                require(sample[stage+"_ms"] is None, "Never include fallback time as a real engine measurement")
        if any(n is None for n in sample.values()):
            require(row["missing_reason"], "Flag incomplete runs")
        session[temp][run] = sample
    for s in sessions.values():
        paired = set(s["cold"]) == set(s["warm"])
        enough = paired
        for temp in ("cold", "warm"):
            attempts = s[temp]
            stats = {k: quantiles(row[k] for row in attempts.values()) for k in METRICS}
            enough = enough and len(attempts) >= 10 and set(attempts) == set(range(1, len(attempts)+1))
            enough = enough and all(m["n"] >= 10 and m["missing"] == 0 for m in stats.values())
            s[temp] = {"attempts": len(attempts), **stats}
        s["complete"] = bool(enough and not s["missing"] and s["p0"] is not None and s["p1"] is not None)
        s["cold_board_p90_lte_3s"] = s["cold"]["board_ms"]["p90"] <= 3000 if enough else None
        s["ready_for_review"] = s["complete"] and not s["failed"] and s["p0"] == s["p1"] == 0 and s["cold_board_p90_lte_3s"]
    matrix = {p: {"sessions": sum(s["platform"] == p for s in sessions.values()),
                  "ready": sum(s["platform"] == p and s["ready_for_review"] for s in sessions.values())}
              for p in PLATFORMS}
    return {"candidate": RC, "archive_sha256": BUILD, "manual_devices": len(sessions), "attempts": len(observations),
            "status": "unmeasured" if not sessions else
                      "for_independent_review" if all(v["ready"] for v in matrix.values()) and
                      all(s["ready_for_review"] for s in sessions.values()) else "incomplete_or_failed",
            "platforms": matrix, "devices": sessions}


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("devices")
    parser.add_argument("timings")
    parser.add_argument("--out")
    args = parser.parse_args()
    emit(summarize(records(args.devices, DEVICE), records(args.timings, TIMING)), args.out)
