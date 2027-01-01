"""Assemble separate player and assessor kits. Only pristine, blank record sheets are accepted."""
import argparse
import csv
import hashlib
from io import BytesIO, StringIO
import json
from pathlib import Path
import posixpath
import re
import subprocess
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED, ZIP_STORED
from bogin_protocol import RC, BASE, require

docs = Path("docs/bogin")
evidence = docs/"evidence/rc2"
scripts = Path("scripts")
player = "Bogin-RC2.1-PLAY.zip"
staff = "Bogin-RC2.1-PRIVATE.zip"
blank = ["PLAYTEST_RECORD", "PLAYTEST_REASONS", "DEVICE_RECORD", "DEVICE_TIMINGS", "ISSUE_RECORD", "INDEPENDENT_DECISION"]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def encode(data):
    return (json.dumps(data, ensure_ascii=False, indent=2)+"\n").encode()


def pack(files):
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        for name, data in sorted(files.items()):
            require("\\" not in name and ".." not in name and not name.startswith("/"), "Unsafe filename")
            info = ZipInfo(name, date_time=(2027, 1, 1, 0, 0, 0))
            info.create_system = 0
            info.external_attr = 0o100644 << 16
            info.compress_type = ZIP_STORED if name.endswith((".zip", ".jpg", ".webp", ".packed")) else ZIP_DEFLATED
            archive.writestr(info, data)
    result = buffer.getvalue()
    with ZipFile(BytesIO(result)) as check:
        require(set(check.namelist()) == files.keys() and check.testzip() is None, "Bad archive")
        require(all(check.read(k) == v for k, v in files.items()), "Package round-trip failed")
    return result


def empty_sheet(data, columns):
    items = list(csv.reader(StringIO(data.decode("utf-8-sig"))))
    require(items and not any(any(row[columns:]) for row in items[1:]), "Never package filled-in records")


def folder_files(folder):
    return {path.relative_to(folder).as_posix():path.read_bytes() for path in folder.rglob("*") if path.is_file()}


def link_documents(files):
    """Keep working links in both the repository and the standalone folder."""
    for name in list(files):
        if not name.endswith(".md"):
            continue
        source = "docs/bogin/FACILITATOR_START.md" if name == "START.md" else name

        def resolve(match):
            href = match.group(1)
            if href.startswith(("https://", "http://", "#", "mailto:")):
                return match.group(0)
            filename, sep, anchor = href.partition("#")
            target = posixpath.normpath(posixpath.join(posixpath.dirname(source), filename))
            require(not target.startswith(("/", "../")) and Path(target).exists(), "Broken document link: " + target)
            if target == "docs/bogin/FACILITATOR_START.md":
                target = "START.md"
            elif target.startswith("docs/bogin/") and "records/"+posixpath.basename(target) in files:
                target = "records/"+posixpath.basename(target)
            if target in files or any(k.startswith(target+"/") for k in files):
                url = posixpath.relpath(target, posixpath.dirname(name) or ".")
            else:
                ref = RC if target.startswith(("src/", "public/")) else "feature/bogin-acceptance-rc2"
                url = "https://github.com/ryotamatsuki/syogi-story-trainer/blob/" + ref + "/" + target
            return "](" + url + sep + anchor + ")"

        files[name] = re.sub(r"\]\(([^)\s]+)\)", resolve, files[name].decode("utf-8")).encode("utf-8")


def write(path, data, replace):
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.read_bytes() != data and not replace:
        raise ValueError("Use a fresh output directory. " + str(path))
    path.write_bytes(data)


def main(args):
    out = args.out
    require(out.resolve().is_relative_to(Path("reports").resolve()), "Write kits inside reports/")
    subprocess.run(["git", "diff", "--exit-code", RC, "--", "src", "public", "src-tauri", "index.html",
                    "vite.config.ts", "package.json", "package-lock.json", "scripts/pack-browser-eval.mjs"],
                   check=True)
    ci = json.loads((evidence/"ci-artifacts.json").read_text(encoding="utf-8"))
    web = (args.archives/"web.zip").read_bytes()
    require(ci["candidate"] == RC and sha(web) == ci["artifacts"]["web"]["sha256"], "Wrong player archive")
    with ZipFile(BytesIO(web)) as archive:
        require(archive.testzip() is None and set(archive.namelist()) == ci["files"].keys(), "Bad player archive")
        require(all(sha(archive.read(k)) == ci["files"][k]["ci"] for k in ci["files"]), "File changed")
        notice = archive.read("THIRD_PARTY_NOTICES.txt")
    game = {"web.zip":web, "serve.py":(scripts/"serve-bogin-rc.py").read_bytes(),
            "bogin-device-timer.html":(scripts/"bogin-device-timer.html").read_bytes(),
            "START.txt":(docs/"PLAYER_START.txt").read_bytes(), "PLAYTEST_INVITATION.md":(docs/"PLAYTEST_INVITATION.md").read_bytes()}
    require(RC.encode() in game["serve.py"] and sha(web).encode() in game["serve.py"], "Server pin mismatch")
    control = folder_files(args.baseline)
    require(len(control) == 24 and "assets/index-TTmbwxRF.js" in control and "index.html" in control, "Unexpected control")
    require(all(k.startswith(("assets/", "yaneuraou/")) or k == "index.html" for k in control), "Extra control content")
    control_zip = pack(control)
    control_manifest = {"commit": BASE, "sha256": sha(control_zip), "files": {k:sha(v) for k,v in sorted(control.items())}}
    require(control_manifest == json.loads((evidence/"control-manifest.json").read_bytes()),
            "Use the exact measured comparison archive")
    control_files = {"serve.py":game["serve.py"], "serve-control.py":(scripts/"serve-bogin-control.py").read_bytes(),
                     "control.zip":control_zip, "control.json":encode(control_manifest), "THIRD_PARTY_NOTICES.txt":notice}
    for folder, payload in (("play", game), ("control", control_files)):
        for name, data in payload.items():
            write(out/folder/name, data, args.replace)
    play_zip = pack(game)
    write(out/player, play_zip, args.replace)
    write(out/"control-manifest.json", encode(control_manifest), args.replace)
    print(player, len(play_zip), sha(play_zip))
    if args.player_only:
        return
    check = subprocess.run([sys.executable, str(scripts/"score-bogin-forms.py"), str(args.kit)],
                           check=True, capture_output=True)
    status = json.loads(check.stdout)
    require(status["responses"] == 0 and status["review"]["decided"] == 0, "Assessor records must be blank")
    files = {"START.md":(docs/"FACILITATOR_START.md").read_bytes(), "GAME_QUALITY_80_ROADMAP.md":Path("GAME_QUALITY_80_ROADMAP.md").read_bytes()}
    files["LICENSE_NOTICES.md"] = Path("LICENSE_NOTICES.md").read_bytes()
    files["docs/bogin/PLAYER_START.txt"] = (docs/"PLAYER_START.txt").read_bytes()
    files.update({"control/"+name:data for name,data in control_files.items()})
    for name in ["assignment.json", "answer-key.json", "blind-map.json", "bogin-assessor-ledger.json",
                 "bogin-bank-audit.json", "bogin-overlap.json", "coach-results.json",
                 "coach.html", "coach-blind.html", "unaided.html", "key.html", "original.html",
                 "form-design.psv", "FORM_LOCK.json", "key.csv", "BLIND.csv", "REVIEW.csv", "RESPONSES.csv", "PAIRS.csv"]:
        files["private/"+name] = (args.kit/"private"/name).read_bytes()
    for name in ["A.html", "B.html"]:
        files["present/"+name] = (args.kit/"present"/name).read_bytes()
    for sheet, n in (("BLIND", 2), ("REVIEW", 2), ("RESPONSES", 0), ("PAIRS", 5)):
        empty_sheet(files["private/"+sheet+".csv"], n)
    for sheet in blank:
        raw = (docs/(sheet+".csv")).read_bytes()
        empty_sheet(raw, 0)
        if sheet == "INDEPENDENT_DECISION":
            fields = raw.decode("utf-8-sig").strip().split(",")
            criteria = list("ABCDEFGH")+[f"HG{i}" for i in range(1, 8)]
            raw = raw.rstrip() + b"\n" + "".join(
                RC + "," + key + ","*(len(fields)-2) + "\n" for key in criteria
            ).encode("ascii")
            empty_sheet(raw, 2)
        files["records/"+sheet+".csv"] = b"\xef\xbb\xbf"+raw.removeprefix(b"\xef\xbb\xbf")
    for name in ["score-bogin-forms.py", "summarize-bogin-playtest.py", "summarize-bogin-devices.py",
                 "check-bogin-acceptance.py", "bogin_protocol.py", "audit-bogin-independent.py", "check-bogin-judgments.py",
                 "verify-bogin-kit.py"]:
        files["scripts/"+name] = (scripts/name).read_bytes()
    for name in ["ORIGINAL_REVIEW", "INDEPENDENT_REVIEW_CHECKLIST", "EXAM_REVIEW", "ASSESSMENT_BANK",
                 "PLAYTEST_PROTOCOL", "DEVICE_TEST_CHECKLIST", "PLAYTEST_INVITATION", "RELEASE_NOTES", "QUALITY_SCORE",
                 "REQUIREMENTS_TRACEABILITY", "QA_REPORT", "OPPONENT_BENCHMARK", "RC2_PLAN", "RC2_PREREGISTRATION",
                 "GAMEPLAY_REVIEW", "COMPETITOR_RESEARCH"]:
        files["docs/bogin/"+name+".md"] = (docs/(name+".md")).read_bytes()
    files["docs/bogin/evidence/assessment-bank-de.json"] = (docs/"evidence/assessment-bank-de.json").read_bytes()
    for name, data in folder_files(evidence).items():
        if name.endswith((".json", ".jsonl", ".jpg", ".txt", ".md")):
            files["docs/bogin/evidence/rc2/"+name] = data
    link_documents(files)
    files["CHECKSUMS.json"] = encode({k:sha(v) for k,v in sorted(files.items())})
    assessor = pack(files)
    write(out/staff, assessor, args.replace)
    manifest = {"candidate":RC, "web_sha256":sha(web), "baseline":BASE, "baseline_zip_sha256":sha(control_zip),
                "packages":{name:{"sha256":sha(data), "bytes":len(data)} for name,data in ((player,play_zip),(staff,assessor))}}
    write(out/"SHA256.json", encode(manifest), args.replace)
    print(staff, len(assessor), sha(assessor))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("reports/RC2.1"))
    parser.add_argument("--archives", type=Path, default=Path("reports/rc2a-ci"))
    parser.add_argument("--kit", type=Path, default=Path("reports/rc2-assessor"))
    parser.add_argument("--baseline", type=Path, default=Path(".tmp/rc2-base-dist"))
    parser.add_argument("--player-only", action="store_true")
    parser.add_argument("--replace", action="store_true", help="Refresh generated archives, never the collected records")
    main(parser.parse_args())
