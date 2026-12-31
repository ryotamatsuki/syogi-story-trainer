import { Color, GameState, PieceKind, initialState, otherColor, toSfen } from "./shogi";

export const handicapOptions = [
  ["none", "平手"],
  ["bishop", "角落ち"],
  ["rook", "飛車落ち"],
  ["rook-bishop", "二枚落ち"],
  ["four-piece", "四枚落ち"],
  ["six-piece", "六枚落ち"],
  ["eight-piece", "八枚落ち"],
  ["ten-piece", "十枚落ち"]
] as const;

export type Handicap = typeof handicapOptions[number][0];

const removedPieces: Record<Exclude<Handicap, "none">, PieceKind[]> = {
  bishop: ["B"],
  rook: ["R"],
  "rook-bishop": ["R", "B"],
  "four-piece": ["R", "B", "L"],
  "six-piece": ["R", "B", "L", "N"],
  "eight-piece": ["R", "B", "L", "N", "S"],
  "ten-piece": ["R", "B", "L", "N", "S", "G"]
};

export function startHandicapGame(handicap: Handicap, humanColor: Color): GameState {
  const state = initialState();
  if (handicap === "none" || !Object.prototype.hasOwnProperty.call(removedPieces, handicap)) return state;
  const upper = otherColor(humanColor);
  const removed = removedPieces[handicap];
  state.board = state.board.map(row => row.map(piece =>
    piece?.color === upper && removed.includes(piece.kind) ? null : piece
  ));
  state.turn = upper;
  state.initialSfen = toSfen(state);
  return state;
}
