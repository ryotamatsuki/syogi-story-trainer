import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const tempRoot = process.env.SYOGI_TMP_DIR ?? path.join(process.cwd(), ".tmp");
fs.mkdirSync(tempRoot, { recursive: true });

function transpileDomainModule(sourcePath, outputName, replacements = []) {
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

const shogiPath = transpileDomainModule("src/domain/shogi.ts", "shogi.mjs");
const tsumePath = transpileDomainModule("src/domain/tsume.ts", "tsume.mjs", [
  ['from "./shogi"', 'from "./shogi.mjs"']
]);

const shogi = await import(pathToFileURL(shogiPath).href);
const tsume = await import(pathToFileURL(tsumePath).href);
const lessons = JSON.parse(fs.readFileSync("src/data/lessons.json", "utf8"));
const puzzles = JSON.parse(fs.readFileSync("src/data/tsume-puzzles.json", "utf8"));

function buildPuzzleState(puzzle) {
  if (puzzle.historyBefore?.length) return shogi.replay(puzzle.historyBefore);
  const base = shogi.initialState();
  const board = base.board.map((row) => row.map(() => null));
  for (const piece of puzzle.pieces ?? []) {
    const square = shogi.usiToSquare(piece.square);
    board[square.y][square.x] = {
      color: piece.color,
      kind: piece.kind,
      promoted: piece.promoted
    };
  }
  const state = {
    board,
    hands: {
      black: { ...(puzzle.hands?.black ?? {}) },
      white: { ...(puzzle.hands?.white ?? {}) }
    },
    turn: puzzle.turn ?? "black",
    moveNumber: 1,
    history: []
  };
  return puzzle.difficulty === "実戦復習" || puzzle.strictTsume === false
    ? state
    : tsume.completeTsumeDefenderHand(
        state,
        state.turn === "black" ? "white" : "black"
      );
}

let ok = true;

for (const lesson of lessons) {
  let state = shogi.initialState();
  for (let index = 0; index < lesson.steps.length; index += 1) {
    const step = lesson.steps[index];
    const legal = new Set(shogi.generateLegalMoves(state).map(shogi.moveToUsi));
    for (const option of step.options) {
      if (!legal.has(option)) {
        console.error(`illegal lesson option: ${lesson.id} step ${index + 1} ${option}`);
        ok = false;
      }
    }
    if (!legal.has(step.answer)) {
      console.error(`illegal lesson answer: ${lesson.id} step ${index + 1} ${step.answer}`);
      ok = false;
      break;
    }
    state = shogi.applyMove(state, shogi.parseUsiMove(step.answer));
    if (step.opponent) {
      const opponentLegal = new Set(
        shogi.generateLegalMoves(state).map(shogi.moveToUsi)
      );
      if (!opponentLegal.has(step.opponent)) {
        console.error(
          `illegal lesson opponent: ${lesson.id} step ${index + 1} ${step.opponent}`
        );
        ok = false;
        break;
      }
      state = shogi.applyMove(state, shogi.parseUsiMove(step.opponent));
    }
  }
}

for (const puzzle of puzzles) {
  if (puzzle.difficulty === "実戦復習") continue;
  if (puzzle.strictTsume === false) {
    let state = buildPuzzleState(puzzle);
    let lineOk = true;
    for (const usi of puzzle.solution ?? [puzzle.answer]) {
      const legal = new Set(shogi.generateLegalMoves(state).map(shogi.moveToUsi));
      if (!legal.has(usi)) {
        console.error(`illegal tsume line move: ${puzzle.id} ${usi}`);
        ok = false;
        lineOk = false;
        break;
      }
      state = shogi.applyMove(state, shogi.parseUsiMove(usi));
    }
    if (
      lineOk &&
      (!shogi.isInCheck(state, state.turn) ||
        shogi.generateLegalMoves(state, state.turn).length > 0)
    ) {
      console.error(`tsume line does not end in mate: ${puzzle.id}`);
      ok = false;
    }
    continue;
  }
  const state = buildPuzzleState(puzzle);
  const depth = tsume.tsumeDepthFromDifficulty(puzzle.difficulty);
  const validation = tsume.validateTsumePosition(state, puzzle.answer, depth);
  if (
    !validation.answerLegal ||
    !validation.answerIsCheck ||
    !validation.answerMates ||
    !validation.uniqueFirstMove
  ) {
    console.error(
      `invalid tsume puzzle: ${puzzle.id} depth=${depth} validation=${JSON.stringify(
        validation
      )}`
    );
    ok = false;
  }
  if (depth > 1) {
    const shorter = tsume.validateTsumePosition(state, "", depth - 2);
    if (shorter.winningMoves.length > 0) {
      console.error(
        `tsume puzzle is shorter than declared: ${puzzle.id} depth=${depth} shorter=${JSON.stringify(
          shorter.winningMoves
        )}`
      );
      ok = false;
    }
  }
}

if (!ok) process.exit(1);
console.log(`learning data ok: ${lessons.length} lessons, ${puzzles.length} tsume seed puzzles`);
