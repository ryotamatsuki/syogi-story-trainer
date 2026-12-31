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
  const rows=await page.evaluate(async(expanded)=>{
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
    const reference=Array.from({length:20},(_,index)=>pool[Math.floor(index*(pool.length-1)/19)]);
    const unused=pool.filter(entry=>!reference.includes(entry));
    const holdout=Array.from({length:12},(_,index)=>unused[Math.floor(index*(unused.length-1)/11)]);
    const extra=unused.filter(entry=>!holdout.includes(entry)).slice(0,20);
    const selected=[...reference.map(entry=>({...entry,set:"reference"})),...holdout.map(entry=>({...entry,set:"holdout"})),
      ...(expanded?extra.map(entry=>({...entry,set:"additional"})):[])];
    const results=[];
    for(const {line,ply,state,sfen,set} of selected) {
      const start=performance.now();
      const result=await engine.requestBestMove(state,{...engine.defaultEngineSettings,multiPV:expanded?5:3,moveTimeMs:expanded?700:500});
      const original=dojo.legalAnswer(state,result.bestmove);
      if(!original||result.source!=="usi")throw new Error("USI result required for "+line+":"+ply);
      const row={line,ply,sfen,set,best:result.bestmove,source:result.source,elapsedMs:Math.round(performance.now()-start),lines:result.info??[],choices:{}};
      for(const style of ["attack","defense","balanced"]) {
        const decision=profile.assessBoginReply(state,result,style);
        const {move,...diagnostics}=decision;
        const chosen=move??original;
        row.choices[style]={
          ...diagnostics,usi:shogi.moveToUsi(chosen),
          originalScore:profile.boginStylePreference(state,original,style),
          chosenScore:profile.boginStylePreference(state,chosen,style)
        };
      }
      results.push(row);
    }
    return results;
  },process.env.BOGIN_EXPANDED==="1");
  assert(rows.length>=32);
  assert.equal(new Set(rows.map(row=>row.sfen.split(" ").slice(0,3).join(" "))).size,rows.length);
  await mkdir("reports",{recursive:true});
  await writeFile("reports/bogin-opponents-"+(process.env.BOGIN_BATCH??0)+".jsonl",rows.map(row=>JSON.stringify(row)).join("\n")+"\n");
  for(const set of new Set(rows.map(row=>row.set))) for(const style of ["attack","defense","balanced"]) {
    const group=rows.filter(row=>row.set===set);
    const choices=group.map(row=>row.choices[style]);
    assert(choices.every(move=>move.chosenScore>=move.originalScore));
    console.log(JSON.stringify({set,style,positions:group.length,changed:group.filter(row=>row.choices[style].usi!==row.best).length,
      featureBefore:choices.filter(move=>move.originalScore>0).length,
      featureAfter:choices.filter(move=>move.chosenScore>0).length}));
  }
  if(process.env.BOGIN_DIFFICULTY==="1") {
    const games=await page.evaluate(async(batch)=>{
      const shogi=await import("/src/domain/shogi.ts");
      const dojo=await import("/src/domain/dojo.ts");
      const model=await import("/src/domain/bogin.ts");
      const engine=await import("/src/engine/engineClient.ts");
      const profile=await import("/src/engine/boginOpponent.ts");
      const games=[];
      const starts=new Map();
      for(const line of model.boginLines) for(let ply=12;ply<line.plies.length;ply+=4){
        const moves=model.boginMoves(line.id,ply); const position=shogi.toSfen(dojo.replayUsi(moves)).split(" ").slice(0,3).join(" ");
        if(!starts.has(position))starts.set(position,{start:line.id+":"+ply,moves});
      }
      const pool=[...starts.values()];
      const fixed=Array.from({length:18},(_,i)=>pool[Math.floor(i*(pool.length-1)/17)]);
      for(const {start,moves} of fixed.slice(batch*3,batch*3+3)) for(const [difficulty,opponent] of [["intro","normal"],["easy","normal"],["intro","easy"]]) for(const assigned of ["black","white"]){
        let state=dojo.replayUsi(moves);
        const initial=shogi.toSfen(state);
        const log=[];
        let outcome="ply-cap";
        for(let ply=0;ply<40;ply++){
          const side=state.turn;
          const level=side===assigned?difficulty:opponent;
          const then=performance.now();
          let move,source;
          if(level==="intro"){
            move=engine.chooseFallbackMove(state,{...engine.defaultEngineSettings,randomness:0});
            source="fallback";
          }else{
            const result=await engine.requestBestMove(state,{...engine.defaultEngineSettings,moveTimeMs:40,multiPV:level==="easy"?3:1});
            source=result.source;
            if(source!=="usi"){outcome="engine-unavailable";break;}
            if(result.bestmove==="resign"){outcome=shogi.otherColor(side)+"-resignation";break;}
            move=dojo.legalAnswer(state,result.bestmove);
            if(!move){outcome="invalid-engine-response";break;}
            if(level==="easy")move=profile.chooseBoginReply(state,result,"attack")??move;
          }
          log.push({side,level,source,usi:shogi.moveToUsi(move),ms:Math.round(performance.now()-then)});
          state=shogi.applyMove(state,move);
          if(state.result){outcome=state.result;break;}
        }
        games.push({start,initial,difficulty,opponent,assigned,outcome,engineMoveTimeMs:40,cap:40,log});
      }
      return games;
    }, Number(process.env.BOGIN_BATCH??0));
    await writeFile("reports/bogin-difficulty-batch-"+(process.env.BOGIN_BATCH??0)+".jsonl",games.map(game=>JSON.stringify(game)).join("\n")+"\n");
    console.log(JSON.stringify(games.map(({start,difficulty,assigned,outcome,log})=>({start,difficulty,assigned,outcome,plies:log.length}))));
  }
} finally {
  await browser.close();
}
