import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d=await loadDomain();
const base=process.env.APP_URL??"http://127.0.0.1:4173/syogi-story-trainer/";
const output=process.env.BOGIN_EVIDENCE_DIR??"reports/bogin-chapter";
const sessionKey="syogi-story-trainer.dojo-session-v1";
const oldKey="syogi-story-trainer.bogin-study-v1";
const oldStudy={mode:"recall",line:"breakthrough",cursor:2,hint:1,wrong:false};
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
await mkdir(output,{recursive:true});

const click=(page,name)=>page.getByRole("button",{name,exact:true}).click();
const stored=(page,key)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
async function move(page,usi) {
  const parsed=d.parseUsiMove(usi);
  const board=page.locator(".trainingBoard");
  const activate=locator=>page.viewportSize().width<=430?locator.tap():locator.click();
  if (parsed.drop) {
    await activate(board.locator(".stand").last().getByRole("button",{name:new RegExp("^"+d.pieceLabels[parsed.drop]+" ")}));
  } else {
    await activate(board.getByRole("button",{name:new RegExp("^"+d.squareLabel(parsed.from)+" ")}));
  }
  await activate(board.getByRole("button",{name:new RegExp("^"+d.squareLabel(parsed.to)+" ")}));
  if (await page.getByRole("dialog").isVisible()) await click(page,parsed.promote?"成る":"成らない");
}

async function capture(page,width,screen) {
  const metrics=await page.evaluate(()=>{
    const board=document.querySelector(".boardGrid")?.getBoundingClientRect();
    return {viewport:innerWidth,body:document.documentElement.scrollWidth,board:Math.round(board?.width??0)};
  });
  assert(metrics.body<=width+1,JSON.stringify({width,screen,metrics}));
  if (metrics.board&&width<=430) assert(metrics.board>=width*.78,JSON.stringify({width,screen,metrics}));
  await page.screenshot({path:`${output}/after-${width}-${screen}.jpg`,type:"jpeg",quality:78,fullPage:true,animations:"disabled"});
}

async function run(width) {
  const context=await browser.newContext({viewport:{width,height:844},isMobile:width<=430,hasTouch:width<=430});
  const page=await context.newPage();
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  try {
    if (width===390) await page.addInitScript(()=>{
      const BrowserWorker=window.Worker;
      window.Worker=class extends BrowserWorker {
        constructor(url,options) {
          if (String(url).includes("/yaneuraou/")) throw new Error("Test: engine worker unavailable");
          super(url,options);
        }
      };
    });
    await page.goto(base+"?mode=learn&course=bogin");
    await page.getByRole("heading",{name:"棒銀の里",exact:true}).waitFor();
    await page.evaluate(({key,value})=>localStorage.setItem(key,JSON.stringify(value)),{key:oldKey,value:oldStudy});
    await capture(page,width,"map");
    const start=performance.now();
    await click(page,width===430?"対局経験あり":"駒の動きから");
    if (width===390) {
      await move(page,"7g7f");
      await page.getByText(/合法手です/).waitFor();
      await click(page,"ヒント 0/3");
      await page.reload();
      await click(page,"駒の動きから");
      await page.getByRole("button",{name:"ヒント 1/3",exact:true}).waitFor();
    }
    for (const drill of d.chapterDrills) {
      await page.getByRole("heading",{name:drill.name,exact:true}).waitFor();
      if (drill.id==="exam-attack") await capture(page,width,"exam");
      if (drill.strategy) {
        assert.equal(await page.locator(".boardGrid .square[aria-disabled=true]").count(),81);
        if (width===390&&drill.id==="bishop") {
          await click(page,"攻める");
          await page.getByText(/先に確認したいこと/).waitFor();
        }
        await click(page,drill.strategy);
      }
      if(width===390&&drill.id==="exam-wait"){
        await move(page,"3f3e");
        await page.getByText(/3五の銀を3四の歩で取られる/).waitFor();
        await click(page,"元の局面へ戻る");
      }
      await move(page,drill.id==="open"?"2d2c":width===390&&drill.id==="exam-attack"?"1c2c":drill.answers[0]);
      await page.getByRole("button",{name:"次へ進む",exact:true}).waitFor();
      if (drill.id==="gate"&&width!==390) console.log(`Edge ${width}px first click through correct move ${Math.round(performance.now()-start)}ms`);
      if (drill.id==="open"&&width===390) {
        await click(page,"相手の応手を見る");
        await page.getByRole("button",{name:"2三 後手 金",exact:true}).waitFor();
      }
      if (drill.id==="dragon") await capture(page,width,"breakthrough");
      if (drill.id==="exam-wait") await capture(page,width,"exam-wait");
      await click(page,"次へ進む");
    }
    await page.getByRole("heading",{name:"道場主との一局",exact:true}).waitFor();
    await capture(page,width,"trial");
    if (width===390) {
      await page.getByLabel("難易度").selectOption("easy");
      await page.getByLabel("道場主の棋風").selectOption("defense");
    }
    await click(page,"5手の実戦稽古を始める");
    for (let turn=0;turn<5;turn++) {
      const guide=await stored(page,sessionKey);
      const position=d.replayUsi(guide.moves);
      const legal=d.generateLegalMoves(position);
      const best=legal.find(candidate=>{
        const after=d.applyMove(position,candidate);
        return !d.generateLegalMoves(after).some(reply=>reply.to.x===candidate.to.x&&reply.to.y===candidate.to.y);
      })??legal[0];
      await move(page,d.moveToUsi(best));
      if (await page.getByRole("button",{name:"この手を指す",exact:true}).isVisible()) await click(page,"この手を指す");
      await page.waitForFunction(({key,count})=>{
        const entry=JSON.parse(localStorage.getItem(key));
        return entry.complete||entry.moves.length>=entry.startLength+count*2;
      },{key:sessionKey,count:turn+1});
      if (turn===0&&width===390) {
        assert.match((await stored(page,sessionKey)).response,/練習CPU/);
        assert.equal((await stored(page,sessionKey)).profile,"defense");
        await click(page,"← 中断");
        await page.reload();
        await page.getByRole("button",{name:/^復習ノートへ · /}).click();
        await click(page,"復習を始める");
        assert.equal((await stored(page,sessionKey)).type,"quiz");
        await page.reload();
        await click(page,"前回の実戦を再開");
        assert.equal((await stored(page,"syogi-story-trainer.bogin-chapter-trial-v1")).humanTurns,1);
      }
      if ((await stored(page,sessionKey)).complete) break;
    }
    const actual=await stored(page,sessionKey);
    await click(page,"感想戦へ進む");
    if(width===390){
      const link=page.getByRole("button",{name:/^関連稽古「/});
      const title=(await link.innerText()).slice("関連稽古「".length,-1);
      const task=d.chapterReviewTasks.find(item=>item.title===title);
      assert(task);
      await link.click();
      await move(page,task.answers[0]);
      await click(page,"稽古を完了");
      await click(page,"感想戦に戻る");
      await page.getByRole("heading",{name:"感想戦",exact:true}).waitFor();
      assert.deepEqual(await stored(page,sessionKey),actual);
    }
    await click(page,"この局面から指し直す");
    const initial=d.replayUsi(actual.moves.slice(0,actual.startLength));
    const first=d.generateLegalMoves(initial).find(candidate=>d.moveToUsi(candidate)!==actual.moves[actual.startLength]);
    await move(page,d.moveToUsi(first));
    await page.getByText(/練習CPUの応手は/).waitFor();
    assert.deepEqual(await stored(page,sessionKey),actual);
    await capture(page,width,"review");
    await click(page,"感想戦を終えて章へ");
    await click(page,"修了記録を見る");
    await page.getByRole("heading",{name:"銀の試練を修了",exact:true}).waitFor();
    const progress=await stored(page,d.chapterKey);
    assert.equal(d.chapterResults(progress).percent,100);
    assert.equal(progress.drills.gate.firstIndependent,width!==390);
    assert.deepEqual(await stored(page,oldKey),oldStudy);
    await capture(page,width,"ending");
    if (width===390) {
      await click(page,"← 章の地図");
      await page.getByRole("button",{name:/^復習ノートへ · /}).click();
      await click(page,"復習を始める");
      await move(page,"2g2f");
      await page.getByText(/後ろの飛車が使えるマスが増える/).waitFor();
      assert.equal((await stored(page,d.chapterKey)).drills.gate.firstIndependent,false);
      await page.reload();
      await click(page,"修了記録を見る");
    }
    await click(page,"次章「四間飛車の港」へ");
    assert(await page.getByRole("heading",{name:"四間飛車の港"}).isVisible());
    assert.deepEqual(errors,[]);
    console.log(`PASS chapter ${width}px map → drills → trial → review variation → ending → next chapter`);
  } finally {
    await context.close();
  }
}

try {
  for (const width of [375,390,430,768,1440]) await run(width);
  const context=await browser.newContext();
  try {
    await context.addInitScript(key=>{
      const original=Storage.prototype.setItem;
      Storage.prototype.setItem=function(name,value){
        if(name===key)throw new DOMException("Test storage unavailable","QuotaExceededError");
        return original.call(this,name,value);
      };
    },d.chapterKey);
    const page=await context.newPage();
    await page.goto(base+"?mode=learn&course=bogin");
    await click(page,"駒の動きから");
    await page.getByRole("alert").filter({hasText:/進捗を保存できません/}).waitFor();
    await move(page,"2g2f");
    await click(page,"次へ進む");
    await page.getByRole("heading",{name:"飛車と銀の連携",exact:true}).waitFor();
    assert.equal(await stored(page,d.chapterKey),null);
    console.log("PASS chapter remains playable when storage rejects writes");
  } finally {
    await context.close();
  }
} finally {
  await browser.close();
}
