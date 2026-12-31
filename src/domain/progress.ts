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

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson<T>(key: string, value: T) {
  localStorage.setItem(key, JSON.stringify(value, null, 2));
  persistToTauriStore(key, value);
  window.dispatchEvent(new CustomEvent(PROGRESS_EVENT, { detail: { key } }));
}

export function recordGameResult(result: string | undefined, moveCount: number) {
  if (!result) return;
  const current = readJson<GameStats>(progressKeys.gameStats, {
    games: 0,
    wins: 0,
    losses: 0,
    resigns: 0,
    totalMoves: 0
  });
  const isWin = result.includes("先手") || result.includes("後手");
  const next: GameStats = {
    ...current,
    games: current.games + 1,
    wins: current.wins + (isWin ? 1 : 0),
    losses: current.losses + (isWin ? 0 : 1),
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
