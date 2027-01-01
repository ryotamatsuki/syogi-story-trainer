// Supplementary sensitivity check. Do not feed this back to the selector.
// Replay every changed root (incl. cross-set observations) on a fresh worker
// for 4x the original time. No substitute scores for missing candidates.
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {startHarness} from "./bogin-wasm-harness.mjs";

const dir=process.env.BOGIN_EVIDENCE_DIR??"reports/rc2-cpu";
process.env.BOGIN_EVIDENCE_DIR=dir;
const restricted=process.argv.includes("--pair");
const name=restricted?"pair":"stress";
const rows=readFileSync(dir+"/profiles-test.jsonl","utf8").trim().split(/\r?\n/).map(JSON.parse);
assert.equal(rows.length,40);
const cases=rows.flatMap(row=>["attack","defense"].filter(style=>row.choices[style].usi!==row.best).map(style=>({
  sfen:row.sfen,game:row.game,group:row.style,style,best:row.best,choice:row.choices[style].usi,
  originalDepth:row.choices[style].depth,originalGap:row.choices[style].scoreGap
})));
const harness=await startHarness(name,{profiles:true});
const original=JSON.parse(readFileSync(dir+"/profiles-test-env.json","utf8"));
for(const k of ["bundle","worker","wasm","weights"])assert.deepEqual(harness.meta[k],original[k]);
const log=[];
try{
  for(const entry of cases){
    const page=await harness.open();
    try{
      const {info,bestmove,source,elapsedMs}=await page.evaluate(async ({sfen,restricted,best,choice})=>{
        const start=performance.now();
        // Optional secondary diagnostic. Compare just the two played roots
        // in one deeper MultiPV, never re-rank or re-score the holdout.
        const result=restricted?await dojo.searchBrowserEngine(
          "position sfen "+sfen,5600,8,5600,best+" "+choice
        ):await dojo.requestBestMove(dojo.parseSfenPosition(sfen),{
          ...dojo.boginSearchSettings(dojo.defaultEngineSettings,"normal"),moveTimeMs:2800
        });
        return {...result,elapsedMs:Math.round(performance.now()-start)};
      },{...entry,restricted});
      if(restricted)assert(info.every(l=>[entry.best,entry.choice].includes(l.pv[0])));
      assert.equal(source,"usi");
      const latest=info.filter(line=>(line.multipv??1)===1).at(-1)?.depth;
      let status="missing",depth,gap;
      for(const n of [latest,latest-1]){
        if(n<entry.originalDepth)continue;
        const same=info.filter(l=>l.depth===n&&l.pv?.length);
        const pair=[entry.best,entry.choice].map(usi=>same.findLast(l=>l.pv[0]===usi));
        if(pair.some(l=>!l||l.bound))continue;
        if(pair.some(l=>l.mate!==undefined)){status="mate-review";depth=n;break;}
        if(pair.some(l=>!Number.isFinite(l.scoreCp)))continue;
        depth=n;gap=pair[0].scoreCp-pair[1].scoreCp;
        status=gap>100?"above-window":"within-window";
        break;
      }
      log.push({...entry,bestmove,source,elapsedMs,latest,status,depth,gap,info});
      writeFileSync(dir+"/"+name+".jsonl",log.map(row=>JSON.stringify(row)).join("\n")+"\n");
    }finally{await page.close();}
  }
  const summary=log.map(({sfen,info,...item})=>item);
  writeFileSync(dir+"/"+name+"-summary.json",JSON.stringify(summary,null,2)+"\n");
  console.table(summary.map(({game,group,style,originalGap,status,gap})=>({game,group,style,originalGap,status,gap})));
}finally{await harness.close();}
