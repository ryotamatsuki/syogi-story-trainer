import {
  Color,
  GameState,
  Move,
  MoveRecord,
  colorLabels,
  describeMove,
  generateLegalMoves,
  initialState,
  isInCheck,
  materialScore,
  moveToUsi,
  otherColor,
  previewMove
} from "./shogi";
import { detectStrategy, openingNoteForMove } from "./openingBook";

export type ReviewTone = "child" | "parent";

export interface CandidateMove {
  label: string;
  usi: string;
  score: number;
}

export interface MoveReview {
  ply: number;
  label: string;
  color: string;
  colorKey: Color;
  scoreBefore: number;
  scoreAfter: number;
  deltaForMover: number;
  bestGap: number;
  actualRank: number;
  childLabel: string;
  parentLabel: string;
  childComment: string;
  parentComment: string;
  bestMove?: CandidateMove;
  candidates: CandidateMove[];
  openingNote?: string;
  tags: string[];
}

export interface GameReview {
  moves: MoveReview[];
  goodMoves: MoveReview[];
  missedMoves: MoveReview[];
  scores: number[];
  summary: string;
  parentSummary: string;
  openingNotes: MoveReview[];
  trainingTarget?: MoveReview;
}

export function buildReview(history: MoveRecord[], start = initialState()): GameReview {
  let cursor: GameState = start;
  const reviews: MoveReview[] = [];
  const scores: number[] = [evaluatePosition(cursor)];

  history.forEach((record, index) => {
    const before = cursor;
    const beforeEval = evaluatePosition(before);
    const candidates = buildCandidates(before, record.color);
    const actualUsi = record.usi;
    const actualCandidate = candidates.find((candidate) => candidate.usi === actualUsi);
    const actualRank = actualCandidate
      ? candidates.findIndex((candidate) => candidate.usi === actualUsi) + 1
      : candidates.length + 1;

    const next = previewMove(before, record.move, record.color);
    const afterEval = evaluatePosition(next);
    const deltaForMover =
      record.color === "black" ? afterEval - beforeEval : beforeEval - afterEval;
    const bestScore = candidates[0]?.score ?? 0;
    const actualScore =
      actualCandidate?.score ?? evaluateAfterMove(before, record.move, record.color);
    const bestGap = Math.max(0, bestScore - actualScore);
    const openingNote = openingNoteForMove(history, index + 1);

    const classification = classifyMove({
      deltaForMover,
      bestGap,
      actualRank,
      captured: record.captured !== undefined,
      promoted: Boolean(record.move.promote),
      gaveCheck: isInCheck(next, otherColor(record.color))
    });

    reviews.push({
      ply: index + 1,
      label: record.label,
      color: colorLabels[record.color],
      colorKey: record.color,
      scoreBefore: beforeEval,
      scoreAfter: afterEval,
      deltaForMover,
      bestGap,
      actualRank,
      childLabel: classification.childLabel,
      parentLabel: classification.parentLabel,
      childComment: makeChildComment(record, classification.childLabel, bestGap, candidates[0]),
      parentComment: makeParentComment(record, deltaForMover, bestGap, actualRank, candidates[0]),
      bestMove: candidates[0],
      candidates: candidates.slice(0, 3),
      openingNote,
      tags: classification.tags
    });

    scores.push(afterEval);
    cursor = next;
  });

  const goodMoves = [...reviews]
    .filter((review) => review.tags.includes("good"))
    .sort((a, b) => b.deltaForMover - a.deltaForMover || a.actualRank - b.actualRank)
    .slice(0, 3);

  const missedMoves = [...reviews]
    .filter((review) => review.tags.includes("missed"))
    .sort((a, b) => b.bestGap - a.bestGap || a.deltaForMover - b.deltaForMover)
    .slice(0, 3);

  const openingNotes = reviews.filter((review) => review.openingNote);
  const trainingTarget = missedMoves[0] ?? openingNotes[0] ?? undefined;

  return {
    moves: reviews,
    goodMoves,
    missedMoves,
    scores,
    openingNotes,
    trainingTarget,
    summary: makeSummary(reviews, missedMoves, openingNotes),
    parentSummary: `${makeParentSummary(reviews, missedMoves, openingNotes)} 戦型判定: ${detectStrategy(history)}。`
  };
}

function buildCandidates(state: GameState, color: Color): CandidateMove[] {
  return generateLegalMoves(state, color)
    .map((move) => ({
      label: describeMove({ ...state, turn: color }, move),
      usi: moveToUsi(move),
      score: evaluateAfterMove(state, move, color)
    }))
    .sort((a, b) => b.score - a.score);
}

function evaluateAfterMove(state: GameState, move: Move, color: Color): number {
  try {
    const next = previewMove({ ...state, turn: color }, move, color);
    const blackPerspective = evaluatePosition(next);
    return color === "black" ? blackPerspective : -blackPerspective;
  } catch {
    return Number.NEGATIVE_INFINITY;
  }
}

function evaluatePosition(state: GameState): number {
  const material = materialScore(state);
  const blackMobility = generateLegalMoves(state, "black").length;
  const whiteMobility = generateLegalMoves(state, "white").length;
  const blackCheck = isInCheck(state, "black") ? -180 : 0;
  const whiteCheck = isInCheck(state, "white") ? 180 : 0;
  return material + (blackMobility - whiteMobility) * 7 + blackCheck + whiteCheck;
}

function classifyMove({
  deltaForMover,
  bestGap,
  actualRank,
  captured,
  promoted,
  gaveCheck
}: {
  deltaForMover: number;
  bestGap: number;
  actualRank: number;
  captured: boolean;
  promoted: boolean;
  gaveCheck: boolean;
}) {
  const tags: string[] = [];
  if (bestGap >= 520 || deltaForMover <= -420) {
    tags.push("missed");
    return {
      childLabel: "大きくもったいない手",
      parentLabel: "悪手候補",
      tags
    };
  }
  if (bestGap >= 260 || deltaForMover <= -180) {
    tags.push("missed");
    return {
      childLabel: "もったいない手",
      parentLabel: "疑問手候補",
      tags
    };
  }
  if (actualRank <= 2 && (deltaForMover >= 80 || captured || promoted || gaveCheck)) {
    tags.push("good");
    return {
      childLabel: deltaForMover >= 240 ? "すごくよい手" : "よい手",
      parentLabel: deltaForMover >= 240 ? "好手" : "自然な好手",
      tags
    };
  }
  if (bestGap >= 120 || deltaForMover <= -80) {
    return {
      childLabel: "もう一歩",
      parentLabel: "小さな損",
      tags
    };
  }
  return {
    childLabel: "自然な手",
    parentLabel: "問題なし",
    tags
  };
}

function makeChildComment(
  record: MoveRecord,
  label: string,
  bestGap: number,
  bestMove?: CandidateMove
): string {
  if (label.includes("よい")) {
    if (record.captured) {
      return `${record.label}で駒を取れました。取った駒はあとで打てるので大切です。`;
    }
    if (record.move.promote) {
      return `${record.label}で駒が成れました。成った駒は働きが強くなります。`;
    }
    return `${record.label}は駒の働きが増えるよい手です。`;
  }
  if (label.includes("もったいない") && bestMove) {
    return `ここは${bestMove.label}も見たい局面でした。次は相手の王様と自分の王様を両方見てみましょう。`;
  }
  if (bestGap >= 120 && bestMove) {
    return `${record.label}も指せますが、${bestMove.label}のような候補もありました。`;
  }
  return `${record.label}は自然な手です。次は攻める駒と守る駒のバランスを見ましょう。`;
}

function makeParentComment(
  record: MoveRecord,
  deltaForMover: number,
  bestGap: number,
  actualRank: number,
  bestMove?: CandidateMove
): string {
  const sign = deltaForMover >= 0 ? "+" : "";
  const bestText = bestMove ? ` 推奨候補は ${bestMove.label} (${bestMove.usi})。` : "";
  return `実戦手 ${record.label} (${record.usi})。手番側評価変化 ${sign}${deltaForMover}、候補順位 ${actualRank} 位、最善との差 ${bestGap}。${bestText}`;
}

function makeSummary(
  reviews: MoveReview[],
  missedMoves: MoveReview[],
  openingNotes: MoveReview[]
): string {
  if (reviews.length === 0) {
    return "対局後に、よかった手ともったいない手をここで振り返れます。";
  }
  if (missedMoves.length > 0) {
    return "大きく崩れた手を見直すと、次の対局でかなり指しやすくなります。";
  }
  if (openingNotes.length > 0) {
    return "大きな崩れは少なめです。序盤の形を少し整えると、もっと指しやすくなります。";
  }
  return "全体として大きな崩れは少なめです。良い形を続けて作れています。";
}

function makeParentSummary(
  reviews: MoveReview[],
  missedMoves: MoveReview[],
  openingNotes: MoveReview[]
): string {
  if (reviews.length === 0) {
    return "棋譜がまだありません。対局後に候補手比較と評価推移を表示します。";
  }
  const averageGap = Math.round(
    reviews.reduce((sum, review) => sum + review.bestGap, 0) / reviews.length
  );
  return `解析対象 ${reviews.length} 手。平均最善差 ${averageGap}。疑問手候補 ${missedMoves.length} 件、序盤メモ ${openingNotes.length} 件。`;
}
