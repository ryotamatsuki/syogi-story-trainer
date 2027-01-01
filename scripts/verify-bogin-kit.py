"""Check an extracted RC2.1 facilitator kit offline, before or after recording observations."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

from bogin_protocol import RC, BASE, require

EDITABLE = {
    "private/BLIND.csv", "private/PAIRS.csv", "private/REVIEW.csv", "private/RESPONSES.csv",
    "records/DEVICE_RECORD.csv", "records/DEVICE_TIMINGS.csv", "records/PLAYTEST_RECORD.csv",
    "records/PLAYTEST_REASONS.csv", "records/ISSUE_RECORD.csv", "records/INDEPENDENT_DECISION.csv",
}


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def check(base, working=False):
    base = base.resolve()
    entries = read_json(base / "CHECKSUMS.json")
    required = EDITABLE | {
        "START.md", "private/FORM_LOCK.json", "private/key.csv", "private/answer-key.json",
        "private/key.html", "private/coach.html", "private/unaided.html", "private/coach-blind.html",
        "private/original.html", "private/blind-map.json", "present/A.html", "present/B.html",
        "control/control.zip", "control/control.json", "scripts/check-bogin-acceptance.py",
        "docs/bogin/evidence/rc2/acceptance.json", "docs/bogin/evidence/rc2/control-manifest.json",
    }
    require(required <= entries.keys(), "Missing manifest entries")
    changed = []
    for name, expected in entries.items():
        path = (base / name).resolve()
        require(path.is_relative_to(base) and path.is_file(), "Missing file " + name)
        if working and name in EDITABLE:
            continue
        if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
            changed.append(name)
    require(not changed, "Changed files: " + ", ".join(changed))
    root = base / "docs/bogin/evidence/rc2"
    require(read_json(root / "acceptance.json")["candidate"] == read_json(base / "private/FORM_LOCK.json")["candidate"] == RC,
            "Wrong candidate")
    control = read_json(base / "control/control.json")
    require(control == read_json(root / "control-manifest.json") and control["commit"] == BASE,
            "Unexpected comparison build")
    path = base / "control/control.zip"
    require(control["sha256"] == hashlib.sha256(path.read_bytes()).hexdigest(), "Unexpected control archive")
    with ZipFile(path) as archive:
        require(archive.testzip() is None and len(archive.namelist()) == len(control["files"]) == 24,
                "Control archive is incomplete")
        for k, digest in control["files"].items():
            require(hashlib.sha256(archive.read(k)).hexdigest() == digest, "Wrong control file " + k)
    print("PASS", RC, "checked files", len(entries) - (len(EDITABLE) if working else 0),
          "editable sheets skipped", len(EDITABLE) if working else 0)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kit", type=Path)
    parser.add_argument("--working", action="store_true", help="Allow edits only on the ten record sheets")
    args = parser.parse_args()
    check(args.kit, args.working)
