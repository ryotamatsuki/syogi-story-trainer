// First-run path from the public entry to a second game, without seeding
// storage or changing the player, game, or engine. Count actual activations.
import {chromium} from "@playwright/test";
import {preview} from "vite";
import {execFileSync} from "node:child_process";
import {writeFile} from "node:fs/promises";
import {d,click,move,button,stored,guideTurn,dir,assert,title} from "./bogin-ui-helpers.mjs";

const root="/syogi-story-trainer/";
const baseline="27d2e852d37e946dd34ce739948cc1c09f54d5ea";
const head=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});

async function trace(version,url,entry){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[];
  page.setDefaultTimeout(15000);
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    window.changes=[];
    addEventListener("click",e=>{
      const b=e.target.closest("button,summary");
      if(b)window.changes.push({t:Math.round(performance.now()),label:(b.getAttribute("aria-label")||b.innerText).trim().slice(0,60)});
    },true);
  });
  const stats={version,sha:version==="candidate"?head:baseline,entry,url:url.replace(/127\.0\.0\.1:\d+/,"127.0.0.1:<port>"),
    date:new Date().toISOString(),width:390,browser:browser.version(),milestones:[]};
  const mark=async label=>stats.milestones.push({label,...await page.evaluate(()=>({count:window.changes.length,elapsedMs:Math.round(performance.now())}))});
  try{
    await page.goto(url,{waitUntil:"domcontentloaded"});
    await title(page,"棒銀の里");
    stats.js=await page.locator("script[type=module]").first().getAttribute("src");
    await mark("entry");
    await click(page,entry);
    for(const drill of d.chapterDrills){
      await title(page,drill.name);
      if(drill.id==="gate")await mark("board");
      if(drill.strategy)await click(page,drill.strategy);
      await move(page,drill.answers[0]);
      await button(page,"次へ進む").waitFor();
      if(drill.id==="gate")await mark("first-success");
      await click(page,"次へ進む");
    }
    await title(page,"道場主との一局");
    assert.equal(await page.getByLabel("難易度").inputValue(),"intro");
    await click(page,"5手の実戦稽古を始める");
    await page.locator(".trainingBoard").waitFor();
    await mark("trial-open");
    let game;
    for(let i=0;i<5;i++){
      game=await guideTurn(page);
      if(game.complete)break;
    }
    assert.equal(game.humanTurns,5);
    await button(page,"感想戦へ進む").waitFor();
    stats.moves=game.moves.slice(game.startLength);
    await mark("trial-finish");
    await click(page,"感想戦へ進む");
    await title(page,"感想戦");
    await mark("review");
    stats.hasRelated=await button(page,/^関連稽古「/).isVisible();
    const pos=d.replayUsi(game.moves.slice(0,game.startLength));
    const alt=d.generateLegalMoves(pos).map(d.moveToUsi).find(u=>u!==game.moves[game.startLength]);
    await click(page,"この局面から指し直す");
    await move(page,alt);
    await page.getByText(/練習CPUの応手は/).first().waitFor();
    assert.deepEqual(await stored(page),game);
    await mark("different-move");
    await click(page,"同じ局面から再挑戦");
    const retry=await stored(page);
    assert.equal(retry.humanTurns,0);
    assert.equal(retry.modelStart,game.modelStart);
    assert.deepEqual(retry.moves,game.moves.slice(0,game.startLength));
    stats.goal=retry.retryGoal??null;
    await mark("retry");
    await guideTurn(page);
    await mark("retry-reply");
    assert.deepEqual(errors,[]);
    stats.events=await page.evaluate(()=>window.changes);
    console.log(version,entry,stats.milestones.map(m=>m.count),stats.hasRelated,stats.goal);
    await writeFile(dir+"/flow-"+version+"-"+(entry==="里の門へ"||entry==="駒の動きから"?"first":"experienced")+".json",JSON.stringify(stats,null,2)+"\n");
  }catch(error){
    console.error(stats.milestones,(await page.locator("body").innerText()).slice(-900));
    throw error;
  }finally{await page.close();}
}
try{
  for(const version of process.env.PUBLIC_BASELINE?["published"]:["base","candidate"]){
    const server=version==="published"?null:await preview({base:root,build:{outDir:version==="base"?".tmp/rc2-base-dist":"dist"},preview:{host:"127.0.0.1",port:0},logLevel:"error"});
    const url=(server?"http://127.0.0.1:"+server.httpServer.address().port:"https://ryotamatsuki.github.io")+root+"?mode=learn&course=bogin";
    try{
      for(const entry of version==="candidate"?["駒の動きから","対局経験あり"]:["里の門へ","会話を飛ばして盤へ"])await trace(version,url,entry);
    }finally{server?.httpServer.close();}
  }
}finally{await browser.close();}
