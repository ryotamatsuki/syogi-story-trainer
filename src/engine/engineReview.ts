import { CandidateMove, GameReview, MoveReview, buildReview } from "../domain/review";
import { MoveRecord, initialState, moveToUsi, previewMove } from "../domain/shogi";
import {
  EngineSettings,
  engineLinesToCandidates,
  requestEngineAnalysis
} from "./engineClient";

export async function buildEngineReview(
  history: MoveRecord[],
  settings: EngineSettings,
  onProgress?: (done: number, total: number) => void,
  shouldCancel?: () => boolean,
  start = initialState()
): Promise<GameReview> {
  const base = buildReview(history, start);
  if (history.length === 0) return base;

  const scores = [...base.scores];
  const moves: MoveReview[] = [...base.moves];
  let cursor = start;
  const total = history.length + 1;

  for (let index = 0; index < history.length; index += 1) {
    if (shouldCancel?.()) {
      throw new Error("解析をキャンセルしました。");
    }
    const record = history[index];
    const movesBefore = history.slice(0, index).map((item) => item.usi);
    const result = await requestEngineAnalysis(
      movesBefore,
      settings,
      Math.max(250, Math.min(settings.moveTimeMs, 700)),
      Math.max(3, settings.multiPV),
      start.initialSfen
    );
    const candidates = engineLinesToCandidates(cursor, result).map((candidate) => ({
      label: candidate.label,
      usi: candidate.usi,
      score: candidate.scoreForMover ?? 0
    }));

    if (candidates.length > 0) {
      scores[index] = engineLinesToCandidates(cursor, result)[0].scoreBlack ?? scores[index];
      moves[index] = overlayEngineMoveReview(moves[index], record, candidates);
    }

    cursor = previewMove(cursor, record.move, record.color);
    onProgress?.(index + 1, total);
  }

  try {
    if (shouldCancel?.()) {
      throw new Error("解析をキャンセルしました。");
    }
    const finalResult = await requestEngineAnalysis(
      history.map((record) => record.usi),
      settings,
      Math.max(250, Math.min(settings.moveTimeMs, 700)),
      Math.max(3, settings.multiPV),
      start.initialSfen
    );
    const finalCandidates = engineLinesToCandidates(cursor, finalResult);
    if (finalCandidates[0]?.scoreBlack !== undefined) {
      scores[history.length] = finalCandidates[0].scoreBlack;
    }
    onProgress?.(total, total);
  } catch {
    onProgress?.(history.length, total);
  }

  const goodMoves = [...moves]
    .filter((review) => review.tags.includes("engine-good"))
    .slice(0, 3);
  const missedMoves = [...moves]
    .filter((review) => review.tags.includes("engine-missed"))
    .sort((a, b) => b.bestGap - a.bestGap)
    .slice(0, 3);

  return {
    ...base,
    moves,
    goodMoves: goodMoves.length > 0 ? goodMoves : base.goodMoves,
    missedMoves: missedMoves.length > 0 ? missedMoves : base.missedMoves,
    scores,
    trainingTarget: missedMoves[0] ?? base.trainingTarget,
    summary:
      missedMoves.length > 0
        ? "やねうら王の解析で、次に直すと伸びやすい手を見つけました。"
        : "やねうら王の解析では、大きく形勢を損ねた手は少なめでした。",
    parentSummary: `やねうら王MultiPVで${history.length}手を解析しました。候補手順位と評価差はエンジン出力を優先しています。`
  };
}

function overlayEngineMoveReview(
  base: MoveReview,
  record: MoveRecord,
  candidates: CandidateMove[]
): MoveReview {
  const actualUsi = moveToUsi(record.move);
  const actualIndex = candidates.findIndex((candidate) => candidate.usi === actualUsi);
  const actualRank = actualIndex >= 0 ? actualIndex + 1 : candidates.length + 1;
  const bestScore = candidates[0]?.score ?? 0;
  const actualScore = actualIndex >= 0 ? candidates[actualIndex].score : bestScore - 700;
  const bestGap = Math.max(0, Math.round(bestScore - actualScore));
  const classification = classifyEngineReview(actualRank, bestGap);
  const bestMove = candidates[0];

  return {
    ...base,
    actualRank,
    bestGap,
    bestMove,
    candidates: candidates.slice(0, 3),
    childLabel: classification.childLabel,
    parentLabel: classification.parentLabel,
    childComment: classification.childComment(record.label, bestMove),
    parentComment: classification.parentComment(record, bestGap, actualRank, bestMove),
    tags: classification.tags
  };
}

function classifyEngineReview(actualRank: number, bestGap: number) {
  if (bestGap >= 600 || actualRank >= 4) {
    return {
      childLabel: "大きな見直しポイント",
      parentLabel: "エンジン疑問手",
      tags: ["engine-missed"],
      childComment: (label: string, bestMove?: CandidateMove) =>
        bestMove
          ? `${label}も指せますが、ここは${bestMove.label}を先に見ると形勢を保ちやすい局面でした。`
          : `${label}は少し危ない手でした。次は王様と大事な駒の安全を先に確認しましょう。`,
      parentComment: (
        record: MoveRecord,
        gap: number,
        rank: number,
        bestMove?: CandidateMove
      ) =>
        `実戦手 ${record.label} (${record.usi})。MultiPV順位 ${rank}、最善との差 ${gap}。推奨候補は${bestMove ? ` ${bestMove.label} (${bestMove.usi})` : "未取得"}。`
    };
  }

  if (bestGap >= 250 || actualRank === 3) {
    return {
      childLabel: "もう一歩",
      parentLabel: "エンジン次善候補外",
      tags: ["engine-missed"],
      childComment: (label: string, bestMove?: CandidateMove) =>
        bestMove
          ? `${label}の前に、${bestMove.label}という候補もありました。似た局面で比べてみましょう。`
          : `${label}は悪くありませんが、もう少しよい手を探せる局面でした。`,
      parentComment: (
        record: MoveRecord,
        gap: number,
        rank: number,
        bestMove?: CandidateMove
      ) =>
        `実戦手 ${record.label} (${record.usi})。MultiPV順位 ${rank}、最善との差 ${gap}。比較候補は${bestMove ? ` ${bestMove.label} (${bestMove.usi})` : "未取得"}。`
    };
  }

  return {
    childLabel: actualRank === 1 ? "最善候補" : "よい手",
    parentLabel: actualRank === 1 ? "エンジン第一候補" : "自然な候補",
    tags: ["engine-good"],
    childComment: (label: string) =>
      `${label}はやねうら王の候補にも入る、よい流れの手でした。`,
    parentComment: (record: MoveRecord, gap: number, rank: number) =>
      `実戦手 ${record.label} (${record.usi})。MultiPV順位 ${rank}、最善との差 ${gap}。`
  };
}
