import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d=await loadDomain();
const base=process.env.APP_URL??"http://127.0.0.1:4173/syogi-story-trainer/";
const originalKey="syogi-story-trainer.bogin-chapter-trial-v1";
const lastKey="syogi-story-trainer.bogin-last-game-v1";
const replayKey="syogi-story-trainer.bogin-replay-trial-v1";
const output=process.env.BOGIN_EVIDENCE_DIR??"reports/replay";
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
const context=await browser.newContext({viewport:{width:390,height:844}});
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
  await page.getByRole("heading",{name:"好きな稽古を遊び直す"}).waitFor();
  assert.equal(await page.locator(".silverReplayGrid button").count(),13);
  for(const drill of d.chapterDrills){
    await page.locator(".silverReplayGrid button").filter({hasText:drill.name}).click();
    await page.getByRole("heading",{name:drill.name,exact:true}).waitFor();
    assert(await page.getByRole("button",{name:"ヒント 0/3",exact:true}).isVisible());
    if(drill.strategy) await click(page,drill.strategy);
    await move(page,drill.answers[0]);
    assert.equal((await stored(page,d.chapterKey)).drillReplays[drill.id].count,1);
    await click(page,"修了記録へ戻る");
  }
  await click(page,/^敵陣へ突破 再挑戦/);
  await page.getByRole("heading",{name:"敵陣へ突破",exact:true}).waitFor();
  await click(page,"ヒント 0/3");
  await move(page,"2h2c+");
  await click(page,"同じ稽古をもう一度");
  await click(page,"ヒント 0/3");
  await move(page,"2h2c+");
  assert.equal((await stored(page,d.chapterKey)).drillReplays.dragon.count,3);
  await assertOriginal();
  await click(page,"修了記録へ戻る");
  await click(page,"道場主と自由に再戦する");
  await page.getByLabel("開始局面").selectOption("block");
  await page.getByLabel("難易度").selectOption("easy");
  await page.getByLabel("道場主の棋風").selectOption("defense");
  await click(page,"5手の実戦稽古を始める");
  const free=await stored(page,"syogi-story-trainer.bogin-free-trial-v1");
  assert.equal(free.modelStart,"block");
  assert.equal(free.difficulty,"easy");
  assert.equal(free.profile,"defense");
  assert.deepEqual(free.moves,d.boginStart("block"));
  await click(page,"← 中断");
  await page.reload();
  await click(page,"自由再戦を再開");
  assert.equal((await stored(page,freeKey)).replayId,"free");
  async function playTurn(key){
    const guide=await stored(page,key);
    const position=d.replayUsi(guide.moves);
    const legal=d.generateLegalMoves(position);
    const best=legal.find(candidate=>!d.generateLegalMoves(d.applyMove(position,candidate)).some(reply=>reply.to.x===candidate.to.x&&reply.to.y===candidate.to.y))??legal[0];
    await move(page,d.moveToUsi(best));
    if(await page.getByRole("button",{name:"この手を指す",exact:true}).isVisible()) await click(page,"この手を指す");
    await page.waitForFunction(({key,count})=>{const g=JSON.parse(localStorage.getItem(key));return g.complete||g.moves.length>=g.startLength+count*2;},{key,count:guide.humanTurns+1});
  }
  for(let turn=0;turn<5;turn++){await playTurn(freeKey);if((await stored(page,freeKey)).complete)break;}
  const freeFinished=await stored(page,freeKey);
  assert.equal(freeFinished.complete,true);
  await click(page,"感想戦へ進む");
  await click(page,"この局面から指し直す");
  const freeBefore=d.replayUsi(freeFinished.moves.slice(0,freeFinished.startLength));
  await move(page,d.moveToUsi(d.generateLegalMoves(freeBefore).find(m=>d.moveToUsi(m)!==freeFinished.moves[freeFinished.startLength])));
  await click(page,"感想戦を終えて章へ");
  assert.deepEqual(await stored(page,freeKey),freeFinished);
  await assertOriginal();
  await click(page,"章の再攻略を始める");
  await page.getByRole("heading",{name:d.chapterDrills[0].name,exact:true}).waitFor();
  await move(page,d.chapterDrills[0].answers[0]);
  await click(page,"次へ進む");
  await page.reload();
  await click(page,/^章の再攻略を再開/);
  for(const drill of d.chapterDrills.slice(1)){
    await page.getByRole("heading",{name:drill.name,exact:true}).waitFor();
    if(drill.strategy) await click(page,drill.strategy);
    await move(page,drill.answers[0]);
    await click(page,"次へ進む");
  }
  await page.getByRole("heading",{name:"道場主との一局"}).waitFor();
  await click(page,"5手の実戦稽古を始める");
  for(let turn=0;turn<5;turn++){
    await playTurn(replayKey);
    if(turn===0){
      await click(page,"← 中断");
      await page.reload();
      await click(page,/^章の再攻略を再開/);
      assert.equal((await stored(page,replayKey)).humanTurns,1);
    }
    if((await stored(page,replayKey)).complete) break;
  }
  await click(page,"感想戦へ進む");
  const game=await stored(page,replayKey);
  assert.equal(await page.getByRole("button",{name:"感想戦を終えて章へ"}).isEnabled(),false);
  await click(page,"この局面から指し直す");
  const before=d.replayUsi(game.moves.slice(0,game.startLength));
  const alternative=d.generateLegalMoves(before).find(candidate=>d.moveToUsi(candidate)!==game.moves[game.startLength]);
  assert(alternative);
  await move(page,d.moveToUsi(alternative));
  await page.getByRole("button",{name:"感想戦を終えて章へ"}).waitFor();
  await page.screenshot({path:output+"/replay-review-390.jpg",fullPage:true});
  await click(page,"感想戦を終えて章へ");
  const result=await stored(page,d.chapterKey);
  assert.equal(d.replayComplete(result.replay),true);
  assert.equal(result.replayClears,1);
  await assertOriginal();
  assert.deepEqual(await stored(page,replayKey),game);
  assert.deepEqual(await stored(page,freeKey),freeFinished);
  await page.reload();
  await click(page,"前回の再攻略の感想戦");
  await click(page,"感想戦を終えて章へ");
  assert.equal((await stored(page,d.chapterKey)).replayClears,1);
  await click(page,"章の再攻略を始める");
  assert.equal(Object.keys((await stored(page,d.chapterKey)).replay.drills).length,0);
  assert.equal((await stored(page,d.chapterKey)).replayClears,1);
  await assertOriginal();
  assert.deepEqual(errors,[]);
  // Readable storage that temporarily rejects writes must recover without losing the pending state.
  await page.evaluate(key=>{
    const set=Storage.prototype.setItem;
    window.rejectChapter=true;
    Storage.prototype.setItem=function(k,v){
      if(k===key&&window.rejectChapter)throw new DOMException("quota","QuotaExceededError");
      return set.call(this,k,v);
    };
  },d.chapterKey);
  const persisted=await stored(page,d.chapterKey);
  await move(page,d.chapterDrills[0].answers[0]);
  assert.equal(await page.getByRole("alert").filter({hasText:/進捗を保存できません/}).count(),1);
  assert.deepEqual(await stored(page,d.chapterKey),persisted);
  await page.evaluate(()=>{window.rejectChapter=false;});
  await click(page,"保存を再試行");
  await page.getByRole("alert").filter({hasText:/進捗を保存できません/}).waitFor({state:"hidden"});
  assert.equal((await stored(page,d.chapterKey)).replay.drills[d.chapterDrills[0].id].solved,d.chapterDrills[0].answers[0]);
  await assertOriginal();
  await page.reload();
  for(const width of [360,390,768,1024,1440]){
    await page.setViewportSize({width,height:900});
    await page.getByRole("heading",{name:"好きな稽古を遊び直す"}).waitFor();
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1), "map overflow "+width);
    await page.screenshot({path:output+"/replay-map-"+width+".jpg",fullPage:true});
    await page.locator(".silverReplayGrid button").first().click();
    await page.locator(".trainingBoard").waitFor();
    assert(await page.evaluate(()=>{
      const board=document.querySelector(".boginBoardArea").getBoundingClientRect();
      const actions=document.querySelector(".silverActions").getBoundingClientRect();
      const intersects=board.left<actions.right&&board.right>actions.left&&board.top<actions.bottom&&board.bottom>actions.top;
      return !intersects&&document.documentElement.scrollWidth<=innerWidth+1;
    }), "board/action overlap or overflow "+width);
    await page.screenshot({path:output+"/replay-drill-"+width+".jpg",fullPage:true});
    await click(page,"← 章の地図");
  }
  // Normal difficulty also exposes a profile during replay; the original
  // non-replay normal opponent remains unchanged.
  await click(page,"道場主と自由に再戦する");
  await page.getByLabel("開始局面").selectOption("bishop");
  await page.getByLabel("難易度").selectOption("normal");
  await page.getByLabel("道場主の棋風").selectOption("attack");
  await click(page,"5手の実戦稽古を始める");
  const normalFree=await stored(page,freeKey);
  assert.equal(normalFree.difficulty,"normal");
  assert.equal(normalFree.profile,"attack");
  assert.deepEqual(normalFree.moves,d.boginStart("bishop"));
  await playTurn(freeKey);
  await click(page,"← 中断");
  await assertOriginal();
  await click(page,"修了記録を見る");
  await click(page,"次章「四間飛車の港」へ");
  assert(await page.getByRole("heading",{name:"四間飛車の港",exact:true}).isVisible());
  await page.reload();
  await assertOriginal();
  assert.deepEqual(errors,[]);
  // If the original save cannot be read, a retry must not overwrite it.
  const blocked=await browser.newContext();
  try{
    const p=await blocked.newPage();
    await p.goto(base+"?mode=learn&course=bogin");
    await p.evaluate(({key,chapter})=>localStorage.setItem(key,JSON.stringify(chapter)),{key:d.chapterKey,chapter});
    await blocked.addInitScript(key=>{
      const get=Storage.prototype.getItem;
      window.rejectRead=true;
      Storage.prototype.getItem=function(k){
        if(window.rejectRead)throw new DOMException("blocked","SecurityError");
        return get.call(this,k);
      };
    },d.chapterKey);
    await p.reload();
    await click(p,"里の門へ");
    await p.getByRole("alert").filter({hasText:/進捗を保存できません/}).waitFor();
    await move(p,d.chapterDrills[0].answers[0]);
    await p.evaluate(()=>{window.rejectRead=false;});
    await click(p,"保存を再試行");
    assert.deepEqual(await stored(p,d.chapterKey),chapter);
    assert.equal(await p.getByRole("alert").filter({hasText:/進捗を保存できません/}).count(),1);
  }finally{await blocked.close();}
  console.log("PASS all 13 replays, individual retry count, full replay, reload, resume match, original record preservation, no duplicate completion, unknown save protection");
}catch(error){
  await page.screenshot({path:output+"/replay-failed.jpg",fullPage:true});
  throw error;
}finally{await context.tracing.stop({path:output+"/replay-trace.zip"});await browser.close();}
