import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { mkdir } from "node:fs/promises";
await mkdir(".tmp",{recursive:true});
await build({stdin:{contents:'export * from "./src/domain/dojo"; export * from "./src/domain/shogi";',resolveDir:process.cwd()},bundle:true,platform:"node",format:"esm",outfile:".tmp/dojo-smoke.mjs"});
const d=await import("../.tmp/dojo-smoke.mjs");
const url=process.env.APP_URL||"http://127.0.0.1:4173/syogi-story-trainer/";
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,...(process.env.BROWSER_PROXY?{proxy:{server:process.env.BROWSER_PROXY}}:{})});
const ctxOptions={viewport:{width:390,height:844},isMobile:true,hasTouch:true,ignoreHTTPSErrors:process.env.BROWSER_IGNORE_HTTPS_ERRORS==="1"};
const storage="syogi-story-trainer.dojo-session-v1";
const progress="syogi-story-trainer.dojo-v1";
const getSession=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),storage);
const getProgress=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),progress);
const learn=page=>page.goto(url+"?mode=learn",{waitUntil:"domcontentloaded"});
const board=page=>page.locator(".boardGrid").first();
async function move(page,usi){
  const m=d.parseUsiMove(usi);
  if(m.drop){await page.locator(".trainingBoard .stand").nth(1).getByRole("button",{name:new RegExp("^"+d.pieceLabels[m.drop]+" ")}).click();}
  else await board(page).locator(`.square[aria-label^="${d.squareLabel(m.from)} "]`).click();
  await board(page).locator(`.square[aria-label^="${d.squareLabel(m.to)} "]`).click();
  const dialog=page.getByRole("dialog");
  if(await dialog.count())await dialog.getByRole("button",{name:m.promote?"成る":"成らない",exact:true}).click();
}
async function waitTitle(page,title){await page.getByRole("heading",{name:title,exact:true}).waitFor({timeout:20000});}
async function noOverflow(page){const sizes=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,board:document.querySelector(".boardGrid")?.getBoundingClientRect().width}));assert(sizes.scroll<=sizes.w+1,JSON.stringify(sizes));return sizes;}
async function solve(page,taskList,from=0){
  for(let i=from;i<taskList.length;i++){
    await move(page,taskList[i].answers[0]);
    await page.locator(".dojoFeedback.solved").waitFor();
    await page.getByRole("button",{name:i===taskList.length-1?"稽古を完了":"次の問題",exact:true}).click();
  }
  await waitTitle(page,"稽古完了！");
  await page.getByRole("button",{name:"学習道場に戻る",exact:true}).click();
}
function courseCard(page,course){return page.locator(".dojoCourse").filter({has:page.getByRole("heading",{name:course.chapter,exact:true})});}
async function startPath(page,course,kind){
  const card=courseCard(page,course);
  const summary=card.locator("summary");
  if(!(await card.locator("details").getAttribute("open")!==null))await summary.click();
  await card.getByRole("button",{name:kind==="basic"?/^基本の型/:/^変化 ·/}).click();
  await page.locator(".trainingBoard").waitFor();
}
async function guideMove(page){
  const session=await getSession(page),state=d.replayUsi(session.moves);
  const legal=d.generateLegalMoves(state);
  const safe=legal.find(m=>{const after=d.applyMove(state,m);return !d.generateLegalMoves(after).some(r=>r.to.x===m.to.x&&r.to.y===m.to.y);})??legal[0];
  await move(page,d.moveToUsi(safe));
  const confirm=page.getByRole("button",{name:"この手を指す",exact:true});
  if(await confirm.count())await confirm.click();
}
try{
  const context=await browser.newContext(ctxOptions),page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(String(e)));
  await learn(page);await waitTitle(page,"学習道場");
  await page.getByRole("button",{name:"物語を読む・続きから"}).click();
  const story = page.locator(".storyLayout");
  const chapter = await story.locator(".storyHero h2").textContent();
  await noOverflow(page);
  await story.getByRole("button",{name:"章の教材を開く"}).click();
  await page.getByRole("button",{name:"物語に戻る",exact:true}).click();
  assert.equal(await story.locator(".storyHero h2").textContent(),chapter);
  await learn(page);await waitTitle(page,"学習道場");
  assert.equal(await page.locator(".dojoCourse").count(),4);
  await noOverflow(page);
  const c=d.courses[0];assert(await courseCard(page,d.courses[1]).getByRole("button",{name:"前の章を修得しよう"}).isDisabled());
  await startPath(page,c,"basic");
  assert.equal(await board(page).locator(".square").count(),81);
  await noOverflow(page);
  await move(page,"7g7f");await page.locator(".dojoFeedback.tryAgain").waitFor();
  await page.getByRole("button",{name:"ヒント 0/3"}).click();await page.locator(".dojoHint").waitFor();
  await move(page,d.pathTasks(c,"basic")[0].answers[0]);await page.locator(".dojoFeedback.solved").waitFor();
  await page.getByRole("button",{name:"次の問題",exact:true}).click();
  await page.reload({waitUntil:"domcontentloaded"});await page.getByRole("button",{name:"続きから",exact:true}).click();
  assert.equal((await getSession(page)).index,1);
  await solve(page,d.pathTasks(c,"basic"),1);
  await startPath(page,c,"branch");await solve(page,d.pathTasks(c,"branch"));
  const card=courseCard(page,c);
  await page.getByRole("button",{name:"入門",exact:true}).click();
  if(await card.locator("details").getAttribute("open")===null)await card.locator("summary").click();
  await card.getByRole("button",{name:/^道場主と実戦/}).click();
  for(let i=0;i<5;i++){
    await guideMove(page);
    await page.waitForFunction(({storage,n})=>{const s=JSON.parse(localStorage.getItem(storage));return s?.humanTurns===n&&(s.complete||s.response.includes("練習CPU"));},{storage,n:i+1},{timeout:20000});
    if((await getSession(page)).complete)break;
  }
  await waitTitle(page,"実戦稽古、達成！");await page.getByRole("button",{name:"学習道場に戻る"}).click();
  const p=await getProgress(page);assert(p.guides.bogin>=1);assert(d.chapterDone(p,c));assert(!await courseCard(page,d.courses[1]).getByRole("button",{name:"章を開く"}).isDisabled());
  await page.locator(".mobileNav").getByRole("button",{name:"復習",exact:true}).click();
  await waitTitle(page,"復習ノート");
  assert((await page.locator(".dojoSkill").first().textContent()).includes("独力"));
  assert.equal(p.recall["bogin:basic:0"].mistakes,1);
  assert.equal(p.recall["bogin:basic:0"].assisted,1);
  assert(await page.getByRole("button",{name:"復習を始める"}).isEnabled());
  await page.getByRole("button",{name:"復習を始める"}).click();assert.equal((await getSession(page)).ids[0],"bogin:basic:0");await solve(page,[d.tasks.find(t=>t.id==="bogin:basic:0")]);
  await page.locator(".mobileNav").getByRole("button",{name:"学習道場",exact:true}).click();
  await page.locator(".dojoDaily").first().getByRole("button",{name:"挑戦する"}).click();const today=(await getSession(page)).ids.map(id=>d.tasks.find(t=>t.id===id));await solve(page,today);
  assert((await page.locator(".dojoDaily").first().textContent()).includes("3/3問"));
  await page.locator(".dojoDaily").nth(1).getByRole("button",{name:"挑戦する"}).click();const id=(await getSession(page)).courseId;await page.getByRole("button",{name:d.courses.find(c=>c.id===id).title,exact:true}).click();await page.locator(".dojoFeedback.solved").waitFor();await page.getByRole("button",{name:"学習道場に戻る"}).click();
  for(const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:844});await noOverflow(page);
    await startPath(page,d.courses[1],"branch");await noOverflow(page);await page.getByRole("button",{name:"← 中断"}).click();
  }
  const fullCard=courseCard(page,d.courses[0]);if(await fullCard.locator("details").getAttribute("open")===null)await fullCard.locator("summary").click();
  await fullCard.getByRole("button",{name:"指導対局 · 終局まで",exact:true}).click();
  assert.equal((await getSession(page)).target,null);
  await page.getByRole("button",{name:"投了",exact:true}).click();
  await waitTitle(page,"実戦稽古を終了");
  await page.getByRole("button",{name:"学習道場に戻る"}).click();
  assert.equal((await getProgress(page)).guides.bogin,p.guides.bogin);
  assert.equal(errors.length,0,errors.join("\n"));
  console.log("PASS mobile / basic / branch / guided CPU / chapter unlock / reload resume / hints / daily / recognition / spaced review / 320-1440px");
  await context.close();

  // Real Wasm from the completed opening, with no mocked engine.
  const real=await browser.newContext(ctxOptions),rp=await real.newPage();
  await learn(rp);await waitTitle(rp,"学習道場");
  const realCard=courseCard(rp,d.courses[0]);await realCard.locator("summary").click();await realCard.getByRole("button",{name:/^道場主と実戦/}).click();
  await guideMove(rp);
  await rp.waitForFunction(()=>document.querySelector(".dojoAction")?.textContent.includes("やねうら王"),undefined,{timeout:60000});
  const gs=await getSession(rp);assert.equal(gs.humanTurns,1);assert.equal(gs.moves.length,gs.startLength+2);
  console.log("PASS genuine YaneuraOu guided reply",gs.response);
  await real.close();

  // Reproduce an actual capture deterministically via the real App's CPU/UI
  // plumbing; this mock only supplies two USI reply moves.
  if(!process.env.SKIP_MOCK){
    const mock=await browser.newContext(ctxOptions);
    await mock.route("**/yaneuraou/engine-worker.js?*",route=>route.fulfill({contentType:"application/javascript",body:'let n=0;self.postMessage({type:"ready",metrics:{}});self.onmessage=()=>self.postMessage({type:"result",lines:["bestmove "+(["3c3d","2b3c"][n++]||"resign")]});'}));
    const mp=await mock.newPage();await mp.goto(url,{waitUntil:"domcontentloaded"});await board(mp).waitFor();
    await move(mp,"7g7f");await mp.waitForFunction(()=>document.querySelectorAll(".moveList li").length===2);
    await move(mp,"8h3c+");await mp.waitForFunction(()=>document.querySelectorAll(".moveList li").length===4);
    await mp.locator(".mobileNav").getByRole("button",{name:"復習",exact:true}).click();await mp.getByRole("button",{name:"局面に再挑戦"}).first().click();
    const personal=(await getProgress(mp)).personal[0];assert.equal(personal.actual,"8h3c+");await solve(mp,[personal]);
    console.log("PASS real UI + deterministic CPU capture -> personalized review task");
    await mock.close();
  }
}finally{await browser.close();}
