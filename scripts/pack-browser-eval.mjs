// Pack the original, licensed evaluation assets losslessly for static hosting.
// Keep the raw files in dist for browsers without DecompressionStream.
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import assert from "node:assert/strict";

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
