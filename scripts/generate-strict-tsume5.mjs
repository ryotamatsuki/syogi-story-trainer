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

const ranks = "abcdefghi";
const kinds = ["P", "L", "N", "S", "G", "B", "R"];
const handPatterns = [
  { S: 1 }
];

function usi(file, rankIndex) {
  return `${file}${ranks[rankIndex]}`;
}

function xyToUsi(x, y) {
  return usi(9 - x, y);
}

function square(text) {
  return shogi.usiToSquare(text);
}

function build(pieces, hands, complete = true) {
  const base = shogi.initialState();
  const board = base.board.map((row) => row.map(() => null));
  for (const piece of pieces) {
    const sq = square(piece.square);
    if (board[sq.y][sq.x]) return null;
    board[sq.y][sq.x] = {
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
  return complete ? tsume.completeTsumeDefenderHand(state, "white") : state;
}

function isExactUnique(state, depth) {
  const validation = tsume.validateTsumePosition(state, "", depth);
  if (validation.winningMoves.length !== 1) return null;
  const lower = tsume.validateTsumePosition(state, "", depth - 2);
  if (lower.winningMoves.length > 0) return null;
  return validation.winningMoves[0];
}

function findLine(state, answerUsi, depth) {
  const answer = tsume.findLegalMoveByUsi(state, answerUsi);
  if (!answer) return [];
  const afterAttack = shogi.applyMove(state, answer);
  const line = [answerUsi];
  if (shogi.generateLegalMoves(afterAttack).length === 0) return line;

  const defenses = shogi.generateLegalMoves(afterAttack).map((defense) => {
    const afterDefense = shogi.applyMove(afterAttack, defense);
    const lower = depth > 3
      ? tsume.validateTsumePosition(afterDefense, "", depth - 4).winningMoves.length
      : 0;
    const next = tsume.validateTsumePosition(afterDefense, "", depth - 2).winningMoves;
    return {
      usi: shogi.moveToUsi(defense),
      afterDefense,
      next,
      lower
    };
  }).filter((item) => item.next.length > 0);

  defenses.sort((a, b) => a.lower - b.lower || a.next.length - b.next.length);
  const chosen = defenses[0];
  if (!chosen) return line;
  return [
    ...line,
    chosen.usi,
    ...findLine(chosen.afterDefense, chosen.next[0], depth - 2)
  ];
}

function attacksInitialWhiteKing(state) {
  return shogi.isInCheck(state, "white");
}

function dist(a, b) {
  const sa = square(a);
  const sb = square(b);
  return Math.max(Math.abs(sa.x - sb.x), Math.abs(sa.y - sb.y));
}

function candidateSquaresAround(kingSquare, radius) {
  const k = square(kingSquare);
  const result = [];
  for (let y = 0; y < 9; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const d = Math.max(Math.abs(x - k.x), Math.abs(y - k.y));
      if (d > 0 && d <= radius) result.push(xyToUsi(x, y));
    }
  }
  return result;
}

function* combinations(items, choose, start = 0, prefix = []) {
  if (prefix.length === choose) {
    yield prefix;
    return;
  }
  for (let i = start; i < items.length; i += 1) {
    yield* combinations(items, choose, i + 1, [...prefix, items[i]]);
  }
}

function* assignments(squares, pieceOptions) {
  if (squares.length === 0) {
    yield [];
    return;
  }
  const [head, ...tail] = squares;
  for (const option of pieceOptions) {
    for (const rest of assignments(tail, pieceOptions)) {
      yield [{ square: head, ...option }, ...rest];
    }
  }
}

const whiteKings = ["1a", "2a", "3a", "7a", "8a", "9a", "1b", "9b"];
const blackKingFor = (wk) => (Number(wk[0]) <= 3 ? "9i" : "1i");

const blackOptions = [
  { color: "black", kind: "G" },
  { color: "black", kind: "B" },
  { color: "black", kind: "B", promoted: true },
  { color: "white", kind: "G" },
  { color: "white", kind: "S" },
  { color: "white", kind: "N" }
];

let tested = 0;
const found = [];
const maxFound = Number(process.env.MAX_FOUND ?? 20);
const maxTested = Number(process.env.MAX_TESTED ?? 50000);

outer:
for (const wk of whiteKings) {
  const bk = blackKingFor(wk);
  const region = candidateSquaresAround(wk, 3)
    .filter((sq) => sq !== bk && dist(sq, bk) > 1);
  for (const pieceCount of [2, 3, 4]) {
    for (const squares of combinations(region, pieceCount)) {
      for (const pieces of assignments(squares, blackOptions)) {
        const counts = new Map();
        for (const piece of pieces) {
          const key = `${piece.color}:${piece.kind}`;
          counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        if ((counts.get("black:R") ?? 0) + (counts.get("black:B") ?? 0) > 2) continue;
        for (const hands of handPatterns) {
          const allPieces = [
            { square: wk, color: "white", kind: "K" },
            { square: bk, color: "black", kind: "K" },
            ...pieces
          ];
          const simple = build(allPieces, hands, false);
          if (!simple || attacksInitialWhiteKing(simple)) continue;
          const simpleAnswer = isExactUnique(simple, 5);
          if (!simpleAnswer) continue;
          const state = build(allPieces, hands, true);
          if (!state) continue;
          tested += 1;
          if (tested > maxTested) break outer;
          const answer = isExactUnique(state, 5);
          if (!answer) continue;
          const line = findLine(state, answer, 5);
          if (line.length !== 5) continue;
          const item = { answer, line, pieces: allPieces, hands };
          console.log(JSON.stringify(item));
          found.push(item);
          if (found.length >= maxFound) break outer;
        }
      }
    }
  }
}

console.error(`tested=${tested} found=${found.length}`);
