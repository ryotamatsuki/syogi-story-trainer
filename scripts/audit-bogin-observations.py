"""Mechanically verify what a displayed claim asserts, independently of its Japanese teaching quality."""
import hashlib
import json
from pathlib import Path
from collections import Counter
import shogi
from bogin_protocol import RC, require

SYMBOLS = {"P": "歩", "L": "香", "N": "桂", "S": "銀", "G": "金", "B": "角", "R": "飛",
           "K": "玉", "+P": "と", "+N": "圭", "+L": "杏", "+S": "全", "+B": "馬", "+R": "龍"}


def square(index):
    x, y = shogi.SQUARE_NAMES[index]
    return x+"一二三四五六七八九"[ord(y)-ord("a")]


def glyph(piece):
    return SYMBOLS[piece.symbol().upper()]


def label(board, move):
    if move.from_square is None:
        return square(move.to_square)+SYMBOLS[move.usi()[0]]+"打"
    return square(move.to_square)+glyph(board.piece_at(move.from_square))+("成" if move.promotion else "")


def inspect(row):
    fact, kind = row["fact"], row["kind"]
    board = shogi.Board(row["sfen"])
    before = board.is_check()
    own = shogi.Move.from_usi(row["move"])
    require(own in board.legal_moves and board.turn == shogi.BLACK, "Own move")
    own_name = label(board, own)
    capture = board.piece_at(own.to_square)
    if "8八の角" in row["question"]:
        bishop = board.piece_at(shogi.SQUARE_NAMES.index("8h"))
        require(bishop and bishop.symbol() == "B" and row["move"] == "7g7f" and
                board.piece_at(own.from_square).symbol() == "P", "Missing bishop or pawn")
    board.push(own)
    check, mate = board.is_check(), board.is_checkmate()
    answer = row.get("reply")
    replied_check, replied_mate, victim = False, False, None
    if answer:
        move = shogi.Move.from_usi(answer)
        require(move in board.legal_moves, "Reply")
        victim = board.piece_at(move.to_square)
        name = label(board, move)
        board.push(move)
        replied_check, replied_mate = board.is_check(), board.is_checkmate()
    if kind == "mate":
        require((mate or replied_mate) and (own_name if mate else name) in fact and "詰み" in fact, "Mate")
    elif kind == "check":
        require(not mate and not replied_mate and (check or replied_check), "Check")
        require((own_name if check else name) in fact and "王手" in fact, "Check label")
        if check and answer:
            require(name in fact, "Evasion")
    elif kind == "defense":
        require(own_name in fact, "Defense label")
        if "王手" in fact:
            require(before, "Not in check")
        else:
            initial = shogi.Board(row["sfen"])
            initial.push(shogi.Move.null())
            require(any(m.to_square == own.from_square for m in initial.legal_moves), "No capture threat")
            if answer:
                board.pop()
            require(not any(m.to_square == own.to_square for m in board.legal_moves), "Piece can still be taken")
            require(square(own.from_square) in fact, "Escape origin")
    elif kind in ("exchange", "loss"):
        require(answer and victim and victim.color == shogi.BLACK, "Missing recorded capture")
        require(name+"で"+square(move.to_square)+"の"+glyph(victim)+"を取られました。" in fact, "Captured piece")
        recaptures = [label(board, m) for m in board.legal_moves if m.to_square == move.to_square]
        if kind == "loss":
            require(not recaptures and not capture and "未判定" in fact, "Immediate recapture or premature verdict")
        elif "取り返せます" in fact:
            require(any(text+"と取り返せます" in fact for text in recaptures), "Unverified recapture")
        else:
            require(capture and own_name+"でこちらも"+glyph(capture)+"を取りました。" in fact, "No prior capture")
    elif kind == "defer":
        require("保留" in fact and own_name in fact, "Missing qualification")
    else:
        raise ValueError("Unknown claim type")


if __name__ == "__main__":
    source = Path(".tmp/bogin-observations.jsonl").read_bytes()
    totals = {"fixed": Counter(), "games": Counter()}
    records = set()
    games = set()
    errors = []
    for line in source.splitlines():
        item = json.loads(line)
        require(item["id"] not in records, "Duplicate event")
        records.add(item["id"])
        group = "fixed" if item.get("expected") else "games"
        if group == "games":
            games.add(item["id"].split("#")[0])
        totals[group][item["kind"]] += 1
        try:
            inspect(item)
        except (ValueError, KeyError, AssertionError) as exc:
            errors.append({"id":item["id"], "reason":str(exc)})
    require(len(games) == 144 and sum(totals["fixed"].values()) == 36, "Missing cases")
    result = {"candidate":RC, "games":len(games), "positions_checked":len(records), "classification_counts":totals,
              "trace_sha256":hashlib.sha256(source).hexdigest(), "mechanical_discrepancies":errors,
              "independent_teaching_review":None}
    Path(".tmp/bogin-observations.json").write_text(json.dumps(result, indent=2)+"\n", encoding="utf-8")
    print("Claims checked", len(records), totals, "differences",len(errors),errors[:5])
    require(not errors, "Unsupported claim found")
