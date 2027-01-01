export type Color = "black" | "white";
export type PieceKind = "P" | "L" | "N" | "S" | "G" | "B" | "R" | "K";

export interface Piece {
  color: Color;
  kind: PieceKind;
  promoted?: boolean;
}

export interface Square {
  x: number;
  y: number;
}

export interface Move {
  from?: Square;
  to: Square;
  drop?: PieceKind;
  promote?: boolean;
}

export interface MoveRecord {
  move: Move;
  usi: string;
  label: string;
  color: Color;
  piece: PieceKind;
  captured?: PieceKind;
  comment?: string;
}

export type Board = Array<Array<Piece | null>>;
export type Hand = Partial<Record<PieceKind, number>>;

export interface GameState {
  board: Board;
  hands: Record<Color, Hand>;
  turn: Color;
  moveNumber: number;
  history: MoveRecord[];
  result?: string;
  initialSfen?: string;
}

const BOARD_SIZE = 9;
const RANKS = "abcdefghi";
const DROP_KINDS: PieceKind[] = ["R", "B", "G", "S", "N", "L", "P"];
const PROMOTABLE = new Set<PieceKind>(["P", "L", "N", "S", "B", "R"]);

const START_ROWS = [
  ["L", "N", "S", "G", "K", "G", "S", "N", "L"],
  [null, "R", null, null, null, null, null, "B", null],
  ["P", "P", "P", "P", "P", "P", "P", "P", "P"],
  [null, null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null, null],
  [null, null, null, null, null, null, null, null, null],
  ["P", "P", "P", "P", "P", "P", "P", "P", "P"],
  [null, "B", null, null, null, null, null, "R", null],
  ["L", "N", "S", "G", "K", "G", "S", "N", "L"]
] as const;

export const pieceLabels: Record<PieceKind, string> = {
  P: "歩",
  L: "香",
  N: "桂",
  S: "銀",
  G: "金",
  B: "角",
  R: "飛",
  K: "玉"
};

export const promotedLabels: Partial<Record<PieceKind, string>> = {
  P: "と",
  L: "杏",
  N: "圭",
  S: "全",
  B: "馬",
  R: "龍"
};

export const colorLabels: Record<Color, string> = {
  black: "先手",
  white: "後手"
};

export function initialState(): GameState {
  const board = START_ROWS.map((row, y) =>
    row.map((kind) => {
      if (!kind) return null;
      return {
        kind: kind as PieceKind,
        color: (y <= 2 ? "white" : "black") as Color
      };
    })
  );

  return {
    board,
    hands: { black: {}, white: {} },
    turn: "black",
    moveNumber: 1,
    history: []
  };
}

export function cloneState(state: GameState): GameState {
  return {
    board: state.board.map((row) =>
      row.map((piece) => (piece ? { ...piece } : null))
    ),
    hands: {
      black: { ...state.hands.black },
      white: { ...state.hands.white }
    },
    turn: state.turn,
    moveNumber: state.moveNumber,
    initialSfen: state.initialSfen,
    history: state.history.map((record) => ({
      ...record,
      move: {
        ...record.move,
        from: record.move.from ? { ...record.move.from } : undefined,
        to: { ...record.move.to }
      }
    })),
    result: state.result
  };
}

export function otherColor(color: Color): Color {
  return color === "black" ? "white" : "black";
}

export function inBounds(square: Square): boolean {
  return (
    square.x >= 0 &&
    square.x < BOARD_SIZE &&
    square.y >= 0 &&
    square.y < BOARD_SIZE
  );
}

export function getPiece(board: Board, square: Square): Piece | null {
  if (!inBounds(square)) return null;
  return board[square.y][square.x];
}

export function squareToUsi(square: Square): string {
  return `${9 - square.x}${RANKS[square.y]}`;
}

export function usiToSquare(text: string): Square {
  const file = Number(text[0]);
  const rank = RANKS.indexOf(text[1]);
  return { x: 9 - file, y: rank };
}

export function moveToUsi(move: Move): string {
  const to = squareToUsi(move.to);
  if (move.drop) return `${move.drop}*${to}`;
  if (!move.from) throw new Error("Normal move must have a source square.");
  return `${squareToUsi(move.from)}${to}${move.promote ? "+" : ""}`;
}

export function parseUsiMove(usi: string): Move {
  if (usi.includes("*")) {
    return {
      drop: usi[0] as PieceKind,
      to: usiToSquare(usi.slice(2, 4))
    };
  }
  return {
    from: usiToSquare(usi.slice(0, 2)),
    to: usiToSquare(usi.slice(2, 4)),
    promote: usi.endsWith("+")
  };
}

export function pieceText(piece: Piece): string {
  if (piece.promoted && promotedLabels[piece.kind]) {
    return promotedLabels[piece.kind]!;
  }
  return pieceLabels[piece.kind];
}

export function squareLabel(square: Square): string {
  return `${9 - square.x}${"一二三四五六七八九"[square.y]}`;
}

export function describeMove(state: GameState, move: Move): string {
  const movingPiece = move.drop
    ? { kind: move.drop, color: state.turn }
    : move.from
      ? getPiece(state.board, move.from)
      : null;

  const pieceName = movingPiece ? pieceLabels[movingPiece.kind] : "?";
  const suffix = move.drop ? "打" : move.promote ? "成" : "";
  return `${squareLabel(move.to)}${pieceName}${suffix}`;
}

export function movesEqual(a: Move, b: Move): boolean {
  const fromEqual =
    (!a.from && !b.from) ||
    (!!a.from && !!b.from && a.from.x === b.from.x && a.from.y === b.from.y);
  return (
    fromEqual &&
    a.to.x === b.to.x &&
    a.to.y === b.to.y &&
    a.drop === b.drop &&
    Boolean(a.promote) === Boolean(b.promote)
  );
}

export function moveKey(move: Move): string {
  return moveToUsi(move);
}

export function generateLegalMoves(
  state: GameState,
  color: Color = state.turn,
  options: { enforcePawnDropMate?: boolean } = {}
): Move[] {
  const enforcePawnDropMate = options.enforcePawnDropMate ?? true;
  const dropSquares = checkedInterpositionSquares(state, color);
  const pseudoMoves = generatePseudoMoves(state, color, dropSquares);
  const legalMoves = pseudoMoves.filter((move) => {
    const target = getPiece(state.board, move.to);
    if (target?.kind === "K") return false;
    const next = applyMoveUnchecked(state, move, color);
    if (isInCheck(next, color)) return false;
    if (enforcePawnDropMate && isIllegalPawnDropMate(next, color, move)) {
      return false;
    }
    return true;
  });

  return legalMoves;
}

function generatePseudoMoves(
  state: GameState,
  color: Color,
  dropSquares: Set<string> | null = null
): Move[] {
  const moves: Move[] = [];
  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      const piece = state.board[y][x];
      if (!piece || piece.color !== color) continue;
      moves.push(...pieceMoves(state.board, { x, y }, piece));
    }
  }

  for (const kind of DROP_KINDS) {
    const count = state.hands[color][kind] ?? 0;
    if (count <= 0) continue;
    for (let y = 0; y < BOARD_SIZE; y += 1) {
      for (let x = 0; x < BOARD_SIZE; x += 1) {
        if (state.board[y][x]) continue;
        if (dropSquares && !dropSquares.has(`${x},${y}`)) continue;
        if (!canDropPiece(state, color, kind, { x, y })) continue;
        moves.push({ drop: kind, to: { x, y } });
      }
    }
  }

  return moves;
}

function checkedInterpositionSquares(
  state: GameState,
  color: Color
): Set<string> | null {
  const king = findKing(state.board, color);
  if (!king) return new Set();
  const attacker = otherColor(color);
  const checkers: Array<{ from: Square; piece: Piece }> = [];

  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      const piece = state.board[y][x];
      if (!piece || piece.color !== attacker) continue;
      const attacks = pieceMoves(state.board, { x, y }, piece);
      if (attacks.some((move) => move.to.x === king.x && move.to.y === king.y)) {
        checkers.push({ from: { x, y }, piece });
      }
    }
  }

  if (checkers.length === 0) return null;
  if (checkers.length > 1) return new Set();

  const checker = checkers[0];
  const dx = Math.sign(king.x - checker.from.x);
  const dy = Math.sign(king.y - checker.from.y);
  const distance = Math.max(
    Math.abs(king.x - checker.from.x),
    Math.abs(king.y - checker.from.y)
  );
  if (distance <= 1 || !isSlidingCheckDirection(checker.piece, dx, dy)) {
    return new Set();
  }

  const squares = new Set<string>();
  let x = checker.from.x + dx;
  let y = checker.from.y + dy;
  while (x !== king.x || y !== king.y) {
    squares.add(`${x},${y}`);
    x += dx;
    y += dy;
  }
  return squares;
}

function isSlidingCheckDirection(piece: Piece, dx: number, dy: number): boolean {
  if (piece.kind === "B" && Math.abs(dx) === 1 && Math.abs(dy) === 1) {
    return true;
  }
  if (piece.kind === "R" && ((dx === 0 && dy !== 0) || (dx !== 0 && dy === 0))) {
    return true;
  }
  if (piece.kind === "L") {
    const forward = piece.color === "black" ? -1 : 1;
    return dx === 0 && dy === forward;
  }
  return false;
}

function pieceMoves(board: Board, from: Square, piece: Piece): Move[] {
  const moves: Move[] = [];
  const forward = piece.color === "black" ? -1 : 1;
  const addStep = (dx: number, dy: number) => {
    addDestination(board, from, piece, { x: from.x + dx, y: from.y + dy }, moves);
  };
  const addSlide = (dx: number, dy: number) => {
    let to = { x: from.x + dx, y: from.y + dy };
    while (inBounds(to)) {
      const target = getPiece(board, to);
      if (target?.color === piece.color) break;
      addDestination(board, from, piece, to, moves);
      if (target) break;
      to = { x: to.x + dx, y: to.y + dy };
    }
  };

  const isPromotedGold =
    piece.promoted && ["P", "L", "N", "S"].includes(piece.kind);
  const kind = isPromotedGold ? "G" : piece.kind;

  switch (kind) {
    case "P":
      addStep(0, forward);
      break;
    case "L":
      addSlide(0, forward);
      break;
    case "N":
      addStep(-1, forward * 2);
      addStep(1, forward * 2);
      break;
    case "S":
      addStep(0, forward);
      addStep(-1, forward);
      addStep(1, forward);
      addStep(-1, -forward);
      addStep(1, -forward);
      break;
    case "G":
      addStep(0, forward);
      addStep(-1, forward);
      addStep(1, forward);
      addStep(-1, 0);
      addStep(1, 0);
      addStep(0, -forward);
      break;
    case "K":
      for (const dy of [-1, 0, 1]) {
        for (const dx of [-1, 0, 1]) {
          if (dx !== 0 || dy !== 0) addStep(dx, dy);
        }
      }
      break;
    case "B":
      addSlide(-1, -1);
      addSlide(1, -1);
      addSlide(-1, 1);
      addSlide(1, 1);
      if (piece.promoted) {
        addStep(0, -1);
        addStep(0, 1);
        addStep(-1, 0);
        addStep(1, 0);
      }
      break;
    case "R":
      addSlide(0, -1);
      addSlide(0, 1);
      addSlide(-1, 0);
      addSlide(1, 0);
      if (piece.promoted) {
        addStep(-1, -1);
        addStep(1, -1);
        addStep(-1, 1);
        addStep(1, 1);
      }
      break;
  }

  return moves;
}

function addDestination(
  board: Board,
  from: Square,
  piece: Piece,
  to: Square,
  moves: Move[]
) {
  if (!inBounds(to)) return;
  const target = getPiece(board, to);
  if (target?.color === piece.color) return;

  const canPromote = promotionAvailable(piece, from, to);
  const mustPromotePiece = mustPromote(piece.kind, piece.color, to);
  if (canPromote && mustPromotePiece) {
    moves.push({ from: { ...from }, to: { ...to }, promote: true });
    return;
  }

  moves.push({ from: { ...from }, to: { ...to }, promote: false });
  if (canPromote) {
    moves.push({ from: { ...from }, to: { ...to }, promote: true });
  }
}

function promotionAvailable(piece: Piece, from: Square, to: Square): boolean {
  if (piece.promoted || !PROMOTABLE.has(piece.kind)) return false;
  return inPromotionZone(piece.color, from.y) || inPromotionZone(piece.color, to.y);
}

function inPromotionZone(color: Color, y: number): boolean {
  return color === "black" ? y <= 2 : y >= 6;
}

function mustPromote(kind: PieceKind, color: Color, to: Square): boolean {
  if (kind === "P" || kind === "L") {
    return color === "black" ? to.y === 0 : to.y === 8;
  }
  if (kind === "N") {
    return color === "black" ? to.y <= 1 : to.y >= 7;
  }
  return false;
}

function canDropPiece(
  state: GameState,
  color: Color,
  kind: PieceKind,
  to: Square
): boolean {
  if (kind === "K") return false;
  if ((kind === "P" || kind === "L") && mustPromote(kind, color, to)) {
    return false;
  }
  if (kind === "N" && mustPromote(kind, color, to)) return false;
  if (kind === "P" && hasUnpromotedPawnOnFile(state, color, to.x)) return false;
  return true;
}

function hasUnpromotedPawnOnFile(
  state: GameState,
  color: Color,
  fileX: number
): boolean {
  return state.board.some((row) => {
    const piece = row[fileX];
    return (
      piece?.color === color && piece.kind === "P" && piece.promoted !== true
    );
  });
}

function isIllegalPawnDropMate(
  next: GameState,
  color: Color,
  move: Move
): boolean {
  if (move.drop !== "P") return false;
  const opponent = otherColor(color);
  if (!isInCheck(next, opponent)) return false;
  return generateLegalMoves(next, opponent, {
    enforcePawnDropMate: false
  }).length === 0;
}

export function isInCheck(state: GameState, color: Color): boolean {
  const kingSquare = findKing(state.board, color);
  if (!kingSquare) return true;
  const attacker = otherColor(color);

  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      const piece = state.board[y][x];
      if (!piece || piece.color !== attacker) continue;
      const attacks = pieceMoves(state.board, { x, y }, piece);
      if (attacks.some((move) => move.to.x === kingSquare.x && move.to.y === kingSquare.y)) {
        return true;
      }
    }
  }

  return false;
}

function findKing(board: Board, color: Color): Square | null {
  for (let y = 0; y < BOARD_SIZE; y += 1) {
    for (let x = 0; x < BOARD_SIZE; x += 1) {
      const piece = board[y][x];
      if (piece?.kind === "K" && piece.color === color) return { x, y };
    }
  }
  return null;
}

export function applyMove(state: GameState, move: Move): GameState {
  const legalMoves = generateLegalMoves(state);
  const legalMove = legalMoves.find((candidate) => movesEqual(candidate, move));
  if (!legalMove) {
    throw new Error(`Illegal move: ${moveToUsi(move)}`);
  }

  const movingPiece = move.drop
    ? ({ color: state.turn, kind: move.drop } as Piece)
    : move.from
      ? getPiece(state.board, move.from)
      : null;
  const captured = getPiece(state.board, move.to);
  const next = applyMoveUnchecked(state, legalMove, state.turn);
  const record: MoveRecord = {
    move: legalMove,
    usi: moveToUsi(legalMove),
    label: describeMove(state, legalMove),
    color: state.turn,
    piece: movingPiece?.kind ?? "P",
    captured: captured?.kind
  };
  next.history = [...state.history, record];
  next.moveNumber = state.moveNumber + 1;
  next.turn = otherColor(state.turn);

  const opponent = next.turn;
  const opponentMoves = generateLegalMoves(next, opponent);
  if (opponentMoves.length === 0) {
    next.result = isInCheck(next, opponent)
      ? `${colorLabels[state.turn]}の勝ち`
      : "合法手なし";
  }

  return next;
}

export function previewMove(
  state: GameState,
  move: Move,
  color: Color = state.turn
): GameState {
  const next = applyMoveUnchecked(state, move, color);
  next.turn = otherColor(color);
  next.moveNumber = state.moveNumber + 1;
  next.history = state.history;
  return next;
}

function applyMoveUnchecked(state: GameState, move: Move, color: Color): GameState {
  const next = cloneState(state);
  next.result = undefined;

  if (move.drop) {
    const count = next.hands[color][move.drop] ?? 0;
    next.hands[color][move.drop] = Math.max(0, count - 1);
    next.board[move.to.y][move.to.x] = { color, kind: move.drop };
    return next;
  }

  if (!move.from) throw new Error("Normal move must have a source square.");
  const piece = next.board[move.from.y][move.from.x];
  if (!piece) throw new Error("No piece on source square.");
  const captured = next.board[move.to.y][move.to.x];
  if (captured) {
    const capturedKind = captured.kind;
    next.hands[color][capturedKind] = (next.hands[color][capturedKind] ?? 0) + 1;
  }
  next.board[move.from.y][move.from.x] = null;
  next.board[move.to.y][move.to.x] = {
    ...piece,
    promoted: piece.promoted || move.promote || false
  };
  return next;
}

export function legalMovesForSquare(state: GameState, square: Square): Move[] {
  return generateLegalMoves(state).filter(
    (move) => move.from?.x === square.x && move.from.y === square.y
  );
}

/** Explain king-safety restrictions without changing the legal-move generator. */
export function explainMoveRestriction(state: GameState, square: Square): { message: string; focus: Square[] } | undefined {
  const piece = getPiece(state.board, square);
  const king = findKing(state.board, state.turn);
  if (!piece || piece.color !== state.turn || !king || state.result) return;
  const unsafe = pieceMoves(state.board, square, piece).some(move =>
    getPiece(state.board, move.to)?.kind !== "K" && isInCheck(applyMoveUnchecked(state, move, state.turn), state.turn)
  );
  if (!unsafe) return;
  const attackers = (board: Board): Square[] => {
    const result: Square[] = [];
    board.forEach((row, y) => row.forEach((p, x) => {
      if (p && p.color !== state.turn && pieceMoves(board, { x, y }, p).some(m =>
        m.to.x === king.x && m.to.y === king.y)) result.push({ x, y });
    }));
    return result;
  };
  if (isInCheck(state, state.turn)) {
    return { message: "王手です。玉（おうさま）を守る手だけ指せます。", focus: [king, ...attackers(state.board)] };
  }
  if (piece.kind === "K") {
    return { message: "相手の駒がきいているマスには、玉を動かせません。", focus: [king] };
  }
  const board = state.board.map(row => row.slice());
  board[square.y][square.x] = null;
  const threats = attackers(board);
  const threat = threats[0];
  if (!threat) return;
  const enemy = getPiece(board, threat)!;
  const name = enemy.kind === "R" && !enemy.promoted ? "飛車" : enemy.kind === "L" && !enemy.promoted ? "香車" : pieceText(enemy);
  return {
    message: `${pieceText(piece)}は${squareLabel(threat)}の${name}から${squareLabel(king)}の玉を守っています。王手になる手は指せません。`,
    focus: [king, ...threats]
  };
}

export function legalDropsForPiece(state: GameState, kind: PieceKind): Move[] {
  return generateLegalMoves(state).filter((move) => move.drop === kind);
}

export function canUndo(state: GameState): boolean {
  return state.history.length > 0;
}

export function getGameStart(state: GameState): GameState {
  return state.initialSfen ? parseSfenPosition(state.initialSfen) : initialState();
}

export function replay(moves: MoveRecord[], start = initialState()): GameState {
  return moves.reduce((state, record) => applyMove(state, record.move), start);
}

export function undoLastMove(state: GameState, count = 1): GameState {
  const keep = state.history.slice(0, Math.max(0, state.history.length - count));
  return replay(keep, getGameStart(state));
}

export function toSfen(state: GameState): string {
  const board = state.board
    .map((row) => {
      let empty = 0;
      let text = "";
      for (const piece of row) {
        if (!piece) {
          empty += 1;
          continue;
        }
        if (empty > 0) {
          text += empty;
          empty = 0;
        }
        text += pieceToSfen(piece);
      }
      if (empty > 0) text += empty;
      return text;
    })
    .join("/");
  const hands = handsToSfen(state.hands);
  return `${board} ${state.turn === "black" ? "b" : "w"} ${hands} ${state.moveNumber}`;
}

function pieceToSfen(piece: Piece): string {
  const letter = piece.color === "black" ? piece.kind : piece.kind.toLowerCase();
  return piece.promoted ? `+${letter}` : letter;
}

function handsToSfen(hands: Record<Color, Hand>): string {
  const order: PieceKind[] = ["R", "B", "G", "S", "N", "L", "P"];
  const parts: string[] = [];
  for (const color of ["black", "white"] as const) {
    for (const kind of order) {
      const count = hands[color][kind] ?? 0;
      if (count <= 0) continue;
      const letter = color === "black" ? kind : kind.toLowerCase();
      parts.push(`${count > 1 ? count : ""}${letter}`);
    }
  }
  return parts.length > 0 ? parts.join("") : "-";
}

export function parseSfenPosition(sfen: string): GameState {
  const [boardText, turnText, handsText = "-", moveNumberText = "1"] = sfen
    .trim()
    .split(/\s+/);
  const rows = boardText.split("/");
  if (rows.length !== 9) throw new Error("SFENの盤面が9段ではありません。");

  const board: Board = rows.map((row) => {
    const pieces: Array<Piece | null> = [];
    let promoted = false;
    for (const char of row) {
      if (char === "+") {
        promoted = true;
        continue;
      }
      if (/\d/.test(char)) {
        pieces.push(...Array.from({ length: Number(char) }, () => null));
        continue;
      }
      const kind = char.toUpperCase() as PieceKind;
      pieces.push({
        kind,
        color: char === char.toUpperCase() ? "black" : "white",
        promoted
      });
      promoted = false;
    }
    if (pieces.length !== 9) throw new Error("SFENの段の長さが不正です。");
    return pieces;
  });

  const state: GameState = {
    board,
    hands: parseSfenHands(handsText),
    turn: turnText === "w" ? "white" : "black",
    moveNumber: Number(moveNumberText) || 1,
    history: []
  };
  return { ...state, initialSfen: toSfen(state) };
}

function parseSfenHands(text: string): Record<Color, Hand> {
  const hands: Record<Color, Hand> = { black: {}, white: {} };
  if (!text || text === "-") return hands;
  let countText = "";
  for (const char of text) {
    if (/\d/.test(char)) {
      countText += char;
      continue;
    }
    const count = countText ? Number(countText) : 1;
    countText = "";
    const kind = char.toUpperCase() as PieceKind;
    const color: Color = char === char.toUpperCase() ? "black" : "white";
    hands[color][kind] = (hands[color][kind] ?? 0) + count;
  }
  return hands;
}

export function exportGameJson(state: GameState) {
  return {
    startedFrom: state.initialSfen ?? "startpos",
    sfen: toSfen(state),
    result: state.result ?? null,
    moves: state.history.map((record, index) => ({
      ply: index + 1,
      color: record.color,
      usi: record.usi,
      label: record.label,
      piece: record.piece,
      captured: record.captured ?? null,
      comment: record.comment ?? ""
    }))
  };
}

export function importGameJson(payload: unknown): GameState {
  if (!payload || typeof payload !== "object") {
    throw new Error("棋譜JSONの形式が正しくありません。");
  }

  const data = payload as { moves?: unknown; result?: unknown; startedFrom?: unknown };
  if (!Array.isArray(data.moves)) {
    throw new Error("棋譜JSONにmoves配列が見つかりません。");
  }

  const start = typeof data.startedFrom === "string" && data.startedFrom !== "startpos"
    ? parseSfenPosition(data.startedFrom)
    : initialState();
  const imported = data.moves.reduce((cursor, entry, index) => {
    const usi =
      typeof entry === "string"
        ? entry
        : entry && typeof entry === "object" && "usi" in entry
          ? (entry as { usi?: unknown }).usi
          : undefined;
    const comment =
      entry && typeof entry === "object" && "comment" in entry
        ? (entry as { comment?: unknown }).comment
        : undefined;

    if (typeof usi !== "string" || usi.length < 4) {
      throw new Error(`${index + 1}手目の指し手形式が正しくありません。`);
    }

    try {
      const next = applyMove(cursor, parseUsiMove(usi));
      if (typeof comment === "string" && comment.trim()) {
        const last = next.history[next.history.length - 1];
        next.history[next.history.length - 1] = {
          ...last,
          comment: comment.trim()
        };
      }
      return next;
    } catch {
      throw new Error(`${index + 1}手目 ${usi} が合法手として読み込めません。`);
    }
  }, start);

  if (typeof data.result === "string" && data.result.length > 0) {
    return { ...imported, result: data.result };
  }

  return imported;
}

export function materialScore(state: GameState): number {
  const values: Record<PieceKind, number> = {
    P: 100,
    L: 300,
    N: 320,
    S: 420,
    G: 520,
    B: 850,
    R: 1000,
    K: 0
  };
  let score = 0;
  for (const row of state.board) {
    for (const piece of row) {
      if (!piece) continue;
      const bonus = piece.promoted && piece.kind !== "K" ? 80 : 0;
      score += (values[piece.kind] + bonus) * (piece.color === "black" ? 1 : -1);
    }
  }
  for (const color of ["black", "white"] as const) {
    for (const kind of DROP_KINDS) {
      const count = state.hands[color][kind] ?? 0;
      score += values[kind] * count * (color === "black" ? 1 : -1);
    }
  }
  return score;
}

export function downloadGameJson(state: GameState) {
  const blob = new Blob([JSON.stringify(exportGameJson(state), null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `shogi-game-${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}.json`;
  link.click();
  URL.revokeObjectURL(url);
}
