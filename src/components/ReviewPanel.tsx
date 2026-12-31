import { useEffect, useMemo, useRef, useState } from "react";
import { GameReview, MoveReview, ReviewTone, buildReview } from "../domain/review";
import { GameState, getGameStart } from "../domain/shogi";
import { detectStrategy, matchOpening, openingLines } from "../domain/openingBook";
import { progressKeys, readJson, writeJson } from "../domain/progress";
import { EngineSettings } from "../engine/engineClient";
import { buildEngineReview } from "../engine/engineReview";

interface ReviewPanelProps {
  state: GameState;
  engineSettings: EngineSettings;
}

export function ReviewPanel({ state, engineSettings }: ReviewPanelProps) {
  const [tone, setTone] = useState<ReviewTone>("child");
  const [engineReview, setEngineReview] = useState<GameReview | null>(null);
  const [engineBusy, setEngineBusy] = useState(false);
  const [engineProgress, setEngineProgress] = useState("");
  const [engineError, setEngineError] = useState("");
  const [longAnalysis, setLongAnalysis] = useState(false);
  const [jobLog, setJobLog] = useState<Array<{ id: string; label: string; status: string }>>([]);
  const cancelReviewRef = useRef(false);
  const localReview = useMemo(() => buildReview(state.history, getGameStart(state)), [state]);
  const review = engineReview ?? localReview;
  const openingMatch = useMemo(() => matchOpening(state.history), [state.history]);
  const strategy = useMemo(() => detectStrategy(state.history), [state.history]);

  useEffect(() => {
    setEngineReview(null);
    setEngineProgress("");
    setEngineError("");
  }, [state.history]);

  const runEngineReview = async () => {
    if (state.history.length === 0) {
      setEngineError("棋譜がまだないため、解析する手がありません。");
      return;
    }
    const jobId = `review-${Date.now()}`;
    cancelReviewRef.current = false;
    setJobLog((jobs) => [
      { id: jobId, label: longAnalysis ? "長時間レビュー解析" : "レビュー解析", status: "待機中" },
      ...jobs
    ]);
    setEngineBusy(true);
    setEngineError("");
    setEngineProgress("やねうら王で局面を解析しています。");
    try {
      const nextReview = await buildEngineReview(
        state.history,
        {
          ...engineSettings,
          moveTimeMs: longAnalysis
            ? Math.max(engineSettings.moveTimeMs, 3000)
            : engineSettings.moveTimeMs
        },
        (done, total) => {
          setEngineProgress(`${done}/${total} 局面を解析しました。`);
          setJobLog((jobs) =>
            jobs.map((job) =>
              job.id === jobId ? { ...job, status: `${done}/${total}` } : job
            )
          );
        },
        () => cancelReviewRef.current,
        getGameStart(state)
      );
      setEngineReview(nextReview);
      archiveReview(nextReview, state);
      updateWeaknesses(nextReview);
      setEngineProgress("やねうら王レビューに更新しました。");
      setJobLog((jobs) =>
        jobs.map((job) => (job.id === jobId ? { ...job, status: "完了" } : job))
      );
    } catch (error) {
      setEngineError(
        error instanceof Error
          ? error.message
          : `やねうら王レビューに失敗しました: ${String(error)}`
      );
      setJobLog((jobs) =>
        jobs.map((job) =>
          job.id === jobId
            ? { ...job, status: cancelReviewRef.current ? "キャンセル" : "失敗" }
            : job
        )
      );
    } finally {
      setEngineBusy(false);
    }
  };

  const cancelEngineReview = () => {
    cancelReviewRef.current = true;
    setEngineProgress("解析キャンセルを要求しました。現在の局面解析が終わり次第停止します。");
  };

  const sendTrainingTargetToTsume = () => {
    const target = review.trainingTarget;
    if (!target?.bestMove) {
      setEngineError("復習問題にできる候補手がありません。");
      return;
    }
    const current = readJson<Array<unknown>>(progressKeys.reviewTsume, []);
    const next = [
      {
        id: `review-${Date.now()}`,
        title: `${target.ply}手目の復習`,
        theme: target.parentLabel,
        difficulty: "実戦復習",
        description: target.parentComment,
        answer: target.bestMove.usi,
        hint: `候補手: ${target.bestMove.label}`,
        explain: target.childComment,
        historyBefore: state.history.slice(0, target.ply - 1)
      },
      ...current
    ].slice(0, 20);
    writeJson(progressKeys.reviewTsume, next);
    setEngineProgress("詰将棋道場の実戦復習に追加しました。");
  };

  return (
    <section className="panel reviewPanel">
      <div className="reviewHeader">
        <div>
          <div className="panelTitle">対局後レビュー</div>
          <p className="reviewSummary">
            {tone === "child" ? review.summary : review.parentSummary}
          </p>
        </div>
        <div className="segmented reviewToggle" aria-label="レビュー表示切替">
          <button
            className={tone === "child" ? "active" : ""}
            onClick={() => setTone("child")}
          >
            子ども
          </button>
          <button
            className={tone === "parent" ? "active" : ""}
            onClick={() => setTone("parent")}
          >
            親向け
          </button>
        </div>
      </div>

      <div className="reviewEngineActions">
        <label className="settingsCheckbox compactCheck">
          <input
            type="checkbox"
            checked={longAnalysis}
            onChange={(event) => setLongAnalysis(event.target.checked)}
          />
          長時間解析
        </label>
        <button
          className="ghostAction"
          onClick={runEngineReview}
          disabled={engineBusy || state.history.length === 0}
        >
          {engineBusy ? "解析中" : "やねうら王解析"}
        </button>
        <button className="ghostAction" onClick={cancelEngineReview} disabled={!engineBusy}>
          キャンセル
        </button>
        <button className="ghostAction" onClick={sendTrainingTargetToTsume}>
          復習問題化
        </button>
        {(engineProgress || engineError) && (
          <p className={engineError ? "engineError" : "muted"}>
            {engineError || engineProgress}
          </p>
        )}
      </div>

      <div className="reviewJobQueue">
        <strong>解析ジョブキュー</strong>
        {jobLog.length > 0 ? (
          jobLog.slice(0, 4).map((job) => (
            <span key={job.id}>{job.label}: {job.status}</span>
          ))
        ) : (
          <span>待機中のジョブはありません。</span>
        )}
      </div>

      <div className="openingBookPanel">
        <strong>定跡DB / 戦型判定</strong>
        <span>{strategy}</span>
        {openingMatch ? (
          <p>
            {openingMatch.line.name} {openingMatch.matchedMoves}手一致
            {openingMatch.nextMove ? ` / 次の目安 ${openingMatch.nextMove}` : ""}
          </p>
        ) : (
          <p>登録定跡との一致はまだありません。</p>
        )}
        <small>登録: {openingLines().map((line) => line.name).join(" / ")}</small>
      </div>

      <p className="muted">形勢グラフは端末内の簡易評価です。短時間のエンジン解析とは尺度が異なります。</p>
      <EvaluationLineGraph scores={review.scores} />

      {review.trainingTarget && (
        <article className="trainingTarget">
          <span>復習ポイント</span>
          <strong>
            {review.trainingTarget.ply}手目 {review.trainingTarget.label}
          </strong>
          <p>{commentFor(review.trainingTarget, tone)}</p>
        </article>
      )}

      <div className="reviewColumns">
        <ReviewList
          title="手の狙いを振り返る"
          empty="大きな好手はまだありません。"
          kind="good"
          moves={review.goodMoves}
          tone={tone}
        />
        <ReviewList
          title="別の一手と比べる"
          empty="大きく崩れた手は見つかりませんでした。"
          kind="missed"
          moves={review.missedMoves}
          tone={tone}
        />
      </div>

      {review.openingNotes.length > 0 && (
        <div className="openingNotes">
          <h3>序盤メモ</h3>
          {review.openingNotes.slice(0, 3).map((move) => (
            <p key={`opening-${move.ply}`}>
              {move.ply}手目: {move.openingNote}
            </p>
          ))}
        </div>
      )}

      {tone === "parent" && <MoveTable moves={review.moves} />}
    </section>
  );
}

function archiveReview(review: GameReview, state: GameState) {
  const current = readJson<Array<unknown>>(progressKeys.reviewArchive, []);
  writeJson(progressKeys.reviewArchive, [
    {
      savedAt: new Date().toISOString(),
      moves: state.history.length,
      summary: review.parentSummary,
      missed: review.missedMoves.map((move) => ({
        ply: move.ply,
        label: move.label,
        bestMove: move.bestMove
      }))
    },
    ...current
  ].slice(0, 20));
}

function updateWeaknesses(review: GameReview) {
  const current = readJson<Record<string, number>>(progressKeys.weaknesses, {});
  const next = { ...current };
  for (const move of review.missedMoves) {
    const key = move.openingNote ? "序盤定跡" : move.tags.includes("engine-missed") ? "読み比べ" : "候補の比較";
    next[key] = (next[key] ?? 0) + 1;
  }
  writeJson(progressKeys.weaknesses, next);
}

function ReviewList({
  title,
  empty,
  kind,
  moves,
  tone
}: {
  title: string;
  empty: string;
  kind: "good" | "missed";
  moves: MoveReview[];
  tone: ReviewTone;
}) {
  return (
    <div>
      <h3>{title}</h3>
      {moves.length > 0 ? (
        moves.map((move) => (
          <article className={`reviewItem ${kind}`} key={`${kind}-${move.ply}`}>
            <strong>
              {move.ply}手目 {move.label}
            </strong>
            <span>{tone === "child" ? move.childLabel : move.parentLabel}</span>
            <p>{commentFor(move, tone)}</p>
            {tone === "parent" && move.candidates.length > 0 && (
              <ol className="candidateMoves">
                {move.candidates.map((candidate) => (
                  <li key={`${move.ply}-${candidate.usi}`}>
                    {candidate.label} <code>{candidate.usi}</code>
                  </li>
                ))}
              </ol>
            )}
          </article>
        ))
      ) : (
        <p className="muted">{empty}</p>
      )}
    </div>
  );
}

function MoveTable({ moves }: { moves: MoveReview[] }) {
  if (moves.length === 0) {
    return <p className="muted">棋譜がまだありません。</p>;
  }

  return (
    <div className="moveReviewTableWrap">
      <h3>全手レビュー</h3>
      <table className="moveReviewTable">
        <thead>
          <tr>
            <th>手</th>
            <th>指し手</th>
            <th>分類</th>
            <th>候補順位</th>
            <th>最善との差</th>
            <th>推奨候補</th>
          </tr>
        </thead>
        <tbody>
          {moves.map((move) => (
            <tr key={`table-${move.ply}`}>
              <td>{move.ply}</td>
              <td>
                {move.color} {move.label}
              </td>
              <td>{move.parentLabel}</td>
              <td>{move.tags.includes("engine-unavailable")?"—":move.actualRank}</td>
              <td>{move.tags.includes("engine-unavailable")?"—":move.bestGap}</td>
              <td>
                {move.bestMove ? (
                  <>
                    {move.bestMove.label} <code>{move.bestMove.usi}</code>
                  </>
                ) : (
                  "-"
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EvaluationLineGraph({ scores }: { scores: number[] }) {
  const width = 640;
  const height = 190;
  const paddingX = 34;
  const paddingY = 24;
  const centerY = height / 2;
  const usableWidth = width - paddingX * 2;
  const usableHeight = height - paddingY * 2;
  const maxAbs = Math.max(500, ...scores.map((score) => Math.abs(score)));
  const scale = (usableHeight / 2) / maxAbs;
  const points = scores.map((score, index) => {
    const x =
      scores.length === 1
        ? paddingX
        : paddingX + (index / (scores.length - 1)) * usableWidth;
    const y = centerY - clamp(score, -maxAbs, maxAbs) * scale;
    return { x, y, score };
  });
  const pointText = points.map((point) => `${point.x},${point.y}`).join(" ");
  const currentScore = scores[scores.length - 1] ?? 0;
  const current = describeAdvantage(currentScore);

  return (
    <div className="lineGraphCard" aria-label="評価値推移">
      <div className="graphLegend">
        <span className="senteAdvantage">先手有利</span>
        <strong>{current.label}</strong>
        <span className="goteAdvantage">後手有利</span>
      </div>
      <svg
        className="scoreLineGraph"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`現在の形勢: ${current.label}`}
      >
        <rect x="0" y="0" width={width} height={height / 2} className="senteZone" />
        <rect x="0" y={height / 2} width={width} height={height / 2} className="goteZone" />
        <line x1={paddingX} x2={width - paddingX} y1={centerY} y2={centerY} className="zeroLine" />
        <line x1={paddingX} x2={paddingX} y1={paddingY} y2={height - paddingY} className="graphAxis" />
        <line x1={paddingX} x2={width - paddingX} y1={paddingY} y2={paddingY} className="graphGuide" />
        <line x1={paddingX} x2={width - paddingX} y1={height - paddingY} y2={height - paddingY} className="graphGuide" />
        <polyline points={pointText} className="scoreLine" />
        {points.map((point, index) => (
          <circle
            key={`${index}-${point.score}`}
            cx={point.x}
            cy={point.y}
            r={index === points.length - 1 ? 5.5 : 4}
            className={point.score >= 0 ? "sentePoint" : "gotePoint"}
          >
            <title>{`${index}手目: ${formatScore(point.score)}`}</title>
          </circle>
        ))}
        <text x={paddingX + 6} y={centerY - 8} className="zeroLabel">
          互角
        </text>
        <text x={width - paddingX - 76} y={paddingY + 16} className="senteGraphLabel">
          先手 +
        </text>
        <text x={width - paddingX - 76} y={height - paddingY - 8} className="goteGraphLabel">
          後手 +
        </text>
      </svg>
      <div className={`advantageReadout ${current.side}`}>
        <span>{formatScore(currentScore)}</span>
        <strong>{current.description}</strong>
      </div>
    </div>
  );
}

function commentFor(move: MoveReview, tone: ReviewTone): string {
  return tone === "child" ? move.childComment : move.parentComment;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatScore(score: number): string {
  if (score === 0) return "±0";
  return score > 0 ? `先手 +${score}` : `後手 +${Math.abs(score)}`;
}

function describeAdvantage(score: number) {
  const abs = Math.abs(score);
  const side = score > 0 ? "sente" : score < 0 ? "gote" : "even";
  const owner = score > 0 ? "先手" : score < 0 ? "後手" : "";
  if (abs < 150) {
    return {
      side,
      label: "互角",
      description: "中央付近で、まだ形勢はほぼ互角です。"
    };
  }
  if (abs < 500) {
    return {
      side,
      label: `${owner}少し有利`,
      description: `${owner}が少し指しやすい流れです。`
    };
  }
  if (abs < 1000) {
    return {
      side,
      label: `${owner}有利`,
      description: `${owner}がはっきり指しやすくなっています。`
    };
  }
  return {
    side,
    label: `${owner}大きく有利`,
    description: `${owner}にかなり流れが傾いています。`
  };
}
