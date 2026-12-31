import type { EngineLine, EngineMoveResult } from "./engineClient";

export type BrowserEnginePhase = "idle" | "loading" | "initializing" | "ready" | "failed";

interface StartupMetrics {
  packed: boolean;
  evaluationBytes: number;
  wasmReadyMs: number;
  evalReadyMs: number;
  readyMs: number;
}

interface BrowserEngineStatus {
  phase: BrowserEnginePhase;
  metrics?: StartupMetrics;
}

let status: BrowserEngineStatus = { phase: "idle" };
const listeners = new Set<() => void>();
let worker: Worker | undefined;
let startup: Promise<Worker> | undefined;
let queue: Promise<unknown> = Promise.resolve();

export const getBrowserEngineStatus = () => status;
export function subscribeBrowserEngine(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function setStatus(phase: BrowserEnginePhase, metrics?: StartupMetrics) {
  status = { phase, metrics };
  listeners.forEach((listener) => listener());
}

// One shared startup promise, including for settings tests and queued searches.
// Failures stay latched until explicit retry, so every CPU turn can fall back
// immediately rather than repeatedly downloading or waiting for a timeout.
export function startBrowserEngine(retry = false): Promise<Worker> {
  if (retry && status.phase === "failed") startup = undefined;
  if (startup) return startup;

  setStatus("loading");
  startup = new Promise<Worker>((resolve, reject) => {
    let active: Worker;
    let timeout: ReturnType<typeof setTimeout>;
    let pending: { resolve: (lines: string[]) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> } | undefined;
    const fail = (message: string) => {
      if (active && worker !== active) return; // Ignore a retired worker.
      clearTimeout(timeout);
      const error = new Error(message);
      if (pending) {
        clearTimeout(pending.timer);
        pending.reject(error);
        pending = undefined;
      }
      active?.terminate();
      worker = undefined;
      setStatus("failed");
      reject(error);
      // If startup already resolved, future requests must still reject.
      startup = Promise.reject(error);
      startup.catch(() => undefined);
    };
    try {
      // Query flag distinguishes this protocol from a cached older Worker.
      active = new Worker(`${import.meta.env.BASE_URL}yaneuraou/engine-worker.js?v=3&packed=${import.meta.env.MODE === "pages" ? 1 : 0}`);
      worker = active;
      timeout = setTimeout(() => fail("やねうら王 Wasm の起動がタイムアウトしました。"), 45_000);
      active.onerror = ({ message }) => fail(message || "やねうら王 Wasm を起動できません。");
      active.onmessageerror = () => fail("やねうら王 Wasm の応答を読み取れません。");
      active.onmessage = ({ data }) => {
        if (worker !== active) return;
        if (data.type === "phase") {
          setStatus(data.phase);
        } else if (data.type === "ready") {
          clearTimeout(timeout);
          setStatus("ready", data.metrics);
          resolve(active);
        } else if (data.type === "result" && pending) {
          clearTimeout(pending.timer);
          pending.resolve(data.lines);
          pending = undefined;
        } else if (data.type === "error") {
          fail(String(data.error));
        }
      };
      // At most one command is in flight, enforced by the queue below.
      workerSearch = (position, moveTimeMs, multiPV, searchMove) => new Promise<string[]>((resolve, reject) => {
        const timer = setTimeout(() => fail("やねうら王 Wasm の応答がタイムアウトしました。"), 15_000);
        pending = { resolve, reject, timer };
        try {
          active.postMessage({ position, moveTimeMs, multiPV, searchMove });
        } catch (error) {
          fail(String(error));
        }
      });
    } catch (error) {
      fail(String(error));
    }
  });
  startup.catch(() => undefined);
  return startup;
}

let workerSearch: (position: string, moveTimeMs: number, multiPV: number, searchMove?: string) => Promise<string[]>;

function send(position: string, moveTimeMs: number, multiPV: number, maxMoveTimeMs: number, searchMove?: string): Promise<string[]> {
  const result = queue.then(async () => {
    await startBrowserEngine();
    if (status.phase !== "ready") throw new Error("やねうら王 Wasm を利用できません。");
    return workerSearch(position,
      Math.max(50, Math.min(maxMoveTimeMs, Math.round(moveTimeMs) || 800)),
      Math.max(1, Math.min(10, Math.round(multiPV) || 1)),
      searchMove
    );
  });
  queue = result.catch(() => undefined);
  return result;
}

export async function testBrowserEngine(): Promise<void> {
  await startBrowserEngine(true);
}

export async function searchBrowserEngine(
  position: string,
  moveTimeMs: number,
  multiPV: number,
  maxMoveTimeMs = 5000,
  searchMove?: string
): Promise<EngineMoveResult> {
  const lines = await send(position, moveTimeMs, multiPV, maxMoveTimeMs, searchMove);
  const info: EngineLine[] = [];
  let bestmove = "";
  let ponder: string | undefined;
  for (const line of lines) {
    const fields = line.trim().split(/\s+/);
    if (fields[0] === "bestmove") {
      bestmove = fields[1];
      if (fields[2] === "ponder") ponder = fields[3];
    }
    if (fields[0] !== "info" || fields[1] === "string") continue;
    const pvIndex = fields.indexOf("pv");
    if (pvIndex < 0) continue;
    const scoreIndex = fields.indexOf("score");
    const score = Number(fields[scoreIndex + 2]);
    const depthIndex = fields.indexOf("depth");
    const multiPVIndex = fields.indexOf("multipv");
    info.push({
      pv: fields.slice(pvIndex + 1),
      depth: depthIndex < 0 ? undefined : Number(fields[depthIndex + 1]),
      multipv: multiPVIndex < 0 ? 1 : Number(fields[multiPVIndex + 1]),
      scoreCp: fields[scoreIndex + 1] === "cp" ? score : undefined,
      mate: fields[scoreIndex + 1] === "mate" ? score : undefined,
      bound: fields[scoreIndex + 3] === "lowerbound" || fields[scoreIndex + 3] === "upperbound"
    });
  }
  return { bestmove, ponder, info, source: "usi", message: "やねうら王 Wasm が指しました。" };
}
