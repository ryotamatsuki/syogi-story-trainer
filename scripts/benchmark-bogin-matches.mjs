import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { startHarness, frozen } from "./bogin-wasm-harness.mjs";

const cases=frozen("matches").flatMap(({start,sfen,pairs})=>pairs.flatMap(pair=>
  ["black","white"].map(assigned=>({start,sfen,pair,assigned,id:[start,pair,assigned].join(":")}))));
assert.equal(cases.length,144);
const workers = Number(process.env.BOGIN_WORKERS || 2);
const probe = process.argv.includes("--probe");
const name = probe?"probe":"matches";
const harness=await startHarness(name);
const output=harness.out+"/"+name+".jsonl";
const completed=new Set(existsSync(output)?readFileSync(output,"utf8").trim().split(/\r?\n/).filter(Boolean).map(line=>{
  const item=JSON.parse(line);
  assert.equal(item.bundle,harness.meta.bundle);
  return item.id;
}):[]);
const queue=cases.filter(job=>!completed.has(job.id)).slice(0,probe?1:cases.length);
async function run() {
  while(queue.length){
    const job=queue.shift();
    const page=await harness.open();
    try {
      const data=await page.evaluate(async({sfen,pair,assigned,cap})=>{
        const [left,right]=pair.split("/");
        let state=dojo.parseSfenPosition(sfen);
        const log=[];
        let outcome="ply-cap",winner=null;
        for(let ply=0;ply<cap;ply++) {
          const side=state.turn;
          const level=side===assigned?left:right;
          const settings=dojo.boginSearchSettings(dojo.defaultEngineSettings,level);
          const then=performance.now();
          let usi,source;
          if(level==="intro"){
            usi=dojo.moveToUsi(dojo.chooseFallbackMove(state,settings)); source="practice";
          } else {
            const result=await dojo.requestBestMove(state,settings);
            usi=result.bestmove; source=result.source;
          }
          const ms=Math.round(performance.now()-then);
          if(source==="fallback"){outcome="engine-unavailable";break;}
          if(usi==="resign"){outcome="resignation";winner=dojo.otherColor(side);break;}
          if(usi==="win"){outcome="declaration-review";break;}
          const move=dojo.generateLegalMoves(state).find(m=>dojo.moveToUsi(m)===usi);
          if(!move){outcome="invalid-move";break;}
          log.push({side,level,source,usi,ms});
          state=dojo.applyMove(state,move);
          if(state.result){
            outcome=state.result;
            if(outcome.startsWith("先手の勝ち"))winner="black";
            if(outcome.startsWith("後手の勝ち"))winner="white";
            if(outcome==="合法手なし")winner=side;
            break;
          }
        }
        return {outcome,winner,cap,log,final:dojo.toSfen(state)};
      },{...job,cap:probe?4:180});
      appendFileSync(output,JSON.stringify({...job,...data,bundle:harness.meta.bundle})+"\n");
      completed.add(job.id);
      console.log(completed.size,job.id,data.log.length,data.outcome);
    } finally { await page.close(); }
  }
}
try {
  const results=await Promise.allSettled(Array.from({length:workers},run));
  for(const result of results)if(result.status==="rejected")throw result.reason;
  if(!probe)assert.equal(completed.size,144);
} finally {await harness.close();}
