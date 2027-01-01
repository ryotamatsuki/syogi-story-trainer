import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d=await loadDomain();
const base=process.env.APP_URL??"http://127.0.0.1:4173/syogi-story-trainer/";
const originalKey="syogi-story-trainer.bogin-chapter-trial-v1";
const lastKey="syogi-story-trainer.bogin-last-game-v1";
const replayKey="syogi-story-trainer.bogin-replay-trial-v1";
const output=process.env.BOGIN_EVIDENCE_DIR??"reports/map";
await mkdir(output,{recursive:true});
const sessionKey="syogi-story-trainer.dojo-session-v1";
const freeKey="syogi-story-trainer.bogin-free-trial-v1";
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
const click=(page,name)=>page.getByRole("button",{name,exact:typeof name==="string"}).click();
const stored=(page,key)=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
const original=(chapter)=>{const {replay,drillReplays,replayClears,...rest}=chapter;return rest;};
const move=async(page,usi)=>{
  const parsed=d.parseUsiMove(usi),board=page.locator(".trainingBoard");
  if(parsed.drop) await board.locator(".stand").last().getByRole("button",{name:new RegExp("^"+d.pieceLabels[parsed.drop]+" ")}).click();
  else await board.getByRole("button",{name:new RegExp("^"+d.squareLabel(parsed.from)+" ")}).click();
  await board.getByRole("button",{name:new RegExp("^"+d.squareLabel(parsed.to)+" ")}).click();
  if(await page.getByRole("dialog").isVisible())await click(page,parsed.promote?"成る":"成らない");
};
const solved=Object.fromEntries(d.chapterDrills.map(drill=>[drill.id,d.answerDrill(drill,{...d.emptyDrill,strategy:drill.strategy},d.parseUsiMove(drill.answers[0]),1000)]));
const chapter=JSON.parse(JSON.stringify(d.restoreChapter({...d.emptyChapter,cursor:13,drills:solved,practice:true,review:true,reducedMotion:true,skipStory:true})));
const start=d.boginStart("before");
const prior={type:"guide",gameId:"prior-original",courseId:"bogin",kind:"basic",moves:start,startLength:start.length,difficulty:"intro",humanTurns:0,hintText:"",response:"",target:5,modelStart:"before",chapterTrial:true,complete:true};
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const page=await context.newPage();
await context.tracing.start({screenshots:true,snapshots:true,sources:true});
try {
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.on("requestfailed",r=>{if(r.failure()?.errorText!=="net::ERR_ABORTED")errors.push(r.url()+": "+r.failure()?.errorText);});
  page.on("response",r=>{if(r.status()>=400)errors.push(r.url()+": "+r.status());});
  await page.goto(base+"?mode=learn&course=bogin");
  const settingsKey="syogi-story-trainer.engine-settings";
  const settings={moveTimeMs:400,randomness:0,hashMB:32,multiPV:3};
  const dojo={...d.emptyProgress(),guides:{bogin:2,shiken:1},recall:{"bogin:chapter:gate":{attempts:2,independent:1,assisted:1,mistakes:0,streak:1,due:1000}},daily:{"2026-12-31":["bogin:chapter:gate"]}};
  await page.evaluate(({chapter,chapterKey,prior,keys,dojo,dojoKey,settings,settingsKey})=>{
    localStorage.setItem(chapterKey,JSON.stringify(chapter));
    for(const key of keys)localStorage.setItem(key,JSON.stringify(prior));
    localStorage.setItem(dojoKey,JSON.stringify(dojo));
    localStorage.setItem(settingsKey,JSON.stringify(settings));
  },{chapter,chapterKey:d.chapterKey,prior,keys:[originalKey,lastKey,sessionKey],dojo,dojoKey:d.DOJO_KEY,settings,settingsKey});
  await page.reload();
  const assertOriginal=async()=>{
    assert.deepEqual(original(await stored(page,d.chapterKey)),chapter);
    for(const key of [originalKey,lastKey,sessionKey])assert.deepEqual(await stored(page,key),prior);
    assert.deepEqual(await stored(page,d.DOJO_KEY),dojo);
    assert.deepEqual(await stored(page,settingsKey),settings);
    assert.equal(d.chapterResults(await stored(page,d.chapterKey)).title,d.chapterResults(chapter).title);
    assert.equal(d.chapterResults(await stored(page,d.chapterKey)).complete,true);
  };
  const studyKey="syogi-story-trainer.bogin-study-v1",mapKey="syogi-story-trainer.bogin-map-guide-v1";
  await click(page,"見本棋譜・定跡稽古へ");
  const mapButton="定跡分岐マップ（9ルート）";
  const openMap=async()=>{await page.locator(".boginTop").getByRole("button",{name:"全体像",exact:true}).click();await click(page,mapButton);};
  await page.screenshot({path:output+"/map-overview-390.png"});
  await click(page,mapButton);
  assert.equal(await page.locator("[data-route]").count(),9);
  assert.equal(await page.locator(".boginMapForkLabel").count(),7);
  assert.equal(await page.getByRole("region",{name:"13課題一覧"}).getByRole("button").count(),13);
  const widths=[360,390,768,1024,1440];
  async function layout(label){
    const v=await page.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll(".boginRouteMap button,.boginMapActions button,.boginCompare button,.boginDrillList button")].some(b=>b.getBoundingClientRect().right>innerWidth+1||b.getBoundingClientRect().left<0),board:document.querySelector(".boardGrid")?.getBoundingClientRect().width,overlap:(()=>{const b=document.querySelector(".boardGrid")?.getBoundingClientRect(),n=document.querySelector(".boginNotes")?.getBoundingClientRect();return !!(b&&n&&b.left<n.right&&b.right>n.left&&b.top<n.bottom&&b.bottom>n.top);})()}));
    assert(v.scroll<=v.w+1&&!v.overflow&&!v.overlap,JSON.stringify(v));
    if(v.board)assert(v.board>=(v.w<600?v.w*.72:260),JSON.stringify(v));
    await page.screenshot({path:output+"/map-"+label+"-"+v.w+".png"});
  }
  for(const width of widths){await page.setViewportSize({width,height:900});await layout("tree");}
  await page.setViewportSize({width:390,height:844});
  for(const l of d.boginLines){
    const card=page.locator('[data-route="'+l.id+'"]');
    await card.getByRole("button",{name:"終点の局面・実戦へ",exact:true}).click();
    assert.equal((await stored(page,studyKey)).line,l.id);
    assert.equal((await stored(page,studyKey)).cursor,l.plies.length);
    await click(page,"この局面から5手稽古");
    const g=await stored(page,mapKey);
    assert.deepEqual(g.mapStart,{line:l.id,cursor:l.plies.length});
    assert.deepEqual(g.moves,d.boginMoves(l.id));
    await click(page,"← 中断");
    await assertOriginal();
    await openMap();
  }
  // Playback, guided and independent practice retain the selected variation.
  const variation=d.boginLine("hold");
  await page.locator('[data-route="hold"]').getByRole("button",{name:"手順を見る",exact:true}).click();
  await click(page,"分岐から師匠と指す");
  let variationStudy=await stored(page,studyKey);
  assert.equal(variationStudy.line,"hold");assert.equal(variationStudy.mode,"guided");assert.equal(variationStudy.cursor,variation.fork);
  await page.locator(".boginStages").getByRole("button",{name:/自力$/}).click();
  variationStudy=await stored(page,studyKey);
  assert.equal(variationStudy.line,"hold");assert.equal(variationStudy.mode,"recall");assert.equal(variationStudy.cursor,variation.fork);
  await openMap();
  // All thirteen existing drills open from the map as fresh challenges.
  for(const drill of d.chapterDrills){
    await page.getByRole("region",{name:"13課題一覧"}).getByRole("button",{name:new RegExp(drill.name)}).click();
    await page.getByRole("heading",{name:drill.name,exact:true}).waitFor();
    assert(await page.getByRole("button",{name:"ヒント 0/3",exact:true}).isVisible());
    if(drill.strategy)await click(page,drill.strategy);
    await move(page,drill.answers[0]);
    assert.equal((await stored(page,d.chapterKey)).drillReplays[drill.id].count,1);
    await click(page,"定跡マップへ戻る");
    assert.equal(await page.locator("[data-route]").count(),9);
  }
  await assertOriginal();
  // Compare all true forks using their actual shared-prefix positions.
  for(const fork of d.mapForks){
    await page.locator('.boginMapSegment').filter({has:page.getByRole("button",{name:fork.depth+"手目の局面を見る "+d.boginLine(fork.line).title,exact:true})}).getByRole("button").click();
    assert.equal((await stored(page,studyKey)).cursor,fork.depth);
    for(let i=0;i<fork.children.length;i++){
      const c=fork.children[i];
      await page.getByRole("region",{name:"分岐点の比較"}).locator(".boginCompareGrid button").nth(i).click();
      const s=await stored(page,studyKey);
      assert(c.routes.includes(s.line));
      assert.equal(s.cursor,fork.depth+1);
      // The actual selected move follows exactly the shared prefix.
      assert.deepEqual(d.boginMoves(s.line,fork.depth),fork.prefix);
      await click(page,"分岐前へ戻る");
    }
    await openMap();
  }
  await page.locator('[data-route="breakthrough"]').getByRole("button",{name:"終点の局面・実戦へ",exact:true}).click();
  for(const width of widths){await page.setViewportSize({width,height:900});await layout("player");}
  await page.setViewportSize({width:390,height:844});
  await click(page,"一手戻る");
  assert(await page.getByRole("button",{name:"この局面から5手稽古",exact:true}).isDisabled());
  await click(page,"一手進む");
  const watch=await stored(page,studyKey);
  await page.getByLabel("マップ実戦の難易度").selectOption("normal");
  await page.getByLabel("マップ実戦の棋風").selectOption("defense");
  await click(page,"この局面から終局まで");
  const full=await stored(page,mapKey);
  assert.equal(full.difficulty,"normal");assert.equal(full.profile,"defense");assert.equal(full.target,null);
  await click(page,"← 中断");
  await page.getByLabel("マップ実戦の難易度").selectOption("intro");
  await click(page,"この局面から5手稽古");
  await click(page,"← 中断");
  await page.reload();
  await click(page,"マップ実戦を再開");
  for(let turn=0;turn<5;turn++){
    const g=await stored(page,mapKey),state=d.replayUsi(g.moves);
    const legal=d.generateLegalMoves(state);
    const best=legal.find(m=>!d.generateLegalMoves(d.applyMove(state,m)).some(r=>r.to.x===m.to.x&&r.to.y===m.to.y))??legal[0];
    await move(page,d.moveToUsi(best));
    if(await page.getByRole("button",{name:"この手を指す",exact:true}).isVisible())await click(page,"この手を指す");
    await page.waitForFunction(({key,n})=>{const g=JSON.parse(localStorage.getItem(key));return g.complete||g.moves.length>=g.startLength+n*2;},{key:mapKey,n:turn+1});
    if((await stored(page,mapKey)).complete)break;
  }
  const game=await stored(page,mapKey);assert(game.complete);
  await click(page,"感想戦へ進む");
  await click(page,"この局面から指し直す");
  const before=d.replayUsi(game.moves.slice(0,game.startLength));
  await move(page,d.moveToUsi(d.generateLegalMoves(before).find(m=>d.moveToUsi(m)!==game.moves[game.startLength])));
  await click(page,"感想戦を終えて定跡へ");
  assert((await stored(page,mapKey)).mapReviewed);
  assert.deepEqual(await stored(page,studyKey),watch);
  await assertOriginal();
  // A failed new map save cannot overwrite the prior durable map record.
  await page.evaluate(key=>{
    const set=Storage.prototype.setItem;window.rejectMap=true;
    Storage.prototype.setItem=function(k,v){if(k===key&&window.rejectMap)throw new DOMException("quota","QuotaExceededError");return set.call(this,k,v);};
  },mapKey);
  const durable=await stored(page,mapKey);
  await click(page,"この局面から5手稽古");
  const warning=page.getByRole("alert").filter({hasText:/進捗を保存できません/});
  await warning.waitFor();assert.equal(await warning.count(),1);
  assert.deepEqual(await stored(page,mapKey),durable);
  await page.evaluate(()=>{window.rejectMap=false;});
  await click(page,"保存を再試行");await warning.waitFor({state:"hidden"});
  assert.equal((await stored(page,mapKey)).humanTurns,0);
  await click(page,"← 中断");await assertOriginal();
  // Fresh user: map rehearsal is non-credit preview and the normal lesson links back.
  const fresh=await browser.newContext({viewport:{width:360,height:800}});
  try{
    const p=await fresh.newPage();
    await p.goto(base+"?mode=learn&course=bogin");
    await click(p,"見本棋譜・定跡稽古へ");await click(p,mapButton);
    const drill=d.chapterDrills[0];
    await p.getByRole("region",{name:"13課題一覧"}).getByRole("button",{name:new RegExp(drill.name)}).click();
    if(drill.strategy)await click(p,drill.strategy);
    await move(p,drill.answers[0]);
    const record=await stored(p,d.chapterKey);
    assert(!record?.drills?.[drill.id]?.solved);
    await click(p,"定跡マップへ戻る");await click(p,"← 道場");
    await click(p,"里の門へ");
    await p.getByRole("button",{name:/この課題の定跡を見る|関連する定跡を見る/}).click();
    const link=d.mapDrills.find(x=>x.id===drill.id);
    const position=await stored(p,studyKey);
    assert.equal(position.line,link.line);assert.equal(position.cursor,link.cursor);
    assert(!(await stored(p,d.chapterKey))?.drills?.[drill.id]?.solved);
  }finally{await fresh.close();}
  assert.equal(errors.length,0,errors.join("\n"));
  console.log("PASS 9 endpoint practice starts / 13 linked drills / 7 actual forks / five viewport sizes / odd-turn guard / pause-reload / practice-review-return / original records");
}finally{
  await context.tracing.stop({path:output+"/map-trace.zip"});
  await browser.close();
}
