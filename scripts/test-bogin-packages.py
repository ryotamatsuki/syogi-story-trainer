"""Exercise both generated archives without editing participant or reviewer files."""
from argparse import ArgumentParser
import csv
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from bogin_protocol import RC, BASE, require


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def read(path):
    return json.loads(path.read_bytes())


def unpack(path, destination):
    with ZipFile(path) as source:
        names = source.namelist()
        require(len(names) == len(set(names)) and source.testzip() is None, "Duplicate or corrupt zip entry")
        require(all((destination/n).resolve().is_relative_to(destination.resolve()) for n in names), "Invalid path")
        source.extractall(destination)
    return set(names)


def main(folder, root):
    meta = read(folder/"SHA256.json")
    require(meta["candidate"] == RC and meta["baseline"] == BASE, "Unexpected build")
    for name, pair in meta["packages"].items():
        raw = (folder/name).read_bytes()
        require(pair == {"sha256":digest(raw), "bytes":len(raw)}, "Mismatched archive " + name)
    player, staff = root/"play", root/"staff"
    contents = unpack(folder/"Bogin-RC2.1-PLAY.zip", player)
    require(contents == {"START.txt", "PLAYTEST_INVITATION.md", "serve.py", "web.zip", "bogin-device-timer.html"},
            "Unexpected material in the player kit")
    require(all((player/k).read_bytes() == (folder/"play"/k).read_bytes() for k in contents), "Player kit differs from test")
    require(digest((player/"web.zip").read_bytes()) == meta["web_sha256"], "Changed game")
    files = unpack(folder/"Bogin-RC2.1-PRIVATE.zip", staff)
    require(files == set(read(staff/"CHECKSUMS.json")) | {"CHECKSUMS.json"}, "Untracked files")
    require(all((staff/"control"/p.name).read_bytes() == p.read_bytes() for p in (folder/"control").iterdir() if p.is_file()),
            "Control differs from the operator's test")
    links = 0
    for doc in staff.rglob("*.md"):
        for ref in re.findall(r"\]\(([^)\s]+)\)", doc.read_text(encoding="utf-8-sig")):
            if ref.startswith(("http://","https://","#","mailto:")):
                continue
            dest = (doc.parent/ref.split("#")[0]).resolve()
            require(dest.is_relative_to(staff.resolve()) and dest.exists(), f"Missing link {doc.name} {ref}")
            links += 1

    def run(command):
        return subprocess.run([sys.executable, *command.split()], cwd=staff, check=True,
                              stdout=subprocess.PIPE, encoding="utf-8").stdout

    print(run("scripts/verify-bogin-kit.py .").strip())
    expect = staff/"docs/bogin/evidence/rc2"
    for command, name in [
        ("scripts/score-bogin-forms.py .", "review-summary"),
        ("scripts/summarize-bogin-playtest.py records/PLAYTEST_RECORD.csv", "playtest-summary"),
        ("scripts/summarize-bogin-devices.py records/DEVICE_RECORD.csv records/DEVICE_TIMINGS.csv", "device-summary"),
        ("scripts/check-bogin-acceptance.py .", "acceptance"),
    ]:
        result = json.loads(run(command))
        require(result == read(expect/(name+".json")), name + " does not reproduce")
    require(result["result"] == "withheld" and result["decision"]["total"] is None, "Unassessed")
    decision = staff/"records/INDEPENDENT_DECISION.csv"
    with decision.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    require(len(rows) == 15 and all(not r["value"] and r["candidate_sha"] == RC for r in rows), "Decision template")
    for name in ["bogin-assessor-ledger", "bogin-bank-audit"]:
        output = run("scripts/audit-bogin-independent.py private/" + name + ".json")
        print(output.strip().splitlines()[-1][:150])
    # Test the working-copy exception in this fresh temporary extraction only.
    with decision.open("a", encoding="utf-8") as f:
        f.write("\n")
    print(run("scripts/verify-bogin-kit.py . --working").strip())
    print(f"PASS {len(contents)} player files, {len(files)} private files, {links} local links, 15 ungraded rows, "
          "4 aggregate reports, blank result withheld")


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("folder", nargs="?", type=Path, default=Path("reports/RC2.1"))
    args = parser.parse_args()
    Path(".tmp").mkdir(exist_ok=True)
    with TemporaryDirectory(dir=".tmp", prefix="bogin-check-") as tmp:
        main(args.folder, Path(tmp))
