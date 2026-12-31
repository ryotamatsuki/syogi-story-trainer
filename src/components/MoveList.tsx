import { GameState } from "../domain/shogi";

interface MoveListProps {
  state: GameState;
}

export function MoveList({ state }: MoveListProps) {
  return (
    <section className="panel moveListPanel">
      <div className="panelTitle">棋譜</div>
      <ol className="moveList">
        {state.history.map((record, index) => (
          <li key={`${record.usi}-${index}`}>
            <span className="ply">{index + 1}</span>
            <span>{record.label}</span>
            <code>{record.usi}</code>
          </li>
        ))}
      </ol>
      {state.history.length === 0 && (
        <p className="muted">初手を指すと、ここに棋譜が残ります。</p>
      )}
    </section>
  );
}
