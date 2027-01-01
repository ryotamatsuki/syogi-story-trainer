import { useEffect, useRef } from "react";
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
  guideMove?: Move;
  focusSquares?: Square[];
  kingSafetySquares?: Square[];
  readOnly?: boolean;
  animateMove?: boolean;
  flipped?: boolean;
}

export function Board({
  state,
  selectedSquare,
  legalTargets,
  lastMove,
  onSquareClick, guideMove, focusSquares = [], kingSafetySquares = [], readOnly = false, animateMove = false, flipped = false
}: BoardProps) {
  const displayIndex = (index: number) => flipped ? 8 - index : index;
  const grid=useRef<HTMLDivElement>(null);
  const prev=useRef(state.history.length);
  useEffect(()=>{
    const before=prev.current;prev.current=state.history.length;
    if(!animateMove||state.history.length!==before+1||!lastMove||!grid.current||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const square=grid.current.querySelectorAll<HTMLButtonElement>(".square")[flipped ? 80 - (lastMove.to.y * 9 + lastMove.to.x) : lastMove.to.y * 9 + lastMove.to.x];
    const piece=square?.querySelector("span");
    if(!piece||!square)return;
    const rect=square.getBoundingClientRect(), dx=lastMove.from?(lastMove.from.x-lastMove.to.x)*rect.width:0,dy=lastMove.from?(lastMove.from.y-lastMove.to.y)*rect.height:0;
    if(typeof piece.animate==="function")piece.animate([{translate:`${flipped ? -dx : dx}px ${flipped ? -dy : dy}px`,opacity:lastMove.from?0.85:0.3},{translate:"0 0",opacity:1}],{duration:220,easing:"ease-out"});
  },[state.history.length,animateMove,lastMove,flipped]);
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
          <span key={x}>{9 - displayIndex(x)}</span>
        ))}
      </div>
      <div className="boardGrid" ref={grid}>
        {state.board.flatMap((row, rowIndex) =>
          row.map((_, columnIndex) => {
            const x = displayIndex(columnIndex);
            const y = displayIndex(rowIndex);
            const piece = state.board[y][x];
            const square = { x, y };
            const classes = [
              "square",
              isSelected(square) ? "selected" : "",
              isTarget(square) ? "target" : "",
              isLast(square) ? "last" : "",
              piece && piece.color === (flipped ? "black" : "white") ? "gotePiece" : "",
              lastMove?.to.x === x && lastMove.to.y === y ? "lastDestination" : "",
              kingSafetySquares.some(p=>p.x===x&&p.y===y)?"kingSafetyFocus":"",
              focusSquares.some(p=>p.x===x&&p.y===y)?"studyFocus":"",
              guideMove?.from?.x===x&&guideMove.from.y===y?"studyFrom":"",
              guideMove?.to.x===x&&guideMove.to.y===y?"studyTo":""
            ]
              .filter(Boolean)
              .join(" ");

            return (
              <button
                className={classes}
                key={`${x}-${y}`}
                onClick={() => onSquareClick(square)}
                aria-disabled={readOnly || undefined}
                tabIndex={readOnly ? -1 : undefined}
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
        {guideMove?.from&&<svg className="studyArrow" viewBox="0 0 9 9" aria-hidden="true">
          <defs><marker id="study-arrowhead" markerWidth="4" markerHeight="4" refX="2.7" refY="1.5" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L3 1.5 L0 3 Z" fill="#176b58"/></marker></defs>
          <line x1={displayIndex(guideMove.from.x)+.5} y1={displayIndex(guideMove.from.y)+.5} x2={displayIndex(guideMove.to.x)+.5} y2={displayIndex(guideMove.to.y)+.5} stroke="#176b58" strokeWidth=".12" strokeLinecap="round" markerEnd="url(#study-arrowhead)" opacity=".87"/>
        </svg>}
      </div>
      <div className="rankLabels">
        {"一二三四五六七八九".split("").map((rank, index) => (
          <span key={rank}>{"一二三四五六七八九"[displayIndex(index)]}</span>
        ))}
      </div>
    </div>
  );
}

export function isSameSquare(a: Square | null, b: Square): boolean {
  return Boolean(a && inBounds(b) && a.x === b.x && a.y === b.y);
}
