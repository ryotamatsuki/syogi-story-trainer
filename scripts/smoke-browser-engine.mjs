// Run against a local Pages build (npm run build:pages).
// APP_URL=http://127.0.0.1:4173/syogi-story-trainer/ node scripts/smoke-browser-engine.mjs
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";

const url = process.env.APP_URL || "http://127.0.0.1:4173/syogi-story-trainer/";
const browser = await chromium.launch({ headless: true, executablePath: process.env.BROWSER_EXECUTABLE_PATH || undefined });
const weightPattern = "**/yaneuraou/*.data.packed";
const timeout = 30_000;

async function openContext(setup) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 940 } });
  const requests = [];
  context.on("request", request => { if (request.url().includes("/yaneuraou/")) requests.push(request.url()); });
  await setup?.(context);
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.locator(".boardGrid .square").first().waitFor();
  assert.equal(await page.locator(".boardGrid .square").count(), 81);
  return { context, page, requests };
}

async function firstMove(page) {
  await page.getByRole("button", { name: "2七 先手 歩", exact: true }).click();
  await page.getByRole("button", { name: "2六 空き", exact: true }).click();
}

async function expectReply(page, source, plies) {
  await page.waitForFunction(({ source, plies }) => (
    document.querySelectorAll(".moveList li").length === plies &&
    document.querySelector(".boardColumn [role=status]:not([data-engine-phase])")?.textContent?.includes(source)
  ), { source, plies }, { timeout });
}

try {
  // Force evaluation downloads to wait while verifying the board is usable.
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const loading = await openContext(context => context.route(weightPattern, async route => {
    await gate;
    await route.continue();
  }));
  try {
    await loading.page.locator('[data-engine-phase="loading"]').waitFor({ timeout });
    await loading.page.waitForFunction(() => document.querySelectorAll(".moveList li").length === 0);
    // Download must begin before any player action.
    await loading.page.waitForTimeout(300);
    assert(loading.requests.some(url => url.includes(".data.packed")));
    await firstMove(loading.page);
    assert.equal(await loading.page.locator(".moveList li").count(), 1);
    assert.equal(await loading.page.locator("[data-engine-phase]").getAttribute("data-engine-phase"), "loading");
    release();
    await loading.page.locator('[data-engine-phase="ready"]').waitFor({ timeout });
    await expectReply(loading.page, "やねうら王 Wasm が指しました。", 2);
    const metrics = JSON.parse(await loading.page.locator("[data-engine-phase]").getAttribute("data-engine-metrics"));
    assert(metrics.packed && metrics.evaluationBytes < 8714476);
    assert.equal(loading.requests.filter(url => url.includes("engine-worker.js")).length, 1);
    console.log("PASS preloading + legal first move during loading + real Wasm reply + one worker", metrics);
  } finally {
    release();
    await loading.context.close();
  }

  // Fail both packed downloads. The first and second practice CPU turns
  // must resolve, and automatic retries must not spawn more workers.
  let failDownloads;
  const failGate = new Promise(resolve => { failDownloads = resolve; });
  const failed = await openContext(context => context.route(weightPattern, async route => {
    await failGate;
    await route.abort();
  }));
  try {
    await failed.page.locator('[data-engine-phase="loading"]').waitFor({ timeout });
    await firstMove(failed.page);
    failDownloads();
    await failed.page.locator('[data-engine-phase="failed"]').waitFor({ timeout });
    await expectReply(failed.page, "練習CPUが指しました。", 2);
    await failed.page.getByRole("button", { name: "7七 先手 歩", exact: true }).click();
    await failed.page.getByRole("button", { name: "7六 空き", exact: true }).click();
    await expectReply(failed.page, "練習CPUが指しました。", 4);
    assert.equal(failed.requests.filter(url => url.includes("engine-worker.js")).length, 1);
    await failed.context.unroute(weightPattern);
    await failed.page.getByRole("button", { name: "再試行", exact: true }).click();
    await failed.page.locator('[data-engine-phase="ready"]').waitFor({ timeout });
    await failed.page.getByRole("button", { name: "新しい対局", exact: true }).click();
    await failed.page.getByRole("button", { name: "対局開始", exact: true }).click();
    await firstMove(failed.page);
    await expectReply(failed.page, "やねうら王 Wasm が指しました。", 2);
    assert.equal(failed.requests.filter(url => url.includes("engine-worker.js")).length, 2);
    console.log("PASS failed startup + two practice CPU turns + explicit retry + real Wasm reply");
  } finally {
    failDownloads();
    await failed.context.close();
  }

  const raw = await openContext(context => context.route(weightPattern, route => route.fulfill({ status: 404, body: "Not found" })));
  try {
    await raw.page.locator('[data-engine-phase="ready"]').waitFor({ timeout });
    const metrics = JSON.parse(await raw.page.locator("[data-engine-phase]").getAttribute("data-engine-metrics"));
    assert.equal(metrics.packed, false);
    assert.equal(metrics.evaluationBytes, 8714476);
    await firstMove(raw.page);
    await expectReply(raw.page, "やねうら王 Wasm が指しました。", 2);
    console.log("PASS missing packed asset -> raw eval compatibility + real Wasm reply");
  } finally {
    await raw.context.close();
  }
} finally {
  await browser.close();
}
