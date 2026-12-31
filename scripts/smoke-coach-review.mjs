// Run against npm run build:pages served at APP_URL.
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const url = process.env.APP_URL || "http://127.0.0.1:4173/syogi-story-trainer/";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_EXECUTABLE_PATH || undefined,
  args: ["--no-proxy-server"]
});

async function finishedGame({ mock, width = 390 } = {}) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, isMobile: true, hasTouch: true });
  if (mock) {
    await context.route("**/yaneuraou/engine-worker.js?*", route => route.fulfill({
      contentType: "application/javascript", body: mock
    }));
  }
  const page = await context.newPage();
  await page.goto(url);
  const play = page.locator(".playLayout");
  await play.getByRole("button", { name: "新しい対局", exact: true }).click();
  await play.getByRole("radio", { name: "入門", exact: true }).check();
  await play.getByRole("button", { name: "対局開始", exact: true }).click();
  await play.getByRole("button", { name: "7七 先手 歩", exact: true }).click();
  await play.getByRole("button", { name: "7六 空き", exact: true }).click();
  await expect(play.locator(".moveList li")).toHaveCount(2, { timeout: 15000 });
  const original = await play.locator(".moveList li code").allTextContents();
  await play.getByText("対局操作", { exact: true }).click();
  await play.getByRole("button", { name: "投了", exact: true }).click();
  await play.getByRole("button", { name: "投了する", exact: true }).click();
  const review = page.getByRole("region", { name: "やねうら王の感想戦" });
  await expect(review.getByText("終局の盤面", { exact: true })).toBeVisible();
  return { page, context, play, review, original };
}

const worker = (candidate) => `
self.postMessage({type:"ready",metrics:{}});
self.onmessage = ({data}) => {
  const move = data.searchMove || "${candidate}";
  const score = data.searchMove ? 55 : 60;
  const reply = move === "7g7f" ? "8c8d" : "3c3d";
  self.postMessage({type:"result",lines:["info depth 10 score cp "+score+" pv "+move+" "+reply,"bestmove "+move]});
};
`;

try {
  const distinct = await finishedGame({ mock: worker("2g2f") });
  const { review, page, play, original } = distinct;
  const control = name => review.getByRole("button", { name, exact: true });
  const square = name => review.getByRole("button", { name, exact: true });
  await control("感想戦を始める").click();
  const actual = review.getByRole("button", { name: /実戦手.*7六歩/ });
  const candidate = review.getByRole("button", { name: /AIの候補手.*2六歩/ });
  await expect(actual).toContainText("8四歩");
  await expect(candidate).toContainText("3四歩");
  await expect(review.getByText("短時間解析では評価はほぼ同じです。")).toBeVisible();
  await expect(square("7六 先手 歩")).toBeVisible();
  await candidate.click();
  await expect(square("2六 先手 歩")).toBeVisible();
  await expect(square("7七 先手 歩")).toBeVisible();
  await control("この局面から指し直す").click();
  await expect(square("2七 先手 歩")).toBeVisible();
  await square("5七 先手 歩").click();
  await square("5六 空き").click();
  await square("5三 後手 歩").click();
  await square("5四 空き").click();
  await expect(review.getByText("指し直し・2手", { exact: true })).toBeVisible();
  await control("元の棋譜に戻る").click();
  await expect(square("7六 先手 歩")).toBeVisible();
  await expect(square("5七 先手 歩")).toBeVisible();
  await control("次の手").click();
  assert.match(await review.locator(".coachReviewHeader p").innerText(), /^2 \/ 2/);
  await control("前の手").click();
  await expect(square("7六 先手 歩")).toBeVisible();
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    const board = await review.locator(".boardGrid").boundingBox();
    assert(board && board.width > width - 40);
  }
  await control("対局へ戻る").click();
  assert.deepEqual(await play.locator(".moveList li code").allTextContents(), original);
  await distinct.context.close();
  console.log("PASS 320/390/430px, actual vs candidate, two trial plies, return to the same ply and unchanged original record");

  const same = await finishedGame({ mock: worker("7g7f") });
  await same.review.getByRole("button", { name: "感想戦を始める" }).click();
  await expect(same.review.getByText("実戦手と候補手は同じ手です。")).toBeVisible();
  await same.context.close();

  const missingScore = await finishedGame({ mock: `
    self.postMessage({type:"ready",metrics:{}});
    self.onmessage = ({data}) => self.postMessage({type:"result",lines:["bestmove "+(data.searchMove||"2g2f")]});
  ` });
  await missingScore.review.getByRole("button", { name: "感想戦を始める" }).click();
  await expect(missingScore.review.getByRole("button", { name: /AIの候補手.*2六歩.*評価なし/ })).toBeEnabled();
  await expect(missingScore.review.getByText(/比較できる評価値が得られていません/)).toBeVisible();
  await missingScore.context.close();

  const unavailable = await finishedGame({ mock: `
    self.postMessage({type:"ready",metrics:{}});
    self.onmessage = () => self.postMessage({type:"error",error:"test unavailable"});
  ` });
  await expect(unavailable.review.getByText(/解析を完了できませんでした/)).toBeVisible();
  await unavailable.review.getByRole("button", { name: "棋譜を手で振り返る" }).click();
  await expect(unavailable.review.getByRole("button", { name: /AIの候補手.*候補なし/ })).toBeDisabled();
  await unavailable.review.getByRole("button", { name: "この局面から指し直す" }).click();
  await expect(unavailable.review.getByText("指し直し・0手", { exact: true })).toBeVisible();
  await unavailable.context.close();
  console.log("PASS identical candidate and manual review after engine failure");

  const pending = await finishedGame({ mock: `
    self.postMessage({type:"ready",metrics:{}});
    self.onmessage = ({data}) => {
      const move = data.searchMove || "2g2f";
      setTimeout(() => self.postMessage({type:"result",lines:[
        "info depth 10 score cp 60 pv "+move+" 8c8d", "bestmove "+move
      ]}), 600);
    };
  ` });
  await pending.review.getByRole("button", { name: "解析を中止" }).click();
  await expect(pending.review.getByText(/解析を中止しました/)).toBeVisible();
  await pending.review.getByRole("button", { name: "解析を再試行" }).click();
  await expect(pending.review.getByRole("button", { name: "感想戦を始める" })).toBeVisible();
  await pending.context.close();
  console.log("PASS cancel and retry while a review search is in progress");

  const real = await finishedGame();
  await expect(real.review.getByRole("button", { name: "感想戦を始める" })).toBeVisible({ timeout: 45000 });
  await real.review.getByRole("button", { name: "感想戦を始める" }).click();
  await expect(real.review.getByRole("button", { name: /AIの候補手/ })).toBeEnabled();
  await expect(real.review.getByText("次の対局で意識すること")).toBeVisible();
  await real.context.close();
  console.log("PASS real YaneuraOu Wasm review");
} finally {
  await browser.close();
}
