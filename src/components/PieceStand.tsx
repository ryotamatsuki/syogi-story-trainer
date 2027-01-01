import {
  Color,
  GameState,
  PieceKind,
  colorLabels,
  pieceLabels
} from "../domain/shogi";

const order: PieceKind[] = ["R", "B", "G", "S", "N", "L", "P"];

interface PieceStandProps {
  state: GameState;
  color: Color;
  selectedDrop: PieceKind | null;
  active: boolean;
  compact?: boolean;
  label?: string;
  turnLabel?: string;
  onSelectDrop: (kind: PieceKind) => void;
}

export function PieceStand({
  state,
  color,
  selectedDrop,
  active,
  compact = false,
  label = colorLabels[color],
  turnLabel = "手番",
  onSelectDrop
}: PieceStandProps) {
  const pieces = compact ? order.filter(kind => (state.hands[color][kind] ?? 0) > 0) : order;
  return (
    <section className={`stand ${!compact && color === "white" ? "standTop" : ""}${compact ? " compactStand" : ""}`}>
      <div className="standHeader">
        <span>{label} {compact ? "持ち駒" : "駒台"}</span>
        {(compact ? state.turn === color && !state.result : active) && <span className="turnPill">{turnLabel}</span>}
      </div>
      <div className="handGrid">
        {pieces.length === 0 && <span className="emptyHand">持ち駒なし</span>}
        {pieces.map((kind) => {
          const count = state.hands[color][kind] ?? 0;
          return (
            <button
              key={kind}
              className={`handPiece ${selectedDrop === kind && active ? "selected" : ""}`}
              disabled={!active || count <= 0}
              aria-pressed={active && selectedDrop === kind}
              onClick={() => onSelectDrop(kind)}
            >
              <span>{pieceLabels[kind]}</span>
              <strong>{count}</strong>
            </button>
          );
        })}
      </div>
    </section>
  );
}
