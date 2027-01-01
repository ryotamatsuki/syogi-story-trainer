"""Check the report denominators and pins from the stored, non-personal evidence."""
import hashlib
import json
import math
import re
from pathlib import Path
from bogin_protocol import BASE, RC, require

ROOT = Path("docs/bogin/evidence/rc2")
SHA256 = "f37798534f1fcd94cbb91fbfa27c8d82478ca2c61b917f37685403eaa6dde68c"


def data(name):
    return json.loads((ROOT/(name+".json")).read_bytes())


def lines(name):
    return [json.loads(row) for row in (ROOT/(name+".jsonl")).read_bytes().splitlines() if row]


def percentiles(values):
    n = len(values)
    return [sorted(values)[math.ceil(q*n)-1] for q in (.5, .9)]


ci, local, baseline = data("ci-artifacts"), data("browser/build-manifest"), data("control-manifest")
require(local["candidate"] == ci["candidate"] == RC and baseline["commit"] == BASE, "Build pin mismatch")
require(ci["artifacts"]["web"]["sha256"] == SHA256, "Unexpected trial build")
require(len(ci["files"]) == 25 and len(baseline["files"]) == 24, "Archived web file counts")
for name, comparison in ci["files"].items():
    require(comparison["local"] == local["files"][name]["sha256"], "Build inventory " + name)
suites = []
for package in [ci["ci"]["smokes"], data("browser/smokes")]:
    require(package["sha"] == RC and len(package["results"]) == 12, "Smoke version/count")
    require(all(r["status"] == 0 for r in package["results"]), "Smoke failure")
    suites.append([r["script"] for r in package["results"]])
require(suites[0] == suites[1] and len(set(suites[0])) == 12, "Different browser suites")
for path in suites[0]:
    log = ROOT/"browser"/(Path(path).stem.removeprefix("smoke-")+".txt")
    require(log.is_file() and log.stat().st_size, "Missing log " + str(log))
for width in [375, 390, 430, 768, 1440]:
    for screen in ["map", "breakthrough", "exam", "exam-wait", "trial", "review", "ending"]:
        photo = ROOT/"browser"/f"after-{width}-{screen}.jpg"
        require(photo.read_bytes()[:2] == b"\xff\xd8", str(photo))
for width in [1440, 390]:
    summary = data(f"timing/timing-{width}")
    rows = lines(f"timing/timing-{width}")
    require(summary["candidate"] == RC and summary["baseline"] == BASE, "Wrong timing builds")
    require(len(summary["groups"]) == 12 and len(rows) == 80, "Wrong timing denominators")
    require(len({(r["version"], r["temp"], r["round"]) for r in rows}) == 80, "Timing duplicates")
    for row in rows:
        base = row["version"] == "base"
        manifest = baseline["files"] if base else ci["files"]
        require(row["sha"] == (BASE if base else RC) and row["width"] == width, "Timing SHA or width")
        require(row["js"].removeprefix("/syogi-story-trainer/") in manifest, "Entry chunk mismatch")
        require("やねうら王" in row["response"], "Practice CPU in timing")
    for group in summary["groups"]:
        part = [r for r in rows if all(r[k] == group[k] for k in ("temp","version"))
                and group["route"] in ("all", r["route"])]
        require(len(part) == group["n"] == (20 if group["route"] == "all" else 10), "Missing timing data")
        for field in ["boardMs", "successMs", "replyMs", "analysisMs"]:
            require(percentiles([r[field] for r in part]) == group[field], "Wrong percentile " + field)
for version, sha in [("base", BASE), ("candidate", RC)]:
    for entry in ["first", "experienced"]:
        trace = data(f"timing/flow-{version}-{entry}")
        require(trace["sha"] == sha and len(trace["events"]) == 69, "Event trace changed")
        require([m["count"] for m in trace["milestones"]] == [0,1,3,52,62,63,66,67,69], "Activation counts")
        require(bool(trace["goal"]) == (version == "candidate"), "Retry goal mismatch")
for platform in ("edge-1440", "webkit-390"):
    report = data("browser/distribution-"+platform)
    require(report["sha"] == RC and report["artifact"] == SHA256 and report["served"] == 25, "Tested payload")
    require(report["automated"] is True and report["physicalDeviceCertification"] is False, "Evidence class")
    require(not report["errors"] and report["rehearsal"]["historyPreserved"], "Delivery test failure")
    for task in ["board","reply","analysis"]:
        part = [p for p in report["measurements"] if p["task"] == task]
        require(sorted(r["i"] for r in part) == list(range(1,11)), "Incomplete operator sample")
        for temp in ["cold","warm"]:
            stats = report["stats"][task][temp]
            require(percentiles([r[temp] for r in part]) == [stats["p50"],stats["p90"]], "Device sample")
operator = data("browser/operator")
require(operator["candidate"] == RC and operator["control"]["sha"] == BASE and
        operator["recovered"]["realReplies"] == 5 and len(operator["phases"]) == 3, "Probe")
forms = data("teaching/bogin-forms-manifest")
require(forms["items"] == 20 and forms["legalMoves"] == 389, "Private form denominators")
require(forms["keySha256"] == "31b3951b82759049c4b02eb80cb352689ec715e70f8e03d5a9ba95c1d7474021", "Form digest")
ledger = data("teaching/bogin-chapter-ledger")
require(len(ledger) == 38 and sum(len(r["legal"]) for r in ledger) == 1188, "Chapter ledger")
require(all(not r["group"].startswith("form") for r in ledger), "Assessor details in public files")
require(len(data("teaching/bogin-records")) == 24, "Round trips")
require(data("teaching/diagram-check")["candidate"] == RC and
        sum(d["cards"] for d in data("teaching/diagram-check")["decks"]) == 228, "Offline cards")
require(data("teaching/judgments-all")["pairs"] == 1608, "Decision screening")
for path, stored in [("coach-results","coach-results"), ("bogin-chapter-ledger","bogin-chapter-ledger"),
                     ("bogin-legal-summary","legal-summary"), ("bogin-records","bogin-records"),
                     ("bogin-observations","bogin-observations")]:
    actual = json.loads(Path(".tmp",path+".json").read_bytes())
    require(actual == data("teaching/"+stored), "Stored audit does not match " + path)
require(data("teaching/bogin-observations")["mechanical_discrepancies"] == [], "Coach assertion")
games = lines("engine/matches")
require(len(games) == 144 and sum(len(row["log"]) for row in games) == 8554, "Match list")
require(len(lines("engine/profiles-test")) == 40 and len(lines("engine/profiles-tune")) == 16, "Profiles")
for name in ("review-summary", "device-summary", "playtest-summary", "acceptance"):
    require(data(name)["candidate"] == RC, "Unpinned report " + name)
require(data("acceptance")["result"] == "withheld", "This archived report predates any independent verdict")
for document in ROOT.parents[1].rglob("*.md"):
    for link in re.findall(r"\]\(([^)\s]+)\)", document.read_text(encoding="utf-8-sig")):
        if not link.startswith(("http://", "https://", "#", "mailto:")):
            require((document.parent/link.split("#")[0]).exists(), f"Broken link in {document.name}: {link}")
print("PASS frozen RC, 2 x 12 suites, 35 key screens, 160 timing rows, 4 route traces, "
      "2 x 60 operator times, curriculum, legal moves, 144 games and evidence boundaries")
