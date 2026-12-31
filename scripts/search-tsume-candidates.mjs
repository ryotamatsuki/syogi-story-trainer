import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const tempRoot = path.join(process.cwd(), ".tmp");
fs.mkdirSync(tempRoot, { recursive: true });

function transpile(sourcePath, outputName, replacements = []) {
  let source = fs.readFileSync(sourcePath, "utf8");
  for (const [from, to] of replacements) source = source.replaceAll(from, to);
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022
    }
  });
  const outputPath = path.join(tempRoot, outputName);
  fs.writeFileSync(outputPath, result.outputText);
  return outputPath;
}

const shogi = await import(pathToFileURL(transpile("src/domain/shogi.ts", "shogi.mjs")).href);
const tsume = await import(
  pathToFileURL(
    transpile("src/domain/tsume.ts", "tsume.mjs", [
      ['from "./shogi"', 'from "./shogi.mjs"']
    ])
  ).href
);

const files = "987654321";
const ranks = "abcdefghi";

function sq(file, rank) {
  return `${file}${rank}`;
}

function build(pieces, hands) {
  const base = shogi.initialState();
  const board = base.board.map((row) => row.map(() => null));
  for (const piece of pieces) {
    const square = shogi.usiToSquare(piece.square);
    board[square.y][square.x] = {
      color: piece.color,
      kind: piece.kind,
      promoted: piece.promoted
    };
  }
  const state = {
    board,
    hands: { black: { ...hands }, white: {} },
    turn: "black",
    moveNumber: 1,
    history: []
  };
  return tsume.completeTsumeDefenderHand(state, "white");
}

function exactWinningMoves(state, depth) {
  const now = tsume.validateTsumePosition(state, "", depth).winningMoves;
  if (depth <= 1) return now;
  const lower = new Set(tsume.validateTsumePosition(state, "", depth - 2).winningMoves);
  return now.filter((move) => !lower.has(move));
}

function testPosition(label, pieces, hands, depth) {
  const state = build(pieces, hands);
  const moves = exactWinningMoves(state, depth);
  if (moves.length === 1) {
    console.log(JSON.stringify({ label, depth, answer: moves[0], pieces, hands }));
  }
}

const candidates = [
  {
    label: "3-left-b2d",
    depth: 3,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2h", color: "black", kind: "R" },
      { square: "2d", color: "black", kind: "B" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-left-b3e",
    depth: 3,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2h", color: "black", kind: "R" },
      { square: "3e", color: "black", kind: "B" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-left-b4f",
    depth: 3,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2h", color: "black", kind: "R" },
      { square: "4f", color: "black", kind: "B" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-left-b5g",
    depth: 3,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2h", color: "black", kind: "R" },
      { square: "5g", color: "black", kind: "B" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-left-b6h",
    depth: 3,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2g", color: "black", kind: "R" },
      { square: "6h", color: "black", kind: "B" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-left-b7i",
    depth: 3,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2g", color: "black", kind: "R" },
      { square: "7i", color: "black", kind: "B" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-right-b8d",
    depth: 3,
    answer: "S*8b",
    hands: { S: 1 },
    pieces: [
      { square: "9a", color: "white", kind: "K" },
      { square: "8h", color: "black", kind: "R" },
      { square: "8d", color: "black", kind: "B" },
      { square: "1i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-right-b7e",
    depth: 3,
    answer: "S*8b",
    hands: { S: 1 },
    pieces: [
      { square: "9a", color: "white", kind: "K" },
      { square: "8h", color: "black", kind: "R" },
      { square: "7e", color: "black", kind: "B" },
      { square: "1i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-right-b6f",
    depth: 3,
    answer: "S*8b",
    hands: { S: 1 },
    pieces: [
      { square: "9a", color: "white", kind: "K" },
      { square: "8h", color: "black", kind: "R" },
      { square: "6f", color: "black", kind: "B" },
      { square: "1i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-right-b5g",
    depth: 3,
    answer: "S*8b",
    hands: { S: 1 },
    pieces: [
      { square: "9a", color: "white", kind: "K" },
      { square: "8h", color: "black", kind: "R" },
      { square: "5g", color: "black", kind: "B" },
      { square: "1i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-right-b4h",
    depth: 3,
    answer: "S*8b",
    hands: { S: 1 },
    pieces: [
      { square: "9a", color: "white", kind: "K" },
      { square: "8g", color: "black", kind: "R" },
      { square: "4h", color: "black", kind: "B" },
      { square: "1i", color: "black", kind: "K" }
    ]
  },
  {
    label: "3-right-b3i",
    depth: 3,
    answer: "S*8b",
    hands: { S: 1 },
    pieces: [
      { square: "9a", color: "white", kind: "K" },
      { square: "8g", color: "black", kind: "R" },
      { square: "3i", color: "black", kind: "B" },
      { square: "1i", color: "black", kind: "K" }
    ]
  },
  {
    label: "5-left-knight-clear",
    depth: 5,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2h", color: "black", kind: "R" },
      { square: "5g", color: "black", kind: "B" },
      { square: "3e", color: "black", kind: "N" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "5-left-silver-lift",
    depth: 5,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2h", color: "black", kind: "R" },
      { square: "3b", color: "black", kind: "G" },
      { square: "9i", color: "black", kind: "K" }
    ]
  },
  {
    label: "5-left-silver-lift-bishop-support",
    depth: 5,
    answer: "S*2b",
    hands: { S: 1 },
    pieces: [
      { square: "1a", color: "white", kind: "K" },
      { square: "2h", color: "black", kind: "R" },
      { square: "3b", color: "black", kind: "B" },
      { square: "9i", color: "black", kind: "K" }
    ]
  }
];

const selectedCandidates = process.env.LABEL
  ? candidates.filter((candidate) => candidate.label.includes(process.env.LABEL))
  : candidates;

for (const candidate of selectedCandidates) {
  const state = build(candidate.pieces, candidate.hands);
  const validation = tsume.validateTsumePosition(
    state,
    candidate.answer,
    candidate.depth
  );
  const lower =
    candidate.depth > 1
      ? tsume.validateTsumePosition(state, candidate.answer, candidate.depth - 2)
      : null;
  let defenses = [];
  const answerMove = shogi
    .generateLegalMoves(state)
    .find((move) => shogi.moveToUsi(move) === candidate.answer);
  if (answerMove) {
    const afterAnswer = shogi.applyMove(state, answerMove);
    defenses = shogi.generateLegalMoves(afterAnswer).map((defense) => {
      const afterDefense = shogi.applyMove(afterAnswer, defense);
      return {
        defense: shogi.moveToUsi(defense),
        mate1: tsume.validateTsumePosition(afterDefense, "", 1).winningMoves
      };
    });
  }
  console.log(JSON.stringify({ ...candidate, validation, lower, defenses }, null, 2));
}
