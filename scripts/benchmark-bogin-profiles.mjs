import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { startHarness,frozen } from "./bogin-wasm-harness.mjs";

const stage=process.argv.includes("--test")?"test":"tune";
const cases=frozen("profiles").filter(item=>item.stage===stage);
assert.equal(cases.length,stage==="test"?40:16);
const name="profiles-"+stage;
const harness=await startHarness(name,{profiles:true});
try {
  const page=await harness.open();
  const rows=[];
  for(const entry of cases){
    const row=await page.evaluate(async entry=>{
      const state=dojo.parseSfenPosition(entry.sfen);
      const settings=dojo.boginSearchSettings(dojo.defaultEngineSettings,"normal");
      const start=performance.now();
      const result=await dojo.requestBestMove(state,settings);
      const searched=performance.now();
      const legal=dojo.generateLegalMoves(state);
      const original=legal.find(m=>dojo.moveToUsi(m)===result.bestmove);
      if(result.source!=="usi"||!original)throw Error(JSON.stringify(result));
      const choices={};
      for(const profile of ["attack","defense","balanced"]){
        const t=performance.now();
        const {move,...metrics}=dojo.assessBoginReply(state,result,profile);
        const elapsedMs=Math.round(searched-start+performance.now()-t);
        const chosen=move??original;
        const usi=dojo.moveToUsi(chosen);
        if(!legal.some(m=>dojo.moveToUsi(m)===usi))throw Error("illegal "+usi);
        const before=metrics.candidates[0]?.features??dojo.boginFeatures(state,original,profile);
        const after=metrics.candidates.find(r=>r.usi===usi)?.features??before;
        choices[profile]={...metrics,usi,before,after,elapsedMs};
      }
      return {...entry,source:result.source,moveTimeMs:settings.moveTimeMs,multiPV:settings.multiPV,
        actualSearchMs:Math.round(searched-start),legal:legal.length,best:result.bestmove,info:result.info,choices};
    },entry);
    assert.equal(row.choices.balanced.usi,row.best);
    for(const choice of Object.values(row.choices))if(choice.usi!==row.best)assert(choice.scoreGap>=0&&choice.scoreGap<=100);
    rows.push(row);
    writeFileSync(harness.out+"/"+name+".jsonl",rows.map(r=>JSON.stringify(r)).join("\n")+"\n");
  }
  for (const style of ["attack","defense"]){
    const group=rows.filter(r=>r.style===style);
    console.log(style,group.length,group.filter(r=>r.choices[style].before.length).length,"->",group.filter(r=>r.choices[style].after.length).length);
    console.table(group.map(r=>({game:r.game,best:r.best,sel:r.choices[style].usi,gap:r.choices[style].scoreGap,
      reason:r.choices[style].reason,n:r.choices[style].eligible,evidence:r.choices[style].after.map(t=>t.kind).join(",")})));
  }
}finally{await harness.close();}
