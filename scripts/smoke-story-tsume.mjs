import fs from "node:fs";
import assert from "node:assert/strict";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve("dist");
const port = Number(process.env.SMOKE_PORT ?? 4193);

const contentTypes = {
  ".css": "text/css",
  ".html": "text/html",
  ".js": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
};

const server = http.createServer((request, response) => {
  let pathname = decodeURIComponent(new URL(request.url ?? "/", "http://local").pathname).replace(/^\/syogi-story-trainer\//, "/");
  if (pathname === "/") {
    pathname = "/index.html";
  }

  const filePath = path.join(root, pathname);
  if (!filePath.startsWith(root)) {
    response.writeHead(403);
    response.end("forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      fs.readFile(path.join(root, "index.html"), (fallbackError, fallback) => {
        if (fallbackError) {
          response.writeHead(404);
          response.end("not found");
          return;
        }
        response.setHeader("content-type", "text/html");
        response.end(fallback);
      });
      return;
    }

    response.setHeader("content-type", contentTypes[path.extname(filePath)] ?? "application/octet-stream");
    response.end(data);
  });
});

if (!process.env.APP_URL) await new Promise(resolve => server.listen(port, "127.0.0.1", resolve));
{
  let browser;
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE_PATH || undefined });
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await page.goto(process.env.APP_URL ?? `http://127.0.0.1:${port}`, { waitUntil: "networkidle" });

    const tabs = await page.locator(".tabs button").allTextContents();
    await page.getByRole("button", { name: "ストーリー", exact: true }).click();
    await page.locator(".storyChapterCard").first().waitFor();
    const storyCards = await page.locator(".storyChapterCard").count();
    await page.getByRole("button", { name: "章の教材を開く", exact: true }).click();
    const openedLessonTitle = await page.locator(".lessonHero h2").textContent();
    await page.getByRole("button", { name: "詰将棋", exact: true }).click();
    await page.locator(".tsumePuzzleList button").first().waitFor();
    const tsumePuzzles = await page.locator(".tsumePuzzleList button").count();
    const tsumeBoard = await page.locator(".tsumeLayout .boardGrid").boundingBox();
    const tsumeValidation = await page.locator(".tsumeValidation").textContent();
    assert(storyCards >= 4 && openedLessonTitle?.trim());
    assert(tsumePuzzles >= 30 && tsumeBoard?.width > 200);

    await page.screenshot({ path: "reports/story-tsume-smoke.png", fullPage: true });
    console.log(JSON.stringify({
      tabs,
      storyCards,
      openedLessonTitle,
      tsumePuzzles,
      hasTsumeBoard: Boolean(tsumeBoard),
      tsumeValidation
    }, null, 2));
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    if (browser) {
      await browser.close();
    }
    if (server.listening) server.close();
  }
}
