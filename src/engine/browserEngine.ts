import type { EngineLine, EngineMoveResult } from "./engineClient";

let worker: Worker | undefined;
let queue: Promise<unknown> = Promise.resolve();

function send(position?: string, moveTimeMs = 800, multiPV = 1): Promise<string[]> {
  const result = queue.then(() => new Promise<string[]>((resolve, reject) => {
    const active = worker ??= new Worker(`${import.meta.env.BASE_URL}yaneuraou/engine-worker.js`);
    const cleanup = () => {
      clearTimeout(timeout);
      active.onmessage = null;
      active.onerror = null;
    };
    const fail = (message: string) => {
      cleanup();
      active.terminate();
      worker = undefined;
      reject(new Error(message));
    };
    const timeout = setTimeout(() => fail("やねうら王 Wasm の応答がタイムアウトしました。"), 45_000);
    active.onmessage = ({ data }) => {
      if (data.error) {
        fail(data.error);
        return;
      }
      cleanup();
      resolve(data.lines);
    };
    active.onerror = ({ message }) => fail(message || "やねうら王 Wasm を起動できません。");
    active.postMessage({
      position,
      moveTimeMs: Math.max(50, Math.min(5000, Math.round(moveTimeMs) || 800)),
      multiPV: Math.max(1, Math.min(10, Math.round(multiPV) || 1))
    });
  }));
  queue = result.catch(() => undefined);
  return result;
}

export async function testBrowserEngine(): Promise<void> {
  await send();
}

export async function searchBrowserEngine(
  position: string,
  moveTimeMs: number,
  multiPV: number
): Promise<EngineMoveResult> {
  const lines = await send(position, moveTimeMs, multiPV);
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
      mate: fields[scoreIndex + 1] === "mate" ? score : undefined
    });
  }
  return { bestmove, ponder, info, source: "usi", message: "やねうら王 Wasm が指しました。" };
}
