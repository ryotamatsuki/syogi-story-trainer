"""Screen for similar decisions. A human still decides if two questions test the same judgment."""
import csv
import json
from collections import Counter
from itertools import combinations
from argparse import ArgumentParser
from pathlib import Path
import shogi
from bogin_protocol import RC, emit, require


def key(board, mirror=False, edge=False):
    # Include all hands and the side to move. A pawn on a border file is
    # deliberately suppressed only in the additional, conservative check.
    cells = []
    for row in range(9):
        for column in range(9):
            piece = board.piece_at(9*row + (8-column if mirror else column))
            if edge and column in (0, 8) and piece and piece.piece_type == shogi.PAWN:
                piece = None
            cells.append(piece.symbol() if piece else ".")
    return ("".join(cells), board.turn, board.sfen().split()[2])


def action(board, usi):
    m = shogi.Move.from_usi(usi)
    require(m in board.legal_moves, "Illegal screen input")
    target = m.to_square
    piece = m.drop_piece_type if m.from_square is None else board.piece_at(m.from_square).piece_type
    victim = board.piece_at(target)
    displacement = () if m.from_square is None else (
        abs(target % 9 - m.from_square % 9), target // 9 - m.from_square // 9)
    exposed = m.from_square is not None and board.is_attacked_by(board.turn ^ 1, m.from_square)
    checked = board.is_check()
    board.push(m)
    recapture = any(legal.to_square == target for legal in board.legal_moves)
    supported = bool(board.is_attacked_by(board.turn ^ 1, target))
    signature = (piece, victim.piece_type if victim else None, m.promotion,
                 m.from_square is None, checked, board.is_check(), recapture)
    return signature, displacement, exposed, supported


def describe(item):
    board = shogi.Board(item["sfen"])
    first, specific, both = set(), set(), set()
    for usi in item["answers"]:
        move = action(board, usi)
        reply = action(board, item["replyByAnswer"][usi])
        first.add(move[0])
        specific.add(move)
        both.add((move, reply))
        board.pop()
        board.pop()
    return dict(first=first, specific=specific, both=both, usi=set(item["answers"]),
                normal=key(board), mirror=key(board, True), edge=key(board, edge=True),
                mirror_edge=key(board, True, True))


def group(item):
    if item["group"] == "chapter":
        return "exam" if item["id"].startswith("exam-") else "learn"
    return item["group"]


def main(args):
    rows = json.loads(args.ledger.read_text(encoding="utf-8-sig"))
    require(len(rows) == len({r["id"] for r in rows}) == (58 if args.private else 38), "Ledger incomplete")
    features = {r["id"]: describe(r) for r in rows}
    counts = Counter()
    flags = []
    pools = Counter()
    for x, y in combinations(rows, 2):
        g, h = group(x), group(y)
        if g == h == "learn":
            continue
        pools[" / ".join(sorted([g, h]))] += 1
        a = features[x["id"]]
        b = features[y["id"]]
        matched = [k for k in ("first", "specific", "both", "usi") if a[k].intersection(b[k])]
        for k in ("normal", "edge"):
            if a[k] == b[k]:
                matched.append(k)
            if a[k] == b["mirror" if k == "normal" else "mirror_edge"]:
                matched.append("mirror_"+k)
        if matched:
            counts.update(matched)
            flags.append([x["id"], y["id"], " ".join(matched), x["intent"], y["intent"], "", ""])
    # Only ship the counts for non-public forms. The details are kept
    # locally with the reviewers, never beside the participant application.
    pairs = sum(pools.values())
    require(pairs == (1608 if args.private else 658), "Unexpected comparison denominator")
    require(not (counts["normal"] or counts["edge"]), "Duplicate decision board")
    if args.flags:
        require(not args.private or args.flags.resolve().is_relative_to(Path("reports").resolve()),
                "Keep the assessor comparison file in reports/")
        if args.flags.exists():
            with args.flags.open(encoding="utf-8-sig", newline="") as f:
                require(not any(any(line[-2:]) for line in list(csv.reader(f))[1:]), "Preserve reviewer findings")
        with args.flags.open("w", encoding="utf-8-sig", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(["left", "right", "reason", "left_goal", "right_goal", "decision", "finding_code"])
            writer.writerows(flags)
    emit({"candidate": RC, "items": len(rows), "learning": 10, "assessed": len(rows)-10,
          "pairs": pairs, "pairs_by_group": dict(sorted(pools.items())), "flagged_pairs": len(flags),
          "signals": {k: counts[k] for k in ("normal", "edge", "mirror_normal", "mirror_edge",
                                             "usi", "first", "specific", "both")},
          "independent_semantic_review": None}, args.out)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("ledger", type=Path)
    parser.add_argument("--private", action="store_true")
    parser.add_argument("--flags", type=Path)
    parser.add_argument("--out")
    main(parser.parse_args())
