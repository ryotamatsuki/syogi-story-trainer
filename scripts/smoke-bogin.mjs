import {chromium} from "@playwright/test";
import {build} from "esbuild";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir(".tmp",{recursive:true});
await build({stdin:{contents:'export * from "./src/domain/dojo"; export * from "./src/domain/shogi"; export * from "./src/domain/bogin";',resolveDir:process.cwd()},bundle:true,platform:"node",format:"esm",outfile:".tmp/bogin-smoke.mjs"});
const d=await import("../.tmp/bogin-smoke.mjs");
const root=process.env.APP_URL||"http://127.0.0.1:4175/syogi-story-trainer/";
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,...(process.env.BROWSER_PROXY?{proxy:{server:process.env.BROWSER_PROXY}}:{})});
const opts={viewport:{width:390,height:844},isMobile:true,hasTouch:true,ignoreHTTPSErrors:process.env.BROWSER_IGNORE_HTTPS_ERRORS==="1"};
const key="syogi-story-trainer.bogin-study-v1",gkey="syogi-story-trainer.dojo-session-v1",pk="syogi-story-trainer.dojo-v1";
const get=(p,k=key)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),k);
const waitCursor=(p,n)=>p.waitForFunction(({key,n})=>JSON.parse(localStorage.getItem(key))?.cursor===n,{key,n});
const stage=(p,name)=>p.locator(".boginStages").getByRole("button",{name:new RegExp(name+"$")});
const board=p=>p.locator(".boardGrid").first();
async function move(p,usi){
  const m=d.parseUsiMove(usi);
  if(m.drop){await p.locator(".trainingBoard .stand").nth(1).getByRole("button",{name:new RegExp("^"+d.pieceLabels[m.drop]+" ")}).click();}
  else await board(p).locator('.square[aria-label^="'+d.squareLabel(m.from)+' "]').click();
  await board(p).locator('.square[aria-label^="'+d.squareLabel(m.to)+' "]').click();
  const dialog=p.getByRole("dialog");if(await dialog.count())await dialog.getByRole("button",{name:m.promote?"成る":"成らない",exact:true}).click();
}
async function checkWidth(p,width,height=844){await p.setViewportSize({width,height});const v=await p.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,board:document.querySelector(".boardGrid")?.getBoundingClientRect().width,bottom:document.querySelector(".boardGrid")?.getBoundingClientRect().bottom}));assert(v.scroll<=v.w+1,JSON.stringify(v));assert(v.board>=width*.72||width>=600,JSON.stringify(v));return v;}
async function doLine(p,id,start=0){
  const l=d.boginLine(id);
  for(let i=start;i<l.plies.length;i+=2){
    await move(p,l.plies[i].usi);await waitCursor(p,i+2);
  }
  assert((await get(p)).done);
}
async function guideMove(p){
  const s=await get(p,gkey),state=d.replayUsi(s.moves);
  const legal=d.generateLegalMoves(state);
  const safe=legal.find(m=>{const a=d.applyMove(state,m);return !d.generateLegalMoves(a).some(r=>r.to.x===m.to.x&&r.to.y===m.to.y);})??legal[0];
  await move(p,d.moveToUsi(safe));
  const confirm=p.getByRole("button",{name:"この手を指す",exact:true});if(await confirm.count())await confirm.click();
}
try{
 const c=await browser.newContext(opts),p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(String(e)));
 await p.goto(root+"?mode=learn&view=model",{waitUntil:"domcontentloaded"});
 await p.getByRole("button",{name:"棒銀を学ぶ",exact:true}).click();
 await p.getByRole("heading",{name:"棒銀で敵陣を突破せよ"}).waitFor();
 const starter=p.getByRole("region",{name:"入門の3題"});
 for(const [width,height] of [[320,568],[390,844],[430,932]]) {
  await p.setViewportSize({width,height});
  assert.equal(await starter.getByRole("button").count(),3);
  assert.equal(await p.getByRole("button",{name:"初手からお手本を見る"}).isVisible(),false);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 for(const topic of d.beginnerBoginTopics){
  await starter.getByRole("button",{name:new RegExp(topic.label)}).click();
  const line=d.boginLine(topic.id);
  assert.equal((await get(p)).cursor,line.fork);
  await checkWidth(p,390);
  if(topic.id==="hold"){
   await move(p,line.plies[line.fork].usi);
   await p.getByText(/見送り成功/).first().waitFor();
   await waitCursor(p,line.fork+2);
   await doLine(p,topic.id,line.fork+2);
  }else await doLine(p,topic.id,line.fork);
  await p.locator(".boginTop").getByRole("button",{name:"全体像",exact:true}).click();
 }
 await p.locator(".boginMore summary").click();
 await p.getByRole("button",{name:"初手からお手本を見る"}).click();
 await p.getByRole("button",{name:"一手進む",exact:true}).click();await waitCursor(p,1);
 await p.getByRole("button",{name:"一手進む",exact:true}).click();await waitCursor(p,2);
 await p.getByRole("button",{name:"一手戻る",exact:true}).click();await waitCursor(p,1);
 await p.getByRole("button",{name:"自動再生"}).click();await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).cursor>=2,key);
 await p.getByRole("button",{name:"一時停止"}).click();const pos=(await get(p)).cursor;await p.waitForTimeout(1150);assert.equal((await get(p)).cursor,pos);
 await p.getByRole("button",{name:"最後へ",exact:true}).click();await waitCursor(p,22);
 assert.equal(await board(p).locator('.square[aria-label^="2三 先手 龍"]').count(),1);
 await p.getByRole("button",{name:"一手戻る",exact:true}).click();await waitCursor(p,21);
 await p.getByRole("button",{name:"最後へ",exact:true}).click();
 await p.locator(".boginNotes").getByRole("button",{name:"師匠と一緒に指す",exact:true}).click();
 const y0=(await board(p).boundingBox()).y;
 assert(await p.locator(".studyArrow").count());
 await move(p,"2g2f");await waitCursor(p,2);const y1=(await board(p).boundingBox()).y;assert(Math.abs(y1-y0)<=2,JSON.stringify({y0,y1}));
 await p.reload({waitUntil:"domcontentloaded"});await p.getByRole("button",{name:"棒銀を学ぶ"}).click();await waitCursor(p,2);
 await doLine(p,"breakthrough",2);
 await p.locator(".boginNotes").getByRole("button",{name:"自力で再現する",exact:true}).click();
 assert.equal(await p.locator(".studyArrow").count(),0);
 await move(p,"7g7f");await p.getByRole("alert").filter({hasText:"合法手です"}).waitFor();
 await p.getByRole("button",{name:"ヒント 0/3"}).click();await p.getByRole("button",{name:"ヒント 1/3"}).click();await p.getByRole("button",{name:"ヒント 2/3"}).click();assert(await p.locator(".studyArrow").count());
 await move(p,"2g2f");await waitCursor(p,2);
 await p.getByRole("button",{name:"一手戻る"}).click();assert.equal((await get(p)).cursor,2);assert.equal(await board(p).locator(".square[aria-disabled=true]").count(),81);
 await p.getByRole("button",{name:"稽古に戻る"}).click();await doLine(p,"breakthrough",2);
 assert.equal((await get(p,pk)).recall["bogin:model:breakthrough:0"].mistakes,1);assert((await get(p,pk)).recall["bogin:model:breakthrough:2"].independent>0);
 await p.locator(".boginNotes").getByRole("button",{name:"相手の変化に対応",exact:true}).click();
 for(const l of d.boginLines.filter(l=>l.id!=="breakthrough")){
  const card=p.locator(".boginBranch").filter({has:p.getByRole("heading",{name:l.title,exact:true})});await card.getByRole("button",{name:/分岐を指す|もう一度/}).click();
  assert.equal((await get(p)).cursor,l.fork);await doLine(p,l.id,l.fork);
  await p.getByRole("button",{name:"他の変化を見る"}).click();
 }
 await p.getByRole("button",{name:"実戦へ進む"}).click();
 await p.getByRole("button",{name:"入門",exact:true}).click();await p.getByRole("button",{name:"5手の実戦稽古を始める"}).click();
 for(let i=0;i<5;i++){await guideMove(p);await p.waitForFunction(({gkey,n})=>{const s=JSON.parse(localStorage.getItem(gkey));return s.humanTurns===n&&(s.complete||s.response.includes("練習CPU"))},{gkey,n:i+1});if((await get(p,gkey)).complete)break;}
 await p.getByRole("button",{name:"感想戦へ進む"}).click();await p.getByRole("heading",{name:"感想戦",exact:true}).waitFor();
 await p.getByRole("button",{name:"実戦手と応手",exact:true}).click();
 await p.getByRole("button",{name:"AIの候補と比較"}).click();await p.getByRole("button",{name:"候補手を盤面で見る"}).waitFor({timeout:60000});await p.getByRole("button",{name:"候補手を盤面で見る"}).click();
 await p.getByRole("button",{name:"次の手",exact:true}).click();assert(await p.getByRole("button",{name:"AIの候補と比較"}).isEnabled());
 await p.getByRole("button",{name:"復習ノートへ",exact:true}).click();
 await p.getByRole("heading",{name:"復習ノート",exact:true}).waitFor();assert(await p.getByRole("button",{name:"復習を始める"}).isEnabled());
 assert(d.chapterDone(await get(p,pk),d.courses[0]));
 await p.goto(root+"?mode=learn&course=bogin&view=model",{waitUntil:"domcontentloaded"});await p.locator(".boginTop").getByRole("button",{name:"全体像",exact:true}).click();await p.locator(".boginMore summary").click();await p.getByRole("button",{name:"初手からお手本を見る"}).click();
 const sizes=[];for(const [w,h] of [[320,568],[390,844],[430,932],[768,1024],[1440,900]])sizes.push(await checkWidth(p,w,h));
 if(process.env.SCREENSHOT_DIR){await p.setViewportSize({width:390,height:844});await p.screenshot({path:process.env.SCREENSHOT_DIR+"/bogin-player.png"});await p.locator(".boginTop").getByRole("button",{name:"全体像",exact:true}).click();await p.screenshot({path:process.env.SCREENSHOT_DIR+"/bogin-overview.png"});}
 assert.equal(errors.length,0,errors.join("\n"));console.log("PASS 3 beginner topics / all optional lines / arrows / rewind / auto / persistent board / resume / assessment / practice-to-review / chapter / review",JSON.stringify(sizes));await c.close();
 const real=await browser.newContext(opts),rp=await real.newPage();await rp.goto(root+"?mode=learn&course=bogin&view=model",{waitUntil:"domcontentloaded"});await rp.locator(".boginMore summary").click();await rp.getByRole("button",{name:"道場主との実戦稽古",exact:true}).click();await rp.getByRole("button",{name:"5手の実戦稽古を始める"}).click();await guideMove(rp);await rp.waitForFunction(()=>document.querySelector(".dojoAction")?.textContent.includes("やねうら王"),undefined,{timeout:60000});console.log("PASS genuine YaneuraOu", (await get(rp,gkey)).response);await real.close();
}finally{await browser.close();}
