import {
  GameState,
  Move,
  PieceKind,
  describeMove,
  generateLegalMoves,
  isInCheck,
  moveToUsi,
  otherColor,
  parseUsiMove,
  toSfen
} from "../domain/shogi";
import { searchBrowserEngine, testBrowserEngine } from "./browserEngine";
import type { Handicap } from "../domain/handicap";

export interface EngineSettings {
  enginePath: string;
  workingDirectory: string;
  evalDirectory?: string;
  preset: string;
  threads: number;
  hashMB: number;
  moveTimeMs: number;
  multiPV: number;
  randomness: number;
  ponder: boolean;
  characterStyle: "balanced" | "attack" | "defense";
  handicap: Handicap;
  lightweightEval: boolean;
  showHintsDuringGame: boolean;
  showEvalDuringGame: boolean;
  reuseEngineProcess: boolean;
  autoQuitEngine: boolean;
  lastConnectionTestAt?: string;
  connectionStatus?: "unknown" | "ok" | "warning" | "error";
}

export interface EngineCandidate {
  path: string;
  workingDirectory: string;
  label: string;
}

export interface EngineLine {
  depth?: number;
  scoreCp?: number;
  mate?: number;
  pv?: string[];
  multipv?: number;
  bound?: boolean;
}

export interface EngineMoveResult {
  bestmove: string;
  ponder?: string;
  info?: EngineLine[];
  source: "usi" | "fallback";
  message?: string;
}

export interface EngineAnalysisCandidate {
  move: Move;
  label: string;
  usi: string;
  scoreBlack?: number;
  scoreForMover?: number;
  scoreText: string;
  depth?: number;
  mate?: number;
  multipv: number;
  pv: string[];
}

export interface EngineTestResult {
  ok: boolean;
  severity: "success" | "warning" | "error";
  message: string;
  details: string[];
  settings?: EngineSettings;
}

export const defaultEngineSettings: EngineSettings = {
  enginePath:
    "C:\\Users\\Owner\\Desktop\\workspace_new\\proj_4_syogi\\yaneuraou-V900-git-win64-all\\NNUE_halfkp_256x2_32_32\\YaneuraOu_NNUE_halfkp_256x2_32_32-V900Git_AVX2.exe",
  workingDirectory:
    "C:\\Users\\Owner\\Desktop\\workspace_new\\proj_4_syogi\\yaneuraou-V900-git-win64-all\\NNUE_halfkp_256x2_32_32",
  evalDirectory:
    "C:\\Users\\Owner\\Desktop\\workspace_new\\proj_4_syogi\\yaneuraou-V900-git-win64-all\\NNUE_halfkp_256x2_32_32\\eval",
  preset: "normal",
  threads: 1,
  hashMB: 256,
  moveTimeMs: 800,
  multiPV: 1,
  randomness: 0.15,
  ponder: false,
  characterStyle: "balanced",
  handicap: "none",
  lightweightEval: true,
  showHintsDuringGame: true,
  showEvalDuringGame: true,
  reuseEngineProcess: true,
  autoQuitEngine: true,
  connectionStatus: "unknown"
};

const SETTINGS_KEY = "syogi-story-trainer.engine-settings";

export function loadLocalEngineSettings(): EngineSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultEngineSettings;
    const parsed = JSON.parse(raw) as Partial<EngineSettings> & {
      hashMb?: number;
      multiPv?: number;
    };
    return {
      ...defaultEngineSettings,
      ...parsed,
      hashMB: parsed.hashMB ?? parsed.hashMb ?? defaultEngineSettings.hashMB,
      multiPV: parsed.multiPV ?? parsed.multiPv ?? defaultEngineSettings.multiPV,
      randomness: parsed.randomness ?? defaultEngineSettings.randomness
    };
  } catch {
    return defaultEngineSettings;
  }
}

export function saveLocalEngineSettings(settings: EngineSettings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings, null, 2));
}

export async function discoverEngines(): Promise<EngineCandidate[]> {
  if (isTauriRuntime()) {
    try {
      return await invokeTauri<EngineCandidate[]>("discover_engines", {
        root: "C:/Users/Owner/Desktop/workspace_new/proj_4_syogi/yaneuraou-V900-git-win64-all"
      });
    } catch {
      return [];
    }
  }
  return [];
}

export async function testEngine(
  settings: EngineSettings
): Promise<EngineTestResult> {
  if (isTauriRuntime()) {
    const result = await invokeTauri<EngineTestResult>("test_engine", { settings });
    if (result.settings) {
      result.settings = { ...defaultEngineSettings, ...result.settings };
      saveLocalEngineSettings(result.settings);
    }
    return result;
  }

  let errorMessage: string | undefined;
  try {
    await testBrowserEngine();
  } catch (error) {
    errorMessage = String(error);
  }
  const browserSettings: EngineSettings = {
    ...settings,
    connectionStatus: errorMessage ? "error" : "ok",
    lastConnectionTestAt: new Date().toISOString()
  };
  saveLocalEngineSettings(browserSettings);
  return {
    ok: !errorMessage,
    severity: errorMessage ? "error" : "success",
    message: errorMessage ? "やねうら王 Wasm を起動できません。" : "やねうら王 Wasm に接続しました。",
    details: errorMessage ? [errorMessage] : [],
    settings: browserSettings
  };
}

export async function requestBestMove(
  state: GameState,
  settings: EngineSettings,
  { extendedSearch = false }: { extendedSearch?: boolean } = {}
): Promise<EngineMoveResult> {
  const moves = state.history.map((record) => record.usi);
  const moveTimeMs = extendedSearch ? Math.max(10_000, settings.moveTimeMs) : settings.moveTimeMs;
  if (isTauriRuntime() && settings.enginePath.trim().length > 0) {
    try {
      const result = await invokeTauri<EngineMoveResult>("get_bestmove", {
        settings,
        moves,
        moveTimeMs,
        positionSfen: state.initialSfen
      });
      return {
        ...result,
        message: result.message ?? summarizeEngineResult(result)
      };
    } catch (error) {
      return {
        bestmove: moveToUsi(chooseFallbackMove(state, settings)),
        source: "fallback",
        message:
          error instanceof Error
            ? error.message
            : `エンジン呼び出しに失敗したため、練習CPUで指しました。${String(error)}`
      };
    }
  }

  if (!isTauriRuntime()) {
    try {
      return await searchBrowserEngine(
        `position sfen ${toSfen(state)}`,
        moveTimeMs,
        settings.multiPV,
        extendedSearch ? 10_000 : undefined
      );
    } catch {
      return {
        bestmove: moveToUsi(chooseFallbackMove(state, settings)),
        source: "fallback",
        message: "やねうら王 Wasm を利用できなかったため、練習CPUが指しました。"
      };
    }
  }

  return {
    bestmove: moveToUsi(chooseFallbackMove(state, settings)),
    source: "fallback",
    message: "練習CPUが指しました。"
  };
}

export async function analyzeGamePosition(
  state: GameState,
  settings: EngineSettings,
  moveTimeMs: number,
  searchMove?: string
): Promise<EngineMoveResult> {
  if (searchMove && !generateLegalMoves(state).some(move => moveToUsi(move) === searchMove)) {
    throw new Error("解析対象の指し手が合法手ではありません。");
  }
  const sfen = toSfen(state);
  if (isTauriRuntime()) {
    if (!settings.enginePath.trim()) throw new Error("設定でやねうら王を指定してください。");
    return invokeTauri<EngineMoveResult>("get_bestmove", {
      settings: { ...settings, multiPV: 1 },
      moves: [],
      positionSfen: sfen,
      searchMove,
      moveTimeMs
    });
  }
  return searchBrowserEngine(`position sfen ${sfen}`, moveTimeMs, 1, undefined, searchMove);
}

export async function requestEngineAnalysis(
  moves: string[],
  settings: EngineSettings,
  moveTimeMs = Math.max(250, Math.min(settings.moveTimeMs, 1200)),
  minimumMultiPV = 3,
  initialSfen?: string
): Promise<EngineMoveResult> {
  const analysisSettings: EngineSettings = {
    ...settings,
    multiPV: Math.max(settings.multiPV, minimumMultiPV)
  };

  if (isTauriRuntime() && analysisSettings.enginePath.trim().length > 0) {
    const result = await invokeTauri<EngineMoveResult>("get_bestmove", {
      settings: analysisSettings,
      moves,
      moveTimeMs,
      positionSfen: initialSfen
    });
    return {
      ...result,
      message: result.message ?? summarizeEngineResult(result)
    };
  }

  if (!isTauriRuntime()) {
    if (!moves.every((move) => /^(?:[1-9][a-i][1-9][a-i]\+?|[PLNSGBR]\*[1-9][a-i])$/.test(move))) {
      throw new Error("棋譜に不正な指し手が含まれています。");
    }
    const base = initialSfen ? `sfen ${initialSfen}` : "startpos";
    const position = `position ${base}${moves.length ? ` moves ${moves.join(" ")}` : ""}`;
    return searchBrowserEngine(position, moveTimeMs, analysisSettings.multiPV);
  }

  return {
    bestmove: "resign",
    source: "fallback",
    info: [],
    message: "設定画面でやねうら王の実行ファイルを指定してください。"
  };
}

export function engineLinesToCandidates(
  state: GameState,
  result: EngineMoveResult
): EngineAnalysisCandidate[] {
  const legalMoves = generateLegalMoves(state, state.turn);
  const latestByMultiPV = new Map<number, EngineLine>();

  for (const line of result.info ?? []) {
    const multipv = line.multipv ?? 1;
    if (line.pv?.length) {
      latestByMultiPV.set(multipv, line);
    }
  }

  if (latestByMultiPV.size === 0 && result.bestmove && result.bestmove !== "resign") {
    latestByMultiPV.set(1, { multipv: 1, pv: [result.bestmove] });
  }

  return [...latestByMultiPV.entries()]
    .sort(([left], [right]) => left - right)
    .map(([multipv, line]) => {
      const usi = line.pv?.[0] ?? "";
      const move = matchLegalMove(legalMoves, usi);
      if (!move) return undefined;
      const scoreBlack = scoreLineForBlack(state, line);
      const scoreForMover =
        scoreBlack === undefined
          ? undefined
          : state.turn === "black"
            ? scoreBlack
            : -scoreBlack;
      const candidate: EngineAnalysisCandidate = {
        move,
        label: describeMove(state, move),
        usi: moveToUsi(move),
        scoreBlack,
        scoreForMover,
        scoreText: formatEngineScore(state, line),
        depth: line.depth,
        mate: line.mate,
        multipv,
        pv: line.pv ?? []
      };
      return candidate;
    })
    .filter((candidate): candidate is EngineAnalysisCandidate => Boolean(candidate));
}

export function isEngineBridgeAvailable(): boolean {
  return isTauriRuntime();
}

export function chooseFallbackMove(
  state: GameState,
  settings: Pick<EngineSettings, "randomness" | "characterStyle"> = defaultEngineSettings
): Move {
  const legalMoves = generateLegalMoves(state);
  if (legalMoves.length === 0) {
    throw new Error("合法手がありません。");
  }

  const scored = legalMoves.map((move) => {
    const target = state.board[move.to.y][move.to.x];
    let score = 0;
    if (target) score += pieceCaptureValue(target.kind);
    if (move.promote) score += 180;
    if (move.drop) score += dropValue(move.drop);
    const parsedState = simulateMoveForScore(state, move);
    if (isInCheck(parsedState, otherColor(state.turn))) score += 120;
    score += centrality(move.to) * 4;
    if (settings.characterStyle === "attack") {
      if (target) score += 90;
      if (isInCheck(parsedState, otherColor(state.turn))) score += 140;
      if (move.drop) score += 30;
    }
    if (settings.characterStyle === "defense") {
      const ownKingSafe = !isInCheck(parsedState, state.turn);
      score += ownKingSafe ? 90 : -200;
      score -= Math.max(0, 4 - centrality(move.to)) * 8;
    }
    score += Math.random() * 120 * Math.max(0, Math.min(1, settings.randomness));
    return { move, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const topCount = Math.max(1, Math.round(1 + Math.max(0, Math.min(1, settings.randomness)) * 8));
  const top = scored.slice(0, Math.min(topCount, scored.length));
  const index = Math.floor(Math.random() * top.length);
  return top[index].move;
}

export function findEasyEngineMove(state: GameState, result: EngineMoveResult): Move | undefined {
  const [best, ...alternatives] = engineLinesToCandidates(state, result);
  if (best?.scoreForMover === undefined || best.mate !== undefined) return;
  const bestScore = best.scoreForMover;
  return alternatives.find((candidate) =>
    candidate.scoreForMover !== undefined &&
    candidate.mate === undefined &&
    bestScore - candidate.scoreForMover <= 180
  )?.move;
}

export function bestMoveResultToMove(
  state: GameState,
  result: EngineMoveResult
): Move {
  const legalMoves = generateLegalMoves(state);
  try {
    const parsed = parseUsiMove(result.bestmove);
    const parsedUsi = moveToUsi(parsed);
    const match = legalMoves.find((move) => moveToUsi(move) === parsedUsi);
    if (match) return match;
  } catch {
    // USI engines can return resign/win or an engine-specific token.
  }
  return chooseFallbackMove(state);
}

function simulateMoveForScore(state: GameState, move: Move): GameState {
  const clone: GameState = {
    ...state,
    board: state.board.map((row) => row.map((piece) => (piece ? { ...piece } : null))),
    hands: {
      black: { ...state.hands.black },
      white: { ...state.hands.white }
    },
    history: [...state.history]
  };

  if (move.drop) {
    clone.board[move.to.y][move.to.x] = { color: state.turn, kind: move.drop };
  } else if (move.from) {
    const piece = clone.board[move.from.y][move.from.x];
    clone.board[move.from.y][move.from.x] = null;
    clone.board[move.to.y][move.to.x] = piece
      ? { ...piece, promoted: piece.promoted || move.promote }
      : null;
  }
  clone.turn = otherColor(state.turn);
  return clone;
}

function pieceCaptureValue(kind: PieceKind): number {
  const values: Record<PieceKind, number> = {
    P: 100,
    L: 280,
    N: 300,
    S: 420,
    G: 520,
    B: 850,
    R: 1000,
    K: 10000
  };
  return values[kind];
}

function dropValue(kind: PieceKind): number {
  return kind === "P" ? 25 : 70;
}

function centrality(square: { x: number; y: number }): number {
  return 8 - (Math.abs(square.x - 4) + Math.abs(square.y - 4));
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.__TAURI_INTERNALS__);
}

function matchLegalMove(legalMoves: Move[], usi: string): Move | undefined {
  try {
    const parsed = parseUsiMove(usi);
    const parsedUsi = moveToUsi(parsed);
    return legalMoves.find((move) => moveToUsi(move) === parsedUsi);
  } catch {
    return undefined;
  }
}

function scoreLineForBlack(
  state: GameState,
  line: EngineLine
): number | undefined {
  if (line.scoreCp === undefined) return undefined;
  return state.turn === "black" ? line.scoreCp : -line.scoreCp;
}

function formatEngineScore(state: GameState, line: EngineLine): string {
  if (line.mate !== undefined) {
    const isGoodForSideToMove = line.mate > 0;
    const side =
      isGoodForSideToMove === (state.turn === "black") ? "先手" : "後手";
    return `${side} 詰み${Math.abs(line.mate)}手`;
  }
  const scoreBlack = scoreLineForBlack(state, line);
  if (scoreBlack === undefined) return "評価なし";
  if (Math.abs(scoreBlack) < 30) return "互角 ±0";
  return scoreBlack > 0
    ? `先手 +${scoreBlack}`
    : `後手 +${Math.abs(scoreBlack)}`;
}

function summarizeEngineResult(result: EngineMoveResult): string {
  const latest = [...(result.info ?? [])]
    .reverse()
    .find((line) => line.scoreCp !== undefined || line.mate !== undefined);
  if (!latest) return "やねうら王系エンジンが指しました。";
  if (latest.mate !== undefined) {
    return `やねうら王系エンジンが指しました。詰み評価 ${latest.mate}。`;
  }
  return `やねうら王系エンジンが指しました。評価値 ${latest.scoreCp}。`;
}

async function invokeTauri<T>(command: string, args?: Record<string, unknown>) {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(command, args);
}
