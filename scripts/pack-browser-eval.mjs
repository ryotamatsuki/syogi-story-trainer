// Pack the original, licensed evaluation assets losslessly for static hosting.
// Keep the raw files in dist for browsers without DecompressionStream.
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import assert from "node:assert/strict";

const root = new URL("../", import.meta.url);
const text = async relative => (await readFile(new URL(relative,root),"utf8")).replace(/\r\n/g,"\n").trim();
const notices = [
  "将棋ストーリー道場　ブラウザ版",
  "やねうら王 WebAssembly の利用条件とソースは yaneuraou/COPYING、yaneuraou/SOURCE.md を参照。",
  "つようら王11mini の著作権表示・MIT許諾文は yaneuraou/EVAL-LICENSE.txt に収録。",
  await text("public/yaneuraou/SOURCE.md")
];
const lock=JSON.parse(await text("package-lock.json"));
for(const [path,info] of Object.entries(lock.packages)){
  if(!path||info.dev||info.optional||info.devOptional)continue;
  assert(info.license==="MIT"||info.license==="Apache-2.0 OR MIT",path+" requires a license review");
  const name=path.replace(/^node_modules\//,"");
  const license=await text(path+(name==="@tauri-apps/api"?"/LICENSE_MIT":"/LICENSE"));
  assert(license.includes("Permission is hereby granted"),name);
  notices.push(name+" "+info.version+" (MIT)\n"+license);
}
await writeFile(new URL("dist/THIRD_PARTY_NOTICES.txt",root),notices.join("\n\n")+"\n");

for (const name of ["nn", "progress"]) {
  const path = new URL(`../dist/yaneuraou/${name}.data`, import.meta.url);
  const raw = await readFile(path);
  const compressed = gzipSync(raw, { level: 9 });
  assert.deepEqual(gunzipSync(compressed), raw);
  // Neutral suffix: GitHub Pages serves the gzip payload as bytes, not as
  // a pre-encoded HTTP representation that fetch would already decompress.
  await writeFile(new URL(`${path.href}.packed`), compressed);
  console.log(`${name}: ${raw.length} -> ${compressed.length} bytes`);
}
