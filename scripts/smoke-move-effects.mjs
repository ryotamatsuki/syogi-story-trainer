import { chromium, expect } from "@playwright/test";
import assert from "node:assert/strict";
const base = process.env.APP_URL ?? "http://127.0.0.1:4173/syogi-story-trainer/";
const browser = await chromium.launch({executablePath: process.env.BROWSER_EXECUTABLE_PATH, args:["--no-proxy-server"]});
try {
  for (const width of [320,390,430]) {
    const page = await browser.newPage({viewport:{width,height:844},isMobile:true,hasTouch:true});
    await page.addInitScript(() => {
      window.seenEffects = [];
      new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
          if (!(node instanceof Element)) continue;
          const labels = [...(node.matches(".moveCelebrationLabel") ? [node] : []), ...node.querySelectorAll(".moveCelebrationLabel")];
          for (const label of labels) {
            if (label.isConnected) window.seenEffects.push({text:label.textContent,pointerEvents:getComputedStyle(label).pointerEvents});
          }
        }
      }).observe(document,{childList:true,subtree:true});
    });
    await page.goto(base+"?mode=learn");
    await page.evaluate(() => localStorage.setItem("syogi-story-trainer.bogin-study-v1", JSON.stringify({
      mode:"recall",line:"breakthrough",cursor:20,hint:0,wrong:false
    })));
    await page.getByRole("button",{name:"棒銀を学ぶ",exact:true}).click();
    await page.getByRole("button",{name:"見本棋譜・定跡稽古へ",exact:true}).click();
    await page.getByRole("button",{name:"2八 先手 飛",exact:true}).click();
    await page.getByRole("button",{name:/^2三 後手 金/}).click();
    await page.getByRole("button",{name:"成る",exact:true}).click();
    // A 500ms effect can disappear before the click promise returns. Assert
    // the actual DOM insertion and computed style while the node is connected.
    await expect.poll(()=>page.evaluate(()=>window.seenEffects)).toContainEqual({text:"棒銀で突破",pointerEvents:"none"});
    await expect(page.locator(".moveCelebrationLabel")).toHaveCount(0);
    await page.goto(base);
    const mate = async () => {
      await page.getByRole("textbox",{name:"SFEN局面開始"}).fill("4k4/9/4G4/9/9/9/9/9/K3R4 b - 1");
      await page.getByRole("button",{name:"SFEN開始",exact:true}).click();
      await page.getByRole("button",{name:"5三 先手 金",exact:true}).click();
      await page.getByRole("button",{name:"5二 空き",exact:true}).click();
    };
    await mate();
    await expect.poll(()=>page.evaluate(()=>window.seenEffects)).toContainEqual({text:"詰み",pointerEvents:"none"});
    await expect(page.locator(".moveCelebrationLabel")).toHaveCount(0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    await page.getByRole("button",{name:"その他",exact:true}).click();
    await page.getByRole("button",{name:"設定",exact:true}).click();
    await page.getByRole("checkbox",{name:"対局・稽古の演出"}).uncheck();
    await page.reload();
    await mate();
    await expect(page.getByText("対局後レビュー",{exact:true})).toBeVisible();
    assert.deepEqual(await page.evaluate(()=>window.seenEffects),[]);
    console.log(`PASS ${width}px: breakthrough, mate, non-blocking, saved off setting`);
    await page.close();
  }
} finally { await browser.close(); }
