import { Move, colorLabels, squareLabel } from "../domain/shogi";

interface PromotionDialogProps {
  moves: Move[];
  turnLabel: keyof typeof colorLabels;
  piece: string;
  onChoose: (move: Move) => void;
  onCancel: () => void;
}

export function PromotionDialog({
  moves,
  turnLabel,
  piece,
  onChoose,
  onCancel
}: PromotionDialogProps) {
  const promote = moves.find((move) => move.promote);
  const keep = moves.find((move) => !move.promote);

  return (
    <div className="modalShade" role="dialog" aria-modal="true">
      <div className="modal">
        <h2>成りますか？</h2>
        <p>
          {colorLabels[turnLabel]}の{piece}を{moves[0] ? squareLabel(moves[0].to) : ""}で成るか選んでください。
        </p>
        <div className="modalActions">
          {promote && <button onClick={() => onChoose(promote)}>成る</button>}
          {keep && <button onClick={() => onChoose(keep)}>成らない</button>}
          <button className="ghost" onClick={onCancel}>
            戻る
          </button>
        </div>
      </div>
    </div>
  );
}
