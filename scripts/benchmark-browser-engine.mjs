// Measure real moves with a fresh Chromium context on every trial.
// APP_URL=... BROWSER_EXECUTABLE_PATH=... RUNS=3 FIRST_MOVE_DELAY_MS=0 node scripts/benchmark-browser-engine.mjs
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const url = process.env.APP_URL || "https://ryotamatsuki.github.io/syogi-story-trainer/";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.BROWSER_EXECUTABLE_PATH || undefined,
  ...(process.env.BROWSER_PROXY ? { proxy: { server: process.env.BROWSER_PROXY } } : {})
});
try {
  for (let run = 1; run <= Number(process.env.RUNS || 3); run++) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 940 },
      ignoreHTTPSErrors: process.env.BROWSER_IGNORE_HTTPS_ERRORS === "1"
    });
    try {
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      const finished = [];
      const errors = [];
      page.on("requestfinished", (request) => {
        if (request.url().includes("/yaneuraou/")) {
          finished.push(request.sizes().then((sizes) => ({
            file: new URL(request.url()).pathname.split("/").pop(),
            bodyBytes: sizes.responseBodySize, timing: request.timing()
          })).catch(() => null));
        }
      });
      page.on("pageerror", (err) => errors.push(String(err)));
      await page.addInitScript(() => {
        window.__bench = { phases: [] };
        new MutationObserver(() => {
          const m = window.__bench;
          const now = performance.now();
          if (!m.board && document.querySelectorAll(".boardGrid .square").length === 81) m.board = now;
          const engine = document.querySelector("[data-engine-phase]");
          const phase = engine?.getAttribute("data-engine-phase");
          if (phase && m.phases.at(-1)?.phase !== phase) m.phases.push({ phase, ms: now });
          if (phase === "ready" && !m.ready) {
            m.ready = now;
            m.worker = JSON.parse(engine.getAttribute("data-engine-metrics") || "{}");
          }
          const moves = document.querySelectorAll(".moveList li");
          if (moves.length >= 1 && !m.move) m.move = now;
          const status = document.querySelector(".statusPanel")?.textContent || "";
          if (moves.length >= 2 && status.includes("やねうら王 Wasm が指しました。") && !m.reply) m.reply = now;
        }).observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
      });
      await page.goto(url, { waitUntil: "domcontentloaded" });
      const from = page.getByRole("button", { name: "2七 先手 歩", exact: true });
      await from.waitFor();
      if (Number(process.env.FIRST_MOVE_DELAY_MS)) await page.waitForTimeout(Number(process.env.FIRST_MOVE_DELAY_MS));
      await from.click();
      await page.getByRole("button", { name: "2六 空き", exact: true }).click();
      await page.waitForFunction(() => window.__bench.reply, undefined, { timeout: 60000 });
      const marks = await page.evaluate(() => window.__bench);
      const requests = (await Promise.all(finished)).filter(Boolean);
      const moves = await page.locator(".moveList li").allTextContents();
      assert.equal(moves.length, 2);
      assert.equal(errors.length, 0, errors.join("\n"));
      console.log(JSON.stringify({ run, marks, moves, requests, errors }));
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
