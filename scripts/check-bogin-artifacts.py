"""Verify the downloadable browser release before creating the facilitator kit."""
import argparse
import gzip
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile
from bogin_protocol import RC, emit, require

RUN = 53070825216
ARTIFACTS = {
    "web": (18373921449, "f37798534f1fcd94cbb91fbfa27c8d82478ca2c61b917f37685403eaa6dde68c"),
    "screens": (18373847500, "5123dc81c3ce6c0849b99f96536ae5630657724f4214cd951854d39e41fd0278")
}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def compare(archives, local):
    result = {"candidate": RC, "workflow_run_id": RUN, "artifacts": {}, "files": {}}
    for name, (artifact_id, checksum) in ARTIFACTS.items():
        file = archives/(name+".zip")
        data = file.read_bytes()
        require(digest(data) == checksum, "Archive digest " + name)
        with ZipFile(file) as bundle:
            require(bundle.testzip() is None, "CRC " + name)
            result["artifacts"][name] = {"id": artifact_id, "sha256": checksum, "bytes": len(data),
                                         "entries": len(bundle.namelist())}
    with ZipFile(archives/"screens.zip") as bundle:
        manifest = json.loads(bundle.read("build-manifest.json"))
        smoke = json.loads(bundle.read("smokes.json"))
        require(manifest["candidate"] == smoke["sha"] == RC and len(smoke["results"]) == 12
                and all(r["status"] == 0 for r in smoke["results"]), "Workflow smoke results")
    result["ci"] = {"platform": manifest["platform"], "node": manifest["node"], "smokes": smoke}
    with ZipFile(archives/"web.zip") as bundle:
        names = {p.relative_to(local).as_posix() for p in local.rglob("*") if p.is_file()}
        require(names == set(bundle.namelist()) == set(manifest["files"]), "File set mismatch")
        for path in sorted(names):
            a, b = bundle.read(path), (local/path).read_bytes()
            require(digest(a) == manifest["files"][path]["sha256"], "CI manifest " + path)
            kind = "identical"
            if a != b:
                if path.endswith(".packed") and a[:9]+a[10:] == b[:9]+b[10:]:
                    require(gzip.decompress(a) == gzip.decompress(b) == bundle.read(path[:-7]), "Archive mismatch")
                    kind = "gzip-platform-header-only"
                elif path.endswith((".js", ".md", ".txt")) and a.replace(b"\r\n", b"\n") == b.replace(b"\r\n", b"\n"):
                    kind = "line-ending-only"
                else:
                    raise ValueError("Unexpected artifact difference in " + path)
            result["files"][path] = {"ci": digest(a), "local": digest(b), "comparison": kind}
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--archives", type=Path, default=Path("reports/rc2a-ci"))
    parser.add_argument("--local", type=Path, default=Path("dist"))
    parser.add_argument("--out")
    args = parser.parse_args()
    emit(compare(args.archives, args.local), args.out)
