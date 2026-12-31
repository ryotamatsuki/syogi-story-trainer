import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d=await loadDomain();
const cases=JSON.parse(readFileSync("docs/bogin/evidence/rc2/coach-fixed.json","utf8"));
const matrix={};
const rows=cases.map(({id,sfen,move,reply,expected})=>{
  const state=d.parseSfenPosition(sfen);
  const result=d.observeDecision(state,d.parseUsiMove(move),reply?d.parseUsiMove(reply):undefined);
  const row=matrix[expected]??={};
  row[result.kind]=(row[result.kind]??0)+1;
  assert(d.chapterReviewTasks.some(t=>t.id==="bogin:chapter:"+result.drill));
  return {id,expected,...result};
});
const judged=rows.filter(item=>item.kind!=="defer");
const mismatches=judged.filter(row=>row.kind!==row.expected);
const stats={n:rows.length,classified:judged.length,deferred:rows.length-judged.length,
  precision:1-mismatches.length/judged.length,matrix,mismatches};
console.log(JSON.stringify(stats));
writeFileSync(".tmp/coach-results.json",JSON.stringify({stats,rows},null,2)+"\n");
assert(rows.length>=30&&stats.precision>=.8);
assert.equal(mismatches.length,0);
const best={depth:9,multipv:1,pv:["2g2f"],scoreCp:49};
const alt={depth:9,multipv:2,pv:["7g7f"],scoreCp:-14};
function compare(a,b,source="usi"){
  return d.comparisonScores({source,info:[a,b],bestmove:"2g2f"},"7g7f");
}
assert.deepEqual(compare(best,alt),{actualScore:-14,candidateScore:49,depth:9});
assert.equal(compare(best,alt,"fallback"),undefined);
for(const change of [{bound:true},{depth:8},{mate:3},{scoreCp:undefined},{pv:["6i7h"]}]){
  assert.equal(compare({...best,...change},alt),undefined);
  assert.equal(compare(best,{...alt,...change}),undefined);
}
console.log("PASS comparison rejects missing, mismatched, mate and bounded lines");
