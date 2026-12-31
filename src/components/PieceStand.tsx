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
  onSelectDrop: (kind: PieceKind) => void;
}

export function PieceStand({
  state,
  color,
  selectedDrop,
  active,
  onSelectDrop
}: PieceStandProps) {
  return (
    <section className={`stand ${color === "white" ? "standTop" : ""}`}>
      <div className="standHeader">
        <span>{colorLabels[color]} 駒台</span>
        {active && <span className="turnPill">手番</span>}
      </div>
      <div className="handGrid">
        {order.map((kind) => {
          const count = state.hands[color][kind] ?? 0;
          return (
            <button
              key={kind}
              className={`handPiece ${selectedDrop === kind && active ? "selected" : ""}`}
              disabled={!active || count <= 0}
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
