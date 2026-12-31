"""Compare the chapter's legal moves to python-shogi 1.1.1."""

import json
import sys
from pathlib import Path

import shogi


rows = json.loads(Path(sys.argv[1] if len(sys.argv) > 1 else ".tmp/bogin-content-audit.json").read_text(encoding="utf-8"))
for row in rows:
    board = shogi.Board(row.get("sfen"))
    for usi in row["moves"]:
        move = shogi.Move.from_usi(usi)
        assert move in board.legal_moves, (row["id"], usi)
        board.push(move)
    expected = {move.usi() for move in board.legal_moves}
    actual = set(row["legal"])
    assert expected == actual, (row["id"], expected - actual, actual - expected)
    for usi in row["answers"]:
        assert usi in expected, (row["id"], "answer", usi)
        board.push_usi(usi)
        if reply := row.get("replyByAnswer", {}).get(usi, row.get("reply")):
            assert shogi.Move.from_usi(reply) in board.legal_moves, (row["id"], reply)
        board.pop()
    if example := row.get("counterexample"):
        move = shogi.Move.from_usi(example["move"])
        assert move in board.legal_moves, (row["id"], move)
        board.push(move)
        assert shogi.Move.from_usi(example["reply"]) in board.legal_moves, (row["id"], example)
print(f"PASS python-shogi, all {len(rows)} positions and {sum(len(row['legal']) for row in rows)} legal moves")
