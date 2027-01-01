export const PROGRESS_EVENT = "syogi-story-trainer.progress-updated";

export const progressKeys = {
  lesson: "syogi-story-trainer.lesson-progress",
  tsume: "syogi-story-trainer.tsume-progress",
  story: "syogi-story-trainer.story-progress",
  gameStats: "syogi-story-trainer.game-stats",
  reviewTsume: "syogi-story-trainer.review-tsume",
  reviewArchive: "syogi-story-trainer.review-archive",
  weaknesses: "syogi-story-trainer.weaknesses",
  nextGameFocus: "syogi-story-trainer.next-game-focus"
} as const;

export interface GameStats {
  games: number;
  wins: number;
  losses: number;
  resigns: number;
  totalMoves: number;
  firstWinAt?: string;
  lastPlayedAt?: string;
}

// A blocked store must not make the first board unusable. Keep only writes
// from this tab in memory and warn before navigation can lose them. Never
// overwrite an older save that this session was not allowed to read.
const unsaved = new Map<string,string>();
const unreadable = new Set<string>();
export const hasUnsavedProgress = () => unsaved.size > 0;
// Retry only writes whose original data was readable. Never overwrite an unknown save.
export function retryUnsavedProgress() {
  for (const [key, raw] of [...unsaved]) {
    if (unreadable.has(key)) continue;
    writeJson(key, JSON.parse(raw));
  }
}
export function subscribeToProgress(onChange: () => void) {
  window.addEventListener(PROGRESS_EVENT, onChange);
  return () => window.removeEventListener(PROGRESS_EVENT, onChange);
}
export function readJson<T>(key: string, fallback: T): T {
  let raw = unsaved.get(key);
  if (raw === undefined) {
    try { raw = localStorage.getItem(key) ?? undefined; }
    catch { unreadable.add(key); return fallback; }
  }
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson<T>(key: string, value: T) {
  const raw = JSON.stringify(value, null, 2);
  try {
    if (unreadable.has(key)) throw new Error("Progress unavailable");
    localStorage.setItem(key, raw);
    unsaved.delete(key);
    void persistToTauriStore(key, value);
  } catch {
    unsaved.set(key, raw);
  }
  window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: { key } }));
  return !unsaved.has(key);
}

export function recordGameResult(result: string, moveCount: number, player?: string, noMoveWinner?: string) {
  if (!result || !moveCount) return;
  const current = readJson<GameStats>(progressKeys.gameStats, {
    games: 0,
    wins: 0,
    losses: 0,
    resigns: 0,
    totalMoves: 0
  });
  // Human-vs-human games and repetitions don't identify a personal win.
  const winner = result==="合法手なし" ? noMoveWinner : /^(先手|後手)の勝ち/.exec(result)?.[1];
  const isWin = Boolean(player && winner===player);
  const isLoss = Boolean(player && winner && winner!==player);
  const next: GameStats = {
    ...current,
    games: current.games + 1,
    wins: current.wins + (isWin ? 1 : 0),
    losses: current.losses + (isLoss ? 1 : 0),
    resigns: current.resigns + (result.includes("投了") ? 1 : 0),
    totalMoves: current.totalMoves + moveCount,
    firstWinAt: current.firstWinAt ?? (isWin ? new Date().toISOString() : undefined),
    lastPlayedAt: new Date().toISOString()
  };
  writeJson(progressKeys.gameStats, next);
}

async function persistToTauriStore<T>(key: string, value: T) {
  if (typeof window === "undefined" || !window.__TAURI_INTERNALS__) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("save_app_data", { key, value });
  } catch {
    // localStorage remains the immediate source of truth in browser-compatible flows.
  }
}
