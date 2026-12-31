import {
  GameState,
  Move,
  Square,
  colorLabels,
  inBounds,
  pieceText,
  squareLabel
} from "../domain/shogi";

interface BoardProps {
  state: GameState;
  selectedSquare: Square | null;
  legalTargets: Move[];
  lastMove?: Move;
  onSquareClick: (square: Square) => void;
}

export function Board({
  state,
  selectedSquare,
  legalTargets,
  lastMove,
  onSquareClick
}: BoardProps) {
  const isTarget = (square: Square) =>
    legalTargets.some((move) => move.to.x === square.x && move.to.y === square.y);
  const isSelected = (square: Square) =>
    selectedSquare?.x === square.x && selectedSquare.y === square.y;
  const isLast = (square: Square) =>
    lastMove &&
    ((lastMove.from?.x === square.x && lastMove.from.y === square.y) ||
      (lastMove.to.x === square.x && lastMove.to.y === square.y));

  return (
    <div className="boardWrap" aria-label="将棋盤">
      <div className="fileLabels">
        {Array.from({ length: 9 }, (_, x) => (
          <span key={x}>{9 - x}</span>
        ))}
      </div>
      <div className="boardGrid">
        {state.board.flatMap((row, y) =>
          row.map((piece, x) => {
            const square = { x, y };
            const classes = [
              "square",
              isSelected(square) ? "selected" : "",
              isTarget(square) ? "target" : "",
              isLast(square) ? "last" : "",
              piece?.color === "white" ? "gotePiece" : ""
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <button
                className={classes}
                key={`${x}-${y}`}
                onClick={() => onSquareClick(square)}
                aria-label={`${squareLabel(square)} ${piece ? `${colorLabels[piece.color]} ${pieceText(piece)}` : "空き"}`}
              >
                {piece && (
                  <span className={piece.promoted ? "promoted" : ""}>
                    {pieceText(piece)}
                  </span>
                )}
                {isTarget(square) && !piece && <span className="moveDot" />}
              </button>
            );
          })
        )}
      </div>
      <div className="rankLabels">
        {"一二三四五六七八九".split("").map((rank) => (
          <span key={rank}>{rank}</span>
        ))}
      </div>
    </div>
  );
}

export function isSameSquare(a: Square | null, b: Square): boolean {
  return Boolean(a && inBounds(b) && a.x === b.x && a.y === b.y);
}
