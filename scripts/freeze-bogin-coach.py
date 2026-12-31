"""Small original partial boards. Expected labels are manual, not classifier output."""
import json
from pathlib import Path
import shogi

groups = {
    # Local loss, no immediate direct recapture. The position's value is unknown.
    "loss":[
        ("5iK 1ak 4gS 3ep","4g3f","3e3f"),
        ("5iK 1ak 8hR 7dr","8h7h","7d7h+"),
        ("5iK 1ak 6hB 3es","6h4f","3e4f"),
        ("5iK 1ak 2gG 2ep","2g2f","2e2f"),
        ("5iK 1ak 7gN 6dl","7g6e","6d6e"),
        ("5iK 1ak 9gP 6fS 6ep","9g9f","6e6f"),
    ],
    # Capture with a direct recapture or a material exchange. Do not infer intent.
    "exchange":[
        ("5iK 1ak 2eP 2cp 2hR","2e2d","2c2d"),
        ("5iK 1ak 7gS 6fp 6br","7g6f","6b6f"),
        ("5iK 1ak 8hB 3cb 2bs","8h3c+","2b3c"),
        ("5iK 1ak 4fG 4dp 3fS","4f4e","4d4e"),
        ("5iK 1ak 6gN 5dp 5hR","6g5e","5d5e"),
        ("5iK 1ak 2dS 2cp 3bg 2hR","2d2c+","3b2c"),
    ],
    "check":[
        ("5iK 5ak 3dR","3d5d","5a4a"),
        ("5iK 5ak 4dB","4d3c","5a6a"),
        ("5iK 1ak 2cS","2c2b","1a2b"),
        ("5iK 8ak 8cP","8c8b+","8a8b"),
        ("5iK 6ak 6eN","6e5c","6a5a"),
        ("5iK 4ak 9gP 9br","9g9f","9b5b"),
    ],
    "mate":[
        ("5iK 1ak 2cG 1cS","2c2b","-"),
        ("5iK 9ak 8cG 9cS","8c8b","-"),
        ("5iK 5ak 7bG 3bG 5cG R","R*5b","-"),
        ("5iK 1ak 1cS G","G*1b","-"),
        ("5iK 9ak 9cS G","G*9b","-"),
        ("5iK 3ak 5bG 1bG 3cG R","R*3b","-"),
    ],
    "defense":[
        ("5iK 1ak 5ar","5i4i","1a1b"),
        ("5iK 1ak 5ar G","G*5h","1a1b"),
        ("5iK 1ak 9eb","5i6i","1a1b"),
        ("5iK 1ak 5hp 4iG","4i5h","1a1b"),
        ("5iK 1ak 4gn","5i6h","1a1b"),
        ("5iK 1ak 2gR 2fp","2g4g","1a1b"),
    ],
    "defer":[
        ("5iK 1ak 2gP 8cp","2g2f","8c8d"),
        ("5iK 1ak 7gP 3cp","7g7f","3c3d"),
        ("5iK 1ak 5gS 6ap","5g4f","1a1b"),
        ("5iK 1ak 6iG 2cp","6i7h","-"),
        ("5iK 1ak 8hR 9cp","8h6h","9c9d"),
        ("5iK 1ak 4hG 1cp","4h5h","1c1d"),
    ]
}
rows=[]
for label, group in groups.items():
    for n,(placement,move,reply) in enumerate(group,1):
        name=f"{label}-{n}"
        board=shogi.Board("9/9/9/9/9/9/9/9/9 b - 1")
        for item in placement.split():
            if len(item)==1:
                board.add_piece_into_hand(shogi.Piece.from_symbol(item).piece_type,shogi.BLACK)
            else:
                board.set_piece_at(shogi.SQUARE_NAMES.index(item[:2]),shogi.Piece.from_symbol(item[2:]))
        sfen=board.sfen()
        board=shogi.Board(sfen)
        assert not board.is_attacked_by(shogi.BLACK,board.king_squares[shogi.WHITE]),name
        for usi in [move,reply]:
            if usi=="-":
                continue
            assert shogi.Move.from_usi(usi) in board.legal_moves,(name,usi,sfen)
            board.push_usi(usi)
        assert board.is_checkmate()==(label=="mate"),(name,board.sfen())
        rows.append(dict(id=name,sfen=sfen,move=move,reply=reply if reply!="-" else None,expected=label))
assert len(set(row["sfen"] for row in rows))==len(rows)
Path("docs/bogin/evidence/rc2/coach-fixed.json").write_text(json.dumps(rows,indent=2)+"\n",encoding="utf-8")
print("Prelabelled and checked legal:",len(rows))
