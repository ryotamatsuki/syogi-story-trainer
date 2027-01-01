"""Build predeclared samples from the published games, without running a search."""
import collections
import json
from pathlib import Path
import random

import shogi

root = Path("docs/bogin/evidence")
read = lambda name: [json.loads(line) for line in (root / f"{name}-r3.jsonl").read_text(encoding="utf-8").splitlines()]
games = read("difficulty")
key = lambda sfen: " ".join(sfen.split()[:3])
used = {key(row["sfen"]) for row in read("opponents")}
starts = {g["start"]: g["initial"] for g in games}
assert len(starts) == 18
difficulty = [{"start": name, "sfen": sfen, "pairs": ["intro/easy","easy/normal","intro/normal"]} for name,sfen in starts.items()]
used.update(key(s) for s in starts.values())
# One later start per original opening, from a game with both search engines.
# No selection on win/loss or evaluation. Always swap sides.
for i, g in enumerate(games):
    if g["difficulty"] != "easy" or g["assigned"] != "black":
        continue
    b = shogi.Board(g["initial"])
    for turn in g["log"][:26]:
        b.push_usi(turn["usi"])
    assert key(b.sfen()) not in used and not b.is_game_over()
    used.add(key(b.sfen()))
    difficulty.append({"start":g["start"]+"+26", "game":i, "sfen":b.sfen(), "pairs":["easy/normal"]})
assert len(difficulty)==36

def targets(board, color):
    position = shogi.Board(board.sfen())
    position.turn = color
    return {m.to_square for m in position.legal_moves if position.piece_at(m.to_square)}

def attack_choices(board):
    # Diagnostic only: count different potential threats for White. No engine,
    # root ordering or score window is used in sampling.
    before = targets(board, shogi.WHITE)
    new = set()
    for m in board.legal_moves:
        if board.piece_at(m.to_square):
            continue
        board.push(m)
        if not board.is_check():
            new |= targets(board, shogi.WHITE) - before
        board.pop()
        if len(new) >= 2:
            return True
    return False

rng = random.Random(20270101)
sample = []
n_by_group = collections.Counter()
# Disjoint games for tuning and evaluation. One position per game.
for stage, indices, size in [("tune",range(24),8),("test",range(24,108),20)]:
    pool = list(indices)
    rng.shuffle(pool)
    for style in ["defense","attack"]:
        for i in pool.copy():
            game=games[i]
            b=shogi.Board(game["initial"])
            opportunities=[]
            for n, turn in enumerate(game["log"],1):
                b.push_usi(turn["usi"])
                if n<7 or b.turn!=shogi.WHITE or b.is_check() or key(b.sfen()) in used:
                    continue
                risks=targets(b,shogi.BLACK)
                if style=="defense" and not risks:
                    continue
                if style=="attack" and (any(b.piece_at(r).piece_type!=shogi.PAWN for r in risks) or not attack_choices(b)):
                    continue
                opportunities.append((n,b.sfen(),sorted(shogi.SQUARE_NAMES[x] for x in risks)))
            if opportunities:
                n, sfen, risks = rng.choice(opportunities)
                pool.remove(i)
                used.add(key(sfen))
                sample.append({"stage":stage,"style":style,"game":i,"ply":n,"sfen":sfen,"threatened":risks})
                n_by_group[stage,style]+=1
                if n_by_group[stage,style]==size:
                    break
        assert n_by_group[stage,style]==size,n_by_group

for name,rows in [("profiles",sample),("matches",difficulty)]:
    (root/"rc2"/f"{name}-fixed.json").write_text(json.dumps(rows,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(n_by_group, "matches",sum(2*len(item["pairs"]) for item in difficulty))
