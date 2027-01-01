// Recount the immutable published logs without re-running the timed search.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const read = name => readFileSync(`docs/bogin/evidence/${name}-r3.jsonl`, "utf8").trim().split(/\r?\n/).map(JSON.parse);
const rows = read("opponents"), games = read("difficulty");
const count = (list, fn) => list.filter(fn).length;
const by = (list, fn) => Object.fromEntries(Object.entries(Object.groupBy(list, fn)).map(([key,group])=>[key,group.length]));
assert.equal(new Set(rows.map(row=>row.sfen.split(" ").slice(0,3).join(" "))).size,42);
assert.equal(games.length,108);
assert.equal(new Set(games.map(g=>[g.start,g.difficulty,g.opponent,g.assigned].join("/"))).size,108);
const style = {};
for (const [set, group] of Object.entries(Object.groupBy(rows, row=>row.set))) {
  style[set] = { n:group.length };
  for(const key of ["attack","defense","balanced"]) {
    const choices = group.map(row=>row.choices[key]);
    const before = count(choices,item=>item.originalScore>0);
    const after = count(choices,item=>item.chosenScore>0);
    const excluded = Object.fromEntries(Object.keys(choices[0].excluded).map(reason=>[reason,choices.reduce((n,item)=>n+item.excluded[reason],0)]));
    style[set][key]={before,after,deltaPoints:100*(after-before)/group.length,changed:count(group,row=>row.best!==row.choices[key].usi),reasons:by(choices,x=>x.reason),excluded};
  }
}
const difficulty = {};
for(const [pair,list] of Object.entries(Object.groupBy(games,g=>g.difficulty+"/"+g.opponent))) {
  const counts=by(list,g=>{
    if(g.outcome==="ply-cap")return "capped";
    const side={"先手の勝ち":"black","後手の勝ち":"white"}[g.outcome];
    assert(side);
    return side===g.assigned?"leftWins":"rightWins";
  });
  difficulty[pair]={games:list.length,leftWins:0,rightWins:0,draws:0,capped:0,...counts};
}
assert.equal(count(games,g=>g.outcome==="ply-cap"),69);
console.log(JSON.stringify({source:"27d2e852d37e946dd34ce739948cc1c09f54d5ea",style,difficulty},null,2));
