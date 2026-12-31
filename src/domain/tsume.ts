import {
  Color,
  GameState,
  Move,
  PieceKind,
  applyMove,
  generateLegalMoves,
  isInCheck,
  moveToUsi,
  toSfen
} from "./shogi";

const PIECE_TOTALS: Record<PieceKind, number> = {
  P: 18,
  L: 4,
  N: 4,
  S: 4,
  G: 4,
  B: 2,
  R: 2,
  K: 2
};

export interface TsumeValidation {
  answerLegal: boolean;
  answerIsCheck: boolean;
  answerMates: boolean;
  uniqueFirstMove: boolean;
  winningMoves: string[];
}

export function tsumeDepthFromDifficulty(difficulty: string): number {
  const match = difficulty.match(/(\d+)/);
  return match ? Number(match[1]) : 1;
}

export function completeTsumeDefenderHand(
  state: GameState,
  defender: Color = state.turn === "black" ? "white" : "black"
): GameState {
  const used: Record<PieceKind, number> = {
    P: 0,
    L: 0,
    N: 0,
    S: 0,
    G: 0,
    B: 0,
    R: 0,
    K: 0
  };

  for (const row of state.board) {
    for (const piece of row) {
      if (piece) used[piece.kind] += 1;
    }
  }
  for (const color of ["black", "white"] as const) {
    for (const kind of Object.keys(PIECE_TOTALS) as PieceKind[]) {
      used[kind] += state.hands[color][kind] ?? 0;
    }
  }

  const hands = {
    black: { ...state.hands.black },
    white: { ...state.hands.white }
  };
  for (const kind of Object.keys(PIECE_TOTALS) as PieceKind[]) {
    if (kind === "K") continue;
    const missing = Math.max(0, PIECE_TOTALS[kind] - used[kind]);
    if (missing > 0) {
      hands[defender][kind] = (hands[defender][kind] ?? 0) + missing;
    }
  }

  return { ...state, hands };
}

export function validateTsumePosition(
  state: GameState,
  answerUsi: string,
  depth: number
): TsumeValidation {
  const memo = new Map<string, boolean>();
  const answer = findLegalMoveByUsi(state, answerUsi);
  const winningMoves = generateCheckingMoves(state)
    .filter((move) => isWinningTsumeMove(state, move, depth, memo))
    .map(moveToUsi);

  let answerIsCheck = false;
  let answerMates = false;
  if (answer) {
    const next = applyMove(state, answer);
    answerIsCheck = isInCheck(next, next.turn);
    answerMates = isWinningTsumeMove(state, answer, depth, memo);
  }

  return {
    answerLegal: Boolean(answer),
    answerIsCheck,
    answerMates,
    uniqueFirstMove: winningMoves.length === 1 && winningMoves[0] === answerUsi,
    winningMoves
  };
}

export function findLegalMoveByUsi(state: GameState, usi: string): Move | null {
  return generateLegalMoves(state).find((move) => moveToUsi(move) === usi) ?? null;
}

export function isWinningTsumeMove(
  state: GameState,
  move: Move,
  depth: number,
  memo = new Map<string, boolean>()
): boolean {
  if (depth < 1) return false;

  let afterAttack: GameState;
  try {
    afterAttack = applyMove(state, move);
  } catch {
    return false;
  }

  if (!isInCheck(afterAttack, afterAttack.turn)) return false;
  const defenses = generateLegalMoves(afterAttack, afterAttack.turn);
  if (defenses.length === 0) return true;
  if (depth <= 1) return false;

  return defenses.every((defense) => {
    let afterDefense: GameState;
    try {
      afterDefense = applyMove(afterAttack, defense);
    } catch {
      return false;
    }
    return hasForcedMate(afterDefense, depth - 2, memo);
  });
}

export function hasForcedMate(
  state: GameState,
  depth: number,
  memo = new Map<string, boolean>()
): boolean {
  if (depth < 1) return false;
  const key = `${toSfen(state)}|${depth}`;
  const cached = memo.get(key);
  if (cached !== undefined) return cached;
  const result = generateCheckingMoves(state).some((move) =>
    isWinningTsumeMove(state, move, depth, memo)
  );
  memo.set(key, result);
  return result;
}

function generateCheckingMoves(state: GameState): Move[] {
  return generateLegalMoves(state).filter((move) => {
    try {
      const next = applyMove(state, move);
      return isInCheck(next, next.turn);
    } catch {
      return false;
    }
  });
}
