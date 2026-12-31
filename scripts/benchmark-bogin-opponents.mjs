// Start the Vite development server with npm run dev before invoking this script.
import assert from "node:assert/strict";
import { mkdir,writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
try {
  const page=await browser.newPage();
  const harness=new URL("/bogin-benchmark.html",process.env.BOGIN_DEV_URL??"http://127.0.0.1:5173/");
  await page.route(harness.href,route=>route.fulfill({contentType:"text/html",body:"<!doctype html><title>Bogin benchmark</title>"}));
  await page.goto(harness.href,{waitUntil:"domcontentloaded"});
  const rows=await page.evaluate(async()=>{
    const model=await import("/src/domain/bogin.ts");
    const shogi=await import("/src/domain/shogi.ts");
    const dojo=await import("/src/domain/dojo.ts");
    const engine=await import("/src/engine/engineClient.ts");
    const profile=await import("/src/engine/boginOpponent.ts");
    const positions=new Map();
    for(const line of model.boginLines) {
      for(let ply=11;ply<line.plies.length;ply+=2) {
        const state=dojo.replayUsi(model.boginMoves(line.id,ply));
        const sfen=shogi.toSfen(state);
        const key=sfen.split(" ").slice(0,3).join(" ");
        if (!positions.has(key)) positions.set(key,{line:line.id,ply,state,sfen});
      }
    }
    const pool=[...positions.values()];
    const selected=Array.from({length:20},(_,index)=>pool[Math.floor(index*(pool.length-1)/19)]);
    const results=[];
    for(const {line,ply,state,sfen} of selected) {
      const start=performance.now();
      const result=await engine.requestBestMove(state,{...engine.defaultEngineSettings,multiPV:3,moveTimeMs:500});
      const original=dojo.legalAnswer(state,result.bestmove);
      if(!original||result.source!=="usi")throw new Error("USI result required for "+line+":"+ply);
      const row={line,ply,sfen,best:result.bestmove,source:result.source,elapsedMs:Math.round(performance.now()-start),lines:result.info??[],choices:{}};
      for(const style of ["attack","defense","balanced"]) {
        const chosen=profile.chooseBoginReply(state,result,style)??original;
        row.choices[style]={
          usi:shogi.moveToUsi(chosen),
          originalScore:profile.boginStylePreference(state,original,style),
          chosenScore:profile.boginStylePreference(state,chosen,style)
        };
      }
      results.push(row);
    }
    return results;
  });
  assert.equal(rows.length,20);
  await mkdir("reports",{recursive:true});
  await writeFile("reports/bogin-opponents.jsonl",rows.map(row=>JSON.stringify(row)).join("\n")+"\n");
  for(const style of ["attack","defense","balanced"]) {
    const choices=rows.map(row=>row.choices[style]);
    assert(choices.every(move=>move.chosenScore>=move.originalScore));
    console.log(JSON.stringify({style,positions:rows.length,changed:rows.filter(row=>row.choices[style].usi!==row.best).length,
      featureBefore:choices.filter(move=>move.originalScore>0).length,
      featureAfter:choices.filter(move=>move.chosenScore>0).length}));
  }
} finally {
  await browser.close();
}
