import { comparisonScores } from "../domain/boginCoach";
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

  // Keep the chart on a single local scale and the engine comparisons in the table.
  const moves: MoveReview[] = [...base.moves];
  let cursor = start;
  const total = history.length;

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
    const pair = comparisonScores(result,record.usi);
    const candidates = engineLinesToCandidates(cursor, result).filter(c=>
      pair && c.depth===pair.depth && Number.isFinite(c.scoreForMover) && c.mate===undefined &&
      ![...(result.info??[])].reverse().find(l=>(l.multipv??1)===c.multipv && l.pv?.length)?.bound
    ).map(c=>({label:c.label,usi:c.usi,score:c.scoreForMover!,rank:c.multipv}));
    if (pair && candidates[0]?.usi===result.bestmove && candidates.some(c=>c.usi===record.usi)) {
      moves[index] = overlayEngineMoveReview(moves[index], record, candidates);
    } else {
      moves[index] = {...moves[index], tags:["engine-unavailable"], candidates:[],bestMove:undefined,
        childLabel:"判断保留",parentLabel:"比較値なし",childComment:"本譜で相手の応手を見直そう。",
        parentComment:"同じ深さの確定した比較値がありません。"};
    }
    cursor = previewMove(cursor, record.move, record.color);
    onProgress?.(index + 1, total);
  }

  if (shouldCancel?.()) throw new Error("解析をキャンセルしました。");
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
    goodMoves,
    missedMoves,
    openingNotes:moves.filter(m=>m.openingNote),
    trainingTarget: missedMoves[0],
    summary:
      missedMoves.length > 0
        ? "やねうら王の解析で、次に直すと伸びやすい手を見つけました。"
        : "比較できた手だけを表示します。気になる場面は本譜で確認しよう。",
    parentSummary: `やねうら王の比較値あり ${moves.filter(m=>!m.tags.includes("engine-unavailable")).length}/${history.length}手。候補外や未確定の手は判断を保留しました。`
  };
}

function overlayEngineMoveReview(
  base: MoveReview,
  record: MoveRecord,
  candidates: (CandidateMove & {rank:number})[]
): MoveReview {
  const actualUsi = moveToUsi(record.move);
  const actualIndex = candidates.findIndex((candidate) => candidate.usi === actualUsi);
  const actualRank = candidates[actualIndex].rank;
  const bestScore = candidates[0].score;
  const actualScore = candidates[actualIndex].score;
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
  if (bestGap >= 600) {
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

  if (bestGap >= 250) {
    return {
      childLabel: "もう一歩",
      parentLabel: "比較候補あり",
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
