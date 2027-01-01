// Exercise only the real review path (first player's decisions), across
// every completed game. Do not add these examples to the pre-labelled set.
import {loadDomain} from "./test-bogin-chapter.mjs";
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const d=await loadDomain();
const root="docs/bogin/evidence/rc2/";
const games=readFileSync(root+"engine/matches.jsonl","utf8").trim().split(/\r?\n/).map(JSON.parse);
const fixtures=JSON.parse(readFileSync(root+"coach-fixed.json","utf8"));
const rows=[];
function inspect(state,id,move,reply,expected){
  assert.equal(state.turn,"black");
  const report=d.observeDecision(state,d.parseUsiMove(move),reply?d.parseUsiMove(reply):undefined);
  if(expected)assert.equal(report.kind,expected);
  assert(d.chapterReviewTasks.some(r=>r.id==="bogin:chapter:"+report.drill));
  rows.push({id,sfen:d.toSfen(state),move,reply,expected,...report});
}
for(const fixture of fixtures){
  inspect(d.parseSfenPosition(fixture.sfen),fixture.id,fixture.move,fixture.reply,fixture.expected);
}
for(const game of games){
  let state=d.parseSfenPosition(game.sfen);
  for(const [i,record] of game.log.entries()){
    assert.equal(record.side,state.turn);
    if(record.side==="black")inspect(state,game.id+"#"+(i+1),record.usi,game.log[i+1]?.usi);
    state=d.applyMove(state,d.parseUsiMove(record.usi));
  }
  assert.equal(d.toSfen(state),game.final);
}
writeFileSync(".tmp/bogin-observations.jsonl",rows.map(r=>JSON.stringify(r)).join("\n")+"\n");
console.log("PASS",fixtures.length,"pre-labelled and",rows.length-fixtures.length,"game observations, linked to drills");
