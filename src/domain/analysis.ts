import {
  Color,
  GameState,
  Move,
  describeMove,
  generateLegalMoves,
  getPiece,
  isInCheck,
  materialScore,
  moveToUsi,
  otherColor,
  previewMove
} from "./shogi";

export interface PositionCandidate {
  move: Move;
  label: string;
  usi: string;
  scoreAfter: number;
  scoreForMover: number;
  tags: string[];
}

export interface PositionAnalysis {
  currentScore: number;
  currentLabel: string;
  legalMoveCount: number;
  inCheck: boolean;
  candidates: PositionCandidate[];
}

export function analyzePosition(
  state: GameState,
  limit = 6
): PositionAnalysis {
  const legalMoves = generateLegalMoves(state, state.turn);
  const candidates = legalMoves
    .map((move) => buildCandidate(state, move, state.turn))
    .sort((a, b) => b.scoreForMover - a.scoreForMover)
    .slice(0, limit);
  const currentScore = evaluatePositionScore(state);

  return {
    currentScore,
    currentLabel: scoreLabel(currentScore),
    legalMoveCount: legalMoves.length,
    inCheck: isInCheck(state, state.turn),
    candidates
  };
}

export function evaluatePositionScore(state: GameState): number {
  const material = materialScore(state);
  const blackMobility = generateLegalMoves(state, "black").length;
  const whiteMobility = generateLegalMoves(state, "white").length;
  const blackCheck = isInCheck(state, "black") ? -180 : 0;
  const whiteCheck = isInCheck(state, "white") ? 180 : 0;
  return material + (blackMobility - whiteMobility) * 7 + blackCheck + whiteCheck;
}

export function scoreLabel(score: number): string {
  const abs = Math.abs(score);
  if (abs < 150) return "互角";
  const owner = score > 0 ? "先手" : "後手";
  if (abs < 500) return `${owner}少し有利`;
  if (abs < 1000) return `${owner}有利`;
  return `${owner}大きく有利`;
}

export function scoreText(score: number): string {
  if (score === 0) return "±0";
  return score > 0 ? `先手 +${score}` : `後手 +${Math.abs(score)}`;
}

function buildCandidate(
  state: GameState,
  move: Move,
  color: Color
): PositionCandidate {
  const next = previewMove({ ...state, turn: color }, move, color);
  const scoreAfter = evaluatePositionScore(next);
  const scoreForMover = color === "black" ? scoreAfter : -scoreAfter;

  return {
    move,
    label: describeMove({ ...state, turn: color }, move),
    usi: moveToUsi(move),
    scoreAfter,
    scoreForMover,
    tags: candidateTags(state, next, move, color)
  };
}

function candidateTags(
  state: GameState,
  next: GameState,
  move: Move,
  color: Color
): string[] {
  const tags: string[] = [];
  if (move.drop) tags.push("持ち駒を打つ");
  if (move.promote) tags.push("成り");
  if (!move.drop && getPiece(state.board, move.to)) tags.push("駒得");
  if (isInCheck(next, otherColor(color))) tags.push("王手");
  return tags;
}
