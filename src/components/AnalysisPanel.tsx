import { useEffect, useMemo, useState } from "react";
import { Board } from "./Board";
import { PieceStand } from "./PieceStand";
import {
  analyzePosition,
  scoreLabel,
  scoreText
} from "../domain/analysis";
import {
  GameState,
  Move,
  applyMove,
  colorLabels,
  describeMove,
  getGameStart,
  moveToUsi,
  replay
} from "../domain/shogi";
import {
  EngineAnalysisCandidate,
  EngineSettings,
  engineLinesToCandidates,
  requestEngineAnalysis
} from "../engine/engineClient";

interface AnalysisPanelProps {
  state: GameState;
  onImportGame: () => void;
  engineSettings: EngineSettings;
  onUpdateMoveComment: (ply: number, comment: string) => void;
}

interface VariationStep {
  color: string;
  label: string;
  usi: string;
}

export function AnalysisPanel({
  state,
  onImportGame,
  engineSettings,
  onUpdateMoveComment
}: AnalysisPanelProps) {
  const [ply, setPly] = useState(state.history.length);
  const [variationMoves, setVariationMoves] = useState<Move[]>([]);
  const [engineCandidates, setEngineCandidates] = useState<
    EngineAnalysisCandidate[]
  >([]);
  const [engineBusy, setEngineBusy] = useState(false);
  const [engineMessage, setEngineMessage] = useState("");

  useEffect(() => {
    setPly(state.history.length);
    setVariationMoves([]);
    setEngineCandidates([]);
    setEngineMessage("");
  }, [state.history.length]);

  const baseState = useMemo(
    () => replay(state.history.slice(0, ply), getGameStart(state)),
    [ply, state]
  );

  const variation = useMemo(() => {
    let cursor = baseState;
    const steps: VariationStep[] = [];

    for (const move of variationMoves) {
      const color = cursor.turn;
      steps.push({
        color: colorLabels[color],
        label: describeMove(cursor, move),
        usi: moveToUsi(move)
      });
      cursor = applyMove(cursor, move);
    }

    return { state: cursor, steps };
  }, [baseState, variationMoves]);

  const analysis = useMemo(
    () => analyzePosition(variation.state, 7),
    [variation.state]
  );

  useEffect(() => {
    setEngineCandidates([]);
    setEngineMessage("");
  }, [ply, variationMoves.length]);

  const currentRecord = ply > 0 ? state.history[ply - 1] : undefined;
  const latestVariationStep = variation.steps[variation.steps.length - 1];
  const lastMove =
    variationMoves[variationMoves.length - 1] ?? currentRecord?.move;

  const movePly = (nextPly: number) => {
    setPly(Math.max(0, Math.min(state.history.length, nextPly)));
    setVariationMoves([]);
  };

  const analyzeWithEngine = async () => {
    const moves = [
      ...state.history.slice(0, ply).map((record) => record.usi),
      ...variation.steps.map((step) => step.usi)
    ];
    setEngineBusy(true);
    setEngineMessage("やねうら王で候補手を読んでいます。");
    try {
      const result = await requestEngineAnalysis(
        moves,
        engineSettings,
        Math.max(300, Math.min(engineSettings.moveTimeMs, 1200)),
        Math.max(3, engineSettings.multiPV),
        state.initialSfen
      );
      const candidates = engineLinesToCandidates(variation.state, result);
      setEngineCandidates(candidates);
      setEngineMessage(
        result.source === "usi"
          ? `MultiPV ${candidates.length}候補を取得しました。`
          : (result.message ?? "やねうら王解析を使えませんでした。")
      );
    } catch (error) {
      setEngineCandidates([]);
      setEngineMessage(
        error instanceof Error
          ? error.message
          : `やねうら王解析に失敗しました: ${String(error)}`
      );
    } finally {
      setEngineBusy(false);
    }
  };

  const saveVariation = () => {
    if (variation.steps.length === 0) {
      setEngineMessage("保存できる変化手順がありません。");
      return;
    }
    const key = "syogi-story-trainer.saved-variations";
    const saved = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown[];
    const next = [
      {
        savedAt: new Date().toISOString(),
        basePly: ply,
        baseMove: currentRecord?.label ?? "開始局面",
        line: variation.steps
      },
      ...saved
    ].slice(0, 30);
    localStorage.setItem(key, JSON.stringify(next, null, 2));
    setEngineMessage("変化手順を保存しました。");
  };

  return (
    <section className="analysisLayout">
      <div className="analysisBoardColumn">
        <PieceStand
          state={variation.state}
          color="white"
          active={false}
          selectedDrop={null}
          onSelectDrop={() => undefined}
        />
        <Board
          state={variation.state}
          selectedSquare={null}
          legalTargets={analysis.candidates.map((candidate) => candidate.move)}
          lastMove={lastMove}
          onSquareClick={() => undefined}
        />
        <PieceStand
          state={variation.state}
          color="black"
          active={false}
          selectedDrop={null}
          onSelectDrop={() => undefined}
        />
      </div>

      <aside className="panel analysisSide">
        <div className="analysisHeader">
          <div>
            <div className="panelTitle">検討モード</div>
            <p className="muted">
              {ply}手目 / {state.history.length}手
            </p>
          </div>
          <div className="analysisHeaderActions">
            <button className="ghostAction" onClick={onImportGame}>
              棋譜読込
            </button>
            <div className={`analysisScore ${analysis.currentScore >= 0 ? "sente" : "gote"}`}>
              <span>{scoreText(analysis.currentScore)}</span>
              <strong>{analysis.currentLabel}</strong>
            </div>
          </div>
        </div>

        <div className="analysisControls" aria-label="手数移動">
          <button onClick={() => movePly(0)} disabled={ply === 0}>
            最初
          </button>
          <button onClick={() => movePly(ply - 1)} disabled={ply === 0}>
            前
          </button>
          <input
            type="range"
            min="0"
            max={state.history.length}
            value={ply}
            onChange={(event) => movePly(Number(event.target.value))}
            aria-label="手数"
          />
          <button
            onClick={() => movePly(ply + 1)}
            disabled={ply === state.history.length}
          >
            次
          </button>
          <button
            onClick={() => movePly(state.history.length)}
            disabled={ply === state.history.length}
          >
            最新
          </button>
        </div>

        <div className="analysisPosition">
          <span>手番</span>
          <strong>{colorLabels[variation.state.turn]}</strong>
          <span>局面</span>
          <strong>{latestVariationStep?.label ?? currentRecord?.label ?? "開始局面"}</strong>
          <span>合法手</span>
          <strong>{analysis.legalMoveCount}手</strong>
          {analysis.inCheck && <strong className="checkNotice">王手</strong>}
        </div>

        <div className="analysisSection">
          <h3>棋譜コメント</h3>
          <textarea
            className="moveCommentInput"
            value={currentRecord?.comment ?? ""}
            onChange={(event) => onUpdateMoveComment(ply, event.target.value)}
            disabled={!currentRecord}
            rows={4}
            placeholder="この局面の気づきや読み筋を保存できます。KIF/CSA/JSON書き出しにも反映されます。"
          />
        </div>

        <div className="analysisSection">
          <div className="sectionTitleRow">
            <h3>やねうら王MultiPV</h3>
            <button
              className="ghostAction"
              onClick={analyzeWithEngine}
              disabled={engineBusy}
            >
              {engineBusy ? "解析中" : "解析"}
            </button>
          </div>
          {engineMessage && <p className="muted">{engineMessage}</p>}
          <div className="analysisCandidateList">
            {engineCandidates.map((candidate) => (
              <button
                className="analysisCandidate engineCandidate"
                key={`engine-${candidate.multipv}-${candidate.usi}`}
                onClick={() =>
                  setVariationMoves((moves) => [...moves, candidate.move])
                }
              >
                <span className="candidateRank">{candidate.multipv}</span>
                <span>
                  <strong>{candidate.label}</strong>
                  <code>{candidate.usi}</code>
                </span>
                <span className="candidateMeta">
                  {candidate.scoreText}
                  {candidate.depth !== undefined && (
                    <small>depth {candidate.depth}</small>
                  )}
                  {candidate.pv.length > 1 && (
                    <small>{candidate.pv.slice(0, 5).join(" ")}</small>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="analysisSection">
          <h3>候補手</h3>
          <div className="analysisCandidateList">
            {analysis.candidates.length > 0 ? (
              analysis.candidates.map((candidate, index) => (
                <button
                  className="analysisCandidate"
                  key={`${candidate.usi}-${index}`}
                  onClick={() =>
                    setVariationMoves((moves) => [...moves, candidate.move])
                  }
                >
                  <span className="candidateRank">{index + 1}</span>
                  <span>
                    <strong>{candidate.label}</strong>
                    <code>{candidate.usi}</code>
                  </span>
                  <span className="candidateMeta">
                    {scoreLabel(candidate.scoreAfter)}
                    {candidate.tags.length > 0 && (
                      <small>{candidate.tags.join(" / ")}</small>
                    )}
                  </span>
                </button>
              ))
            ) : (
              <p className="muted">候補手がありません。</p>
            )}
          </div>
        </div>

        <div className="analysisSection">
          <div className="sectionTitleRow">
            <h3>変化手順</h3>
            <button
              className="ghostAction"
              onClick={() => setVariationMoves([])}
              disabled={variationMoves.length === 0}
            >
              クリア
            </button>
            <button
              className="ghostAction"
              onClick={saveVariation}
              disabled={variationMoves.length === 0}
            >
              保存
            </button>
          </div>
          {variation.steps.length > 0 ? (
            <ol className="variationLine">
              {variation.steps.map((step, index) => (
                <li key={`${step.usi}-${index}`}>
                  <span>{step.color}</span>
                  <strong>{step.label}</strong>
                  <code>{step.usi}</code>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">実戦譜の局面を表示しています。</p>
          )}
        </div>
      </aside>
    </section>
  );
}
