/* Runs the single-threaded engine off the UI thread using the USI protocol. */
importScripts("./yaneuraou.mini.js");

const engine = initialize();
engine.catch(() => {});

async function initialize() {
  const module = await YaneuraOu_Mini({
    locateFile: (file) => new URL(file, self.location.href).href
  });
  const weights = await Promise.all(["nn", "progress"].map(async (name) => {
    const response = await fetch(`./${name}.data`);
    if (!response.ok) throw new Error(`評価ファイルを取得できません (${response.status})`);
    return new Uint8Array(await response.arrayBuffer());
  }));
  module.FS.mkdir("/eval");
  module.FS.writeFile("/eval/nn.bin", weights[0]);
  module.FS.writeFile("/eval/progress.bin", weights[1]);
  return module;
}

let ready = false;
self.onmessage = async ({ data: { position, moveTimeMs, multiPV } }) => {
  try {
    const module = await engine;
    const lines = [];
    const receive = (line) => lines.push(line);
    const send = (command) => {
      if (module.postMessage(command) !== 0) throw new Error(`USI: ${command}`);
    };
    module.addMessageListener(receive);
    try {
      if (!ready) {
        send("usi");
        if (!lines.includes("usiok")) throw new Error("USI の初期化に失敗しました。");
        send("setoption name USI_Hash value 32");
        send("setoption name BookFile value no_book");
        send("setoption name FV_SCALE value 24");
        send("isready");
        if (!lines.includes("readyok")) throw new Error("評価データを初期化できません。");
        send("usinewgame");
        ready = true;
      }
      if (position) {
        send(`setoption name MultiPV value ${multiPV}`);
        send(position);
        send(`go movetime ${moveTimeMs}`);
        if (!lines.some((line) => line.startsWith("bestmove "))) {
          throw new Error("やねうら王から指し手が返りませんでした。");
        }
      }
      self.postMessage({ lines });
    } finally {
      module.removeMessageListener(receive);
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
