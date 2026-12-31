"""Recompute RC2 pair results and verify recorded lines with python-shogi 1.1.1.
Run from the checkout root. No engine is required to audit the logs.
"""
import argparse
import json
import math
from collections import Counter, defaultdict
from pathlib import Path

import shogi

FIXED = Path("docs/bogin/evidence/rc2")
SIDE = ["black", "white"]


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def read_rows(name):
    return [json.loads(line) for line in (out / (name+".jsonl")).read_text(encoding="utf-8").splitlines() if line]


def quantiles(values):
    numbers = sorted(values)
    return {label: numbers[math.ceil(p * len(numbers)) - 1] if numbers else None
            for label, p in (("p50", .5), ("p90", .9))}


def push(board, usi):
    move = shogi.Move.from_usi(usi)
    assert move in board.legal_moves, (board.sfen(), usi)
    board.push(move)


def summarize(rows):
    wins = Counter(r["result"] for r in rows)
    pairs = defaultdict(list)
    for r in rows:
        pairs[r["start"]].append(r["result"])
    two_side = Counter()
    for results in pairs.values():
        assert len(results) == 2
        category = ("undecided" if any(w not in ("higher", "lower") for w in results)
                    else "higherSweep" if results.count("higher") == 2
                    else "lowerSweep" if results.count("lower") == 2 else "split")
        two_side[category] += 1
    return {
        "n": len(rows), "outcome": dict(wins), "pairedStarts": dict(two_side),
        "lowerAsBlack": dict(Counter(r["result"] for r in rows if r["assigned"] == "black")),
        "lowerAsWhite": dict(Counter(r["result"] for r in rows if r["assigned"] == "white")),
        "plies": quantiles(len(r["log"]) for r in rows),
        "decisiveHigherWinPct": round(100*wins["higher"] / (wins["higher"]+wins["lower"]), 2)
        if wins["higher"] + wins["lower"] else None
    }


def matches():
    rows = read_rows("matches")
    meta = load(out / "matches-env.json")
    expected = {(entry["start"], pair, color): entry["sfen"]
                for entry in load(FIXED/"matches-fixed.json") for pair in entry["pairs"] for color in SIDE}
    assert len(rows) == len(expected) == 144
    elapsed = defaultdict(list)
    for r in rows:
        key = r["start"], r["pair"], r["assigned"]
        assert expected.pop(key) == r["sfen"] and r["id"] == ":".join(key)
        assert r["bundle"] == meta["bundle"] and r["cap"] == 180
        board = shogi.Board(r["sfen"])
        for ply, item in enumerate(r["log"]):
            assert not board.is_fourfold_repetition(), (key, ply)
            assert item["side"] == SIDE[board.turn]
            index = int(item["side"] != r["assigned"])
            assert item["level"] == r["pair"].split("/")[index]
            assert item["source"] == ("practice" if item["level"] == "intro" else "usi")
            elapsed[item["level"]].append(item["ms"])
            push(board, item["usi"])
        assert board.sfen() == r["final"], (key, board.sfen(), r["final"])
        outcome = r["outcome"]
        if outcome == "ply-cap":
            assert len(r["log"]) == 180 and not board.is_game_over() and not r["winner"]
            r["result"] = "cap"
        elif outcome.startswith("千日手"):
            assert board.is_fourfold_repetition() and not r["winner"]
            r["result"] = "draw"
        elif outcome in ("engine-unavailable", "invalid-move", "declaration-review"):
            r["result"] = "unresolved"
        else:
            if "連続王手" in outcome:
                assert board.is_fourfold_repetition()
                assert r["winner"] == ("black" if outcome.startswith("先手") else "white")
            else:
                if outcome == "合法手なし":
                    assert board.is_stalemate()
                elif outcome != "resignation":
                    assert board.is_checkmate()
                    assert outcome == ("先手の勝ち" if board.turn == shogi.WHITE else "後手の勝ち")
                assert r["winner"] == SIDE[1-board.turn]
            r["result"] = "lower" if r["assigned"] == r["winner"] else "higher"
    assert not expected
    groups = {}
    for pair in sorted({r["pair"] for r in rows}):
        group = [r for r in rows if r["pair"] == pair]
        groups[pair] = summarize(group)
        if pair == "easy/normal":
            for cohort, later in (("original", False), ("plus26", True)):
                groups[pair+"/"+cohort] = summarize([r for r in group if r["start"].endswith("+26") == later])
    return {"source": meta, "n": len(rows), "replayedPlies": sum(map(len, elapsed.values())),
            "outcomes": dict(Counter(r["outcome"] for r in rows)),
            "ms": {k: {**quantiles(v), "n": len(v)} for k, v in elapsed.items()}, "groups": groups,
            "results": [{"start": r["start"], "pair": r["pair"], "lowerSide": r["assigned"], "plies": len(r["log"]),
                         "outcome": r["outcome"], "result": r["result"]} for r in sorted(rows, key=lambda t: t["id"])]}


def evidence(sfen, move, feature):
    board = shogi.Board(sfen)
    moving = board.turn
    kind = feature["kind"]
    if kind in ("escape", "remove-attacker", "interpose"):
        # Threat before the move, assuming the defender passed.
        board.push(shogi.Move.null())
        push(board, feature["threat"])
        board.pop()
        board.pop()
    push(board, move)
    if kind == "check":
        assert board.is_check()
    if kind == "new-threat":
        board.push(shogi.Move.null())
        push(board, feature["threat"])
        if feature.get("continuation"):
            push(board, feature["continuation"])
            board.pop()
        board.pop()
        board.pop()
    if feature.get("reply"):
        push(board, feature["reply"])
        assert moving == board.turn
    if kind in ("exchange-attack", "cover"):
        push(board, feature["continuation"])
        if kind == "exchange-attack" and feature.get("threat"):
            board.push(shogi.Move.null())
            push(board, feature["threat"])


def profiles(stage):
    name = "profiles-"+stage
    rows = read_rows(name)
    expected = [item for item in load(FIXED/"profiles-fixed.json") if item["stage"] == stage]
    assert len(rows) == len(expected) == (40 if stage == "test" else 16)
    counter = Counter()
    for row, entry in zip(rows, expected):
        assert all(row[k] == v for k, v in entry.items())
        assert row["source"] == "usi" and row["multiPV"] == 8 and row["moveTimeMs"] == 700
        board = shogi.Board(row["sfen"])
        legal = {m.usi() for m in board.legal_moves}
        assert len(legal) == row["legal"] and row["best"] in legal
        assert row["choices"]["balanced"]["usi"] == row["best"]
        for profile, choice in row["choices"].items():
            assert choice["usi"] in legal
            for c in choice["candidates"]:
                assert c["usi"] in legal
                counter["candidateMoves"] += 1
                for f in c["features"]:
                    evidence(row["sfen"], c["usi"], f)
                    counter["featureLines"] += 1
            if choice["usi"] != row["best"]:
                assert profile != "balanced"
                assert not board.is_check() and len(legal) >= 2
                assert not any("mate" in line for line in row["info"])
                lines = {l.get("multipv", 1): l for l in row["info"]
                         if l.get("depth") == choice["depth"] and l.get("pv")}
                best = lines[1]
                selected = next(l for l in lines.values() if l["pv"][0] == choice["usi"])
                assert best["pv"][0] == row["best"] and not best.get("bound") and not selected.get("bound")
                assert 0 <= best["scoreCp"] - selected["scoreCp"] == choice["scoreGap"] <= 100
                assert len(choice["after"]) > len(choice["before"])
                push(board, choice["usi"])
                for reply in list(board.legal_moves):
                    board.push(reply)
                    assert not board.is_checkmate(), (row["game"], choice["usi"], reply)
                    board.pop()
                board.pop()
                counter["switches"] += 1
    stats = {}
    for style in ("attack", "defense"):
        group = [row["choices"][style] for row in rows if row["style"] == style]
        before, after = [sum(bool(x[k]) for x in group) for k in ("before", "after")]
        gaps = [x["scoreGap"] for x in group if x["reason"] == "changed"]
        stats[style] = {
            "n": len(group), "standard": before, "profile": after,
            "deltaPP": round(100 * (after-before)/len(group), 2),
            "switches": len(gaps), "maxCpGap": max(gaps, default=None), "ms": quantiles(x["elapsedMs"] for x in group),
            "reason": dict(Counter(x["reason"] for x in group)),
            "excluded": dict(sum((Counter(x["excluded"]) for x in group), Counter())),
            "featureTypes": dict(Counter(f["kind"] for x in group for f in x["after"])),
            "eligibleAlternatives": dict(Counter(x["eligible"] for x in group))
        }
    return {"source":load(out/(name+"-env.json")), "n": len(rows), "groups": stats, "checks":dict(counter),
            "balancedMatches": len(rows), "standardMs": quantiles(row["actualSearchMs"] for row in rows),
            "invalidSwitches": 0, "immediateMatesConceded": 0}


def sensitivity():
    baseline = read_rows("profiles-test")
    expected = [(r, style) for r in baseline for style in ("attack", "defense")
                if r["best"] != r["choices"][style]["usi"]]
    output = {}
    for test in ("stress", "pair"):
        rows = read_rows(test)
        assert len(rows) == len(expected)
        counts = Counter()
        losses = []
        examples = []
        for row, (old, style) in zip(rows, expected):
            assert row["sfen"] == old["sfen"] and row["group"] == old["style"] and row["style"] == style
            first = row["best"]
            second = row["choice"]
            assert first == old["best"] and second == old["choices"][style]["usi"]
            assert row["source"] == "usi"
            if test == "pair":
                assert all(r["pv"][0] in (first, second) for r in row["info"])
            depth = row["depth"] if "depth" in row else row["latest"]
            pair = {r["pv"][0]: r for r in row["info"] if r["pv"] and r["depth"] == depth}
            if row["status"] == "missing":
                assert not all(k in pair and not pair[k]["bound"] for k in (first, second)) or depth < row["originalDepth"]
            else:
                assert depth >= row["originalDepth"]
                a, b = pair[first], pair[second]
                assert not a["bound"] and not b["bound"]
                if "mate" in a or "mate" in b:
                    assert row["status"] == "mate-review"
                    for pv in (a, b):
                        if "mate" not in pv:
                            continue
                        board = shogi.Board(row["sfen"])
                        for move in pv["pv"]:
                            push(board, move)
                        assert board.is_checkmate() and len(pv["pv"]) == abs(pv["mate"])
                        examples.append({"game": row["game"], "move": pv["pv"][0], "mate": pv["mate"],
                                         "chosen": pv["pv"][0] == second, "pvEndsInMate": True})
                else:
                    gap = a["scoreCp"] - b["scoreCp"]
                    assert gap == row["gap"] and row["status"] == ("above-window" if gap > 100 else "within-window")
                    losses.append(gap)
            counts[row["status"]] += 1
        output[test] = {"n":len(rows), "counts":dict(counts), "maxCpLoss":max(losses, default=None),
                        "mateLines":examples, "ms":quantiles(r["elapsedMs"] for r in rows)}
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name", choices=["matches", "tune", "test", "sensitivity"])
    parser.add_argument("--dir", default="reports/rc2-engine")
    args = parser.parse_args()
    out = Path(args.dir)
    data = sensitivity() if args.name == "sensitivity" else matches() if args.name == "matches" else profiles(args.name)
    (out/(args.name+"-summary.json")).write_text(json.dumps(data, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(json.dumps({k:v for k,v in data.items() if k not in ("source","results")},ensure_ascii=False))
