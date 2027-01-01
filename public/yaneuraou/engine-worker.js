/* Single-threaded USI engine. All downloads, decompression and initialization
 * happen in this worker, never on the UI thread. */
const started = performance.now();
const packed = new URL(self.location.href).searchParams.get("packed") === "1"
  && typeof DecompressionStream === "function";
const phase = (value) => self.postMessage({ type: "phase", phase: value });
let pvInterval;

async function readWeight(name) {
  let usePacked = packed;
  let response = await fetch(`./${name}.data${usePacked ? ".packed" : ""}`);
  // A stale or partially deployed static site can still serve the raw weights.
  if (usePacked && response.status === 404) {
    usePacked = false;
    response = await fetch(`./${name}.data`);
  }
  if (!response.ok) throw new Error(`評価ファイルを取得できません (${response.status})`);
  let bytes = 0;
  const data = usePacked
    ? await new Response(response.body.pipeThrough(new TransformStream({
        transform(chunk, controller) {
          bytes += chunk.byteLength;
          controller.enqueue(chunk);
        }
      })).pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
    : await response.arrayBuffer();
  if (!usePacked) bytes = data.byteLength;
  const expected = name === "nn" ? 7711372 : 1003104;
  if (data.byteLength !== expected) throw new Error(`評価ファイルのサイズが不正です: ${name}`);
  return { data: new Uint8Array(data), bytes, packed: usePacked };
}

function commandSession(module, run) {
  const lines = [];
  const receive = (line) => lines.push(line);
  const send = (command) => {
    if (module.postMessage(command) !== 0) throw new Error(`USI: ${command}`);
  };
  module.addMessageListener(receive);
  try {
    run(send, lines);
    return lines;
  } finally {
    module.removeMessageListener(receive);
  }
}

async function initialize() {
  phase("loading");
  // Start fetching the two weights before the synchronous JS import and
  // overlap them with Wasm download/compilation.
  const weightsPromise = Promise.all(["nn", "progress"].map(readWeight));
  weightsPromise.catch(() => {}); // importScripts may fail independently.
  importScripts("./yaneuraou.mini.js");
  let wasmReadyMs, evalReadyMs;
  const [module, weights] = await Promise.all([
    YaneuraOu_Mini({ locateFile: (file) => new URL(file, self.location.href).href })
      .then((value) => { wasmReadyMs = performance.now() - started; return value; }),
    weightsPromise.then((value) => { evalReadyMs = performance.now() - started; return value; })
  ]);
  phase("initializing");
  module.FS.mkdir("/eval");
  module.FS.writeFile("/eval/nn.bin", weights[0].data);
  module.FS.writeFile("/eval/progress.bin", weights[1].data);
  commandSession(module, (send, lines) => {
    send("usi");
    if (!lines.includes("usiok")) throw new Error("USI の初期化に失敗しました。");
    pvInterval = lines.find(line => line.startsWith("option name PvInterval "))?.match(/default (\d+) min 0\b/)?.[1];
    send("setoption name USI_Hash value 32");
    send("setoption name BookFile value no_book");
    send("setoption name FV_SCALE value 24");
    send("isready");
    if (!lines.includes("readyok")) throw new Error("評価データを初期化できません。");
    send("usinewgame");
  });
  self.postMessage({
    type: "ready",
    metrics: {
      packed: weights.every((file) => file.packed),
      evaluationBytes: weights.reduce((sum, file) => sum + file.bytes, 0),
      wasmReadyMs,
      evalReadyMs,
      readyMs: performance.now() - started
    }
  });
  return module;
}

const engine = initialize();
engine.catch((error) => self.postMessage({ type: "error", error: String(error) }));

self.onmessage = async ({ data: { position, moveTimeMs, multiPV, searchMove } }) => {
  try {
    const module = await engine;
    const lines = commandSession(module, (send, lines) => {
      send(`setoption name MultiPV value ${multiPV}`);
      // For the chapter's eight-line search, keep the last completed
      // iteration even if the engine times out partway through the next.
      // Restore the engine's advertised default for ordinary play.
      if (pvInterval) send(`setoption name PvInterval value ${multiPV === 8 ? 0 : pvInterval}`);
      send(position);
      send(`go movetime ${moveTimeMs}${searchMove ? ` searchmoves ${searchMove}` : ""}`);
      if (!lines.some((line) => line.startsWith("bestmove "))) {
        throw new Error("やねうら王から指し手が返りませんでした。");
      }
    });
    self.postMessage({ type: "result", lines });
  } catch (error) {
    self.postMessage({ type: "error", error: String(error) });
  }
};
