"""Independent legal-move comparison across the 144 archived games."""
from pathlib import Path
from collections import Counter
from hashlib import sha256
import json
import shogi

raw = Path(".tmp/bogin-legal-sets.jsonl").read_bytes()
fixture_rows, discrepancies = [], []
games = Counter()
game_positions = set()
seen = set()
for line in raw.splitlines():
    row = json.loads(line)
    assert row["id"] not in seen
    seen.add(row["id"])
    board = shogi.Board(row["sfen"])
    app = set(row["legal"])
    expected = set(m.usi() for m in board.legal_moves)
    if app != expected or board.is_check() != row["check"]:
        discrepancies.append({"id":row["id"], "sfen":row["sfen"], "appOnly":sorted(app-expected),
                              "pythonOnly":sorted(expected-app), "check":board.is_check()})
    if row["fixture"]:
        fixture_rows.append({"id":row["id"], "sfen":row["sfen"], "check":board.is_check(), "moves":len(expected)})
    else:
        games["positions"] += 1
        games["moves"] += len(expected)
        games["drops"] += sum("*" in s for s in expected)
        games["promotions"] += sum(s.endswith("+") for s in expected)
        games["inCheck"] += int(board.is_check())
        games["checkmates"] += int(board.is_checkmate())
        game_positions.add(tuple(row["sfen"].split()[:3]))
games["uniquePositions"] = len(game_positions)
summary = {"games":games, "boundary":fixture_rows, "sourceSHA256":sha256(raw).hexdigest(),
           "mismatches":len(discrepancies), "examples":discrepancies[:10]}
Path(".tmp/bogin-legal-summary.json").write_text(json.dumps(summary, indent=2)+"\n", encoding="utf-8")
print(dict(games), len(fixture_rows), "boundary sets,",len(discrepancies),"mismatches", discrepancies[:2])
assert games["positions"] == 8554+144 and len(fixture_rows) == 32 and not discrepancies
