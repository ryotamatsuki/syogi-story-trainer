import { chromium } from "@playwright/test";
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { readFile } from "node:fs/promises";
import { writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";

const port = Number(process.env.APP_PORT ?? 4173);
const baseUrl = process.env.APP_URL ?? `http://127.0.0.1:${port}`;
await mkdir("reports", { recursive: true });

const server = process.env.APP_URL ? null : await startStaticServer(port);

const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });

await page.goto(baseUrl, { waitUntil: "networkidle" });
const title = await page.locator(".brand span").textContent();
const squareCount = await page.locator(".square").count();
if (title !== "将棋ストーリー道場") {
  throw new Error(`Unexpected title: ${title}`);
}
if (squareCount !== 81) {
  throw new Error(`Expected 81 board squares, got ${squareCount}`);
}

await page.locator('.square[aria-label^="2七"]').click();
await page.locator('.square[aria-label^="2六"]').click();
await page.waitForFunction(() => {
  const status = document.querySelector(".statusPanel")?.textContent ?? "";
  return (
    document.querySelectorAll(".moveList li").length >= 2 &&
    status.includes("先手") &&
    !status.includes("CPU思考中")
  );
});
await page.locator('.square[aria-label^="7七"]').click();
await page.locator('.square[aria-label^="7六"]').click();
await page.waitForFunction(() => document.querySelectorAll(".moveList li").length >= 3);
await page.screenshot({ path: "reports/play-smoke.png", fullPage: true });

await page.getByRole("button", { name: "新しい対局", exact: true }).click();
await page.getByLabel("あなたの手番").selectOption("white");
await page.getByRole("button", { name: "対局開始", exact: true }).click();
await page.waitForFunction(() => {
  const status = document.querySelector(".statusPanel")?.textContent ?? "";
  return (
    document.querySelectorAll(".moveList li").length >= 1 &&
    status.includes("後手") &&
    !status.includes("CPU思考中")
  );
});

await page.getByRole("button", { name: "レビュー" }).click();
await page.getByRole("button", { name: "親向け", exact: true }).click();
await page.waitForFunction(() => {
  const table = document.querySelector(".moveReviewTable");
  const summary = document.querySelector(".reviewSummary")?.textContent ?? "";
  const graph = document.querySelector(".scoreLineGraph");
  const zeroLine = document.querySelector(".zeroLine");
  const scoreLine = document.querySelector(".scoreLine");
  const labels = document.querySelector(".lineGraphCard")?.textContent ?? "";
  return (
    Boolean(table) &&
    summary.includes("解析対象") &&
    Boolean(graph) &&
    Boolean(zeroLine) &&
    Boolean(scoreLine) &&
    labels.includes("先手有利") &&
    labels.includes("後手有利")
  );
});

await page.getByRole("button", { name: "検討" }).click();
await page.waitForSelector(".analysisLayout");
await page.waitForFunction(() => {
  const score = document.querySelector(".analysisScore")?.textContent ?? "";
  const candidates = document.querySelectorAll(".analysisCandidate");
  return score.length > 0 && candidates.length > 0;
});
await page.locator(".analysisCandidate").first().click();
await page.waitForFunction(() => {
  const variation = document.querySelector(".variationLine")?.textContent ?? "";
  return variation.length > 0 && document.querySelectorAll(".variationLine li").length === 1;
});
const sampleGamePath = join(process.cwd(), "reports", "sample-game.json");
await writeFile(
  sampleGamePath,
  JSON.stringify({
    startedFrom: "startpos",
    moves: [{ usi: "7g7f" }, { usi: "3c3d" }]
  })
);
await page.locator('input[aria-label="棋譜JSON読み込み"]').setInputFiles(sampleGamePath);
await page.waitForFunction(() => {
  const header = document.querySelector(".analysisHeader")?.textContent ?? "";
  const position = document.querySelector(".analysisPosition")?.textContent ?? "";
  return header.includes("2手目 / 2手") && position.includes("3四歩");
});
await page.waitForTimeout(600);
const importedHeader = await page.locator(".analysisHeader").textContent();
if (!importedHeader?.includes("2手目 / 2手")) {
  throw new Error(`Imported game advanced unexpectedly: ${importedHeader}`);
}
await page.screenshot({ path: "reports/analysis-smoke.png", fullPage: true });

await page.getByRole("button", { name: "レッスン" }).click();
await page.waitForSelector(".lessonHero");
await page.getByRole("tab", { name: "相掛かり棒銀", exact: true }).click();
const lessonTitle = await page.locator(".lessonHero h2").textContent();
if (lessonTitle !== "相掛かり棒銀") {
  throw new Error(`Unexpected lesson title: ${lessonTitle}`);
}

const optionLabels = await page.locator(".optionGrid button").allTextContents();
if (optionLabels.some((label) => /[1-9][a-i][1-9][a-i]/.test(label))) {
  throw new Error(`Lesson options still expose USI notation: ${optionLabels.join(", ")}`);
}
if (!optionLabels.includes("2六歩")) {
  throw new Error(`Expected Japanese lesson option label. Got: ${optionLabels.join(", ")}`);
}
await page.getByRole("button", { name: "7六歩", exact: true }).click();
await page.waitForFunction(() => {
  const feedback = document.querySelector(".feedback")?.textContent ?? "";
  const buttons = [...document.querySelectorAll(".optionGrid button")];
  return feedback.includes("選び直せます") && buttons.some((button) => !button.disabled);
});
await page.getByRole("button", { name: "2六歩", exact: true }).click();
await page.waitForFunction(() => {
  const nextButton = [...document.querySelectorAll("button")].find(
    (button) => button.textContent?.trim() === "次へ"
  );
  return nextButton && !nextButton.disabled;
});
await page.getByRole("button", { name: "次へ", exact: true }).click();
await page.waitForFunction(() => {
  const options = [...document.querySelectorAll(".optionGrid button")].map((button) =>
    button.textContent?.trim()
  );
  return options.includes("2五歩");
});
await page.screenshot({ path: "reports/lesson-smoke.png", fullPage: true });

await page.getByRole("button", { name: "設定" }).click();
await page.waitForSelector(".settingsPanel");
await page.waitForFunction(() => {
  const text = document.querySelector(".settingsPanel")?.textContent ?? "";
  const evalInput = [...document.querySelectorAll("label")].some((label) =>
    label.textContent?.includes("評価関数フォルダ")
  );
  return text.includes("MultiPV") && text.includes("ブラウザ版はやねうら王 Wasm で対局・検討できます。") && !evalInput;
});
await page.screenshot({ path: "reports/settings-smoke.png", fullPage: true });

await browser.close();
server?.close();
console.log("smoke_ok");

async function startStaticServer(port) {
  const root = normalize(join(process.cwd(), "dist"));
  const mimeTypes = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".svg": "image/svg+xml",
    ".json": "application/json; charset=utf-8"
  };
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url ?? "/", `http://127.0.0.1:${port}`);
      const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
      const target = normalize(join(root, pathname));
      if (!target.startsWith(root)) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
      }
      const body = await readFile(target);
      response.writeHead(200, {
        "content-type": mimeTypes[extname(target)] ?? "application/octet-stream"
      });
      response.end(body);
    } catch {
      const fallback = await readFile(join(root, "index.html"));
      response.writeHead(200, { "content-type": mimeTypes[".html"] });
      response.end(fallback);
    }
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  return server;
}
