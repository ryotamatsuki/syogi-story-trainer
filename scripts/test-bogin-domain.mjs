import {build} from "esbuild";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
await mkdir(".tmp",{recursive:true});
await build({stdin:{contents:'export * from "./src/domain/dojo"; export * from "./src/domain/shogi"; export * from "./src/domain/bogin";',resolveDir:process.cwd()},bundle:true,platform:"node",format:"esm",outfile:".tmp/bogin-test.mjs"});
const d=await import("../.tmp/bogin-test.mjs");
let count=0;
for(const l of d.boginLines){
  let s=d.initialState();
  for(const [i,p] of l.plies.entries()){
    const m=d.legalAnswer(s,p.usi);assert(m,l.id+":"+i+" "+p.usi);assert(p.note);if(i%2===0 && i>=l.fork)assert(p.goal,l.id+":"+i);
    s=d.applyMove(s,m);assert(!s.result,l.id+":"+i);count++;
  }
  assert.equal(s.turn,"black");assert.equal(l.fork%2,0);
  if(["bishop","counter","block"].includes(l.id)){assert.deepEqual(d.boginMoves(l.id,l.fork-1),d.boginMoves("breakthrough",l.fork-1));assert.notEqual(l.plies[l.fork-1].usi,d.boginLine("breakthrough").plies[l.fork-1].usi);}
}
const end=d.replayUsi(d.boginMoves("breakthrough",21));
assert.equal(end.board[2][7].kind,"R");assert.equal(end.board[2][7].promoted,true);assert.equal(end.hands.black.G,1);assert.equal(end.hands.white.S,1);
const block=d.replayUsi(d.boginMoves("block",18));
assert.equal(block.board[5][7].kind,"P");assert.equal(block.board[5][7].color,"white");
assert(!d.legalAnswer(block,"2h2c+"));assert(d.legalAnswer(block,"2h2f"));
const before=d.replayUsi(d.boginMoves("breakthrough",14));assert(d.legalAnswer(before,"2e2d"));
for(const t of d.modelTasks){const s=d.replayUsi(t.prefix);assert.equal(s.turn,"black");assert(d.legalAnswer(s,t.answers[0]));assert(d.legalAnswer(d.applyMove(s,d.legalAnswer(s,t.answers[0])),t.opponent));}
for(const start of d.BOGIN_STARTS){const s=d.replayUsi(d.boginStart(start.id));assert.equal(s.turn,"black");assert(d.generateLegalMoves(s).length);}
let p=d.emptyProgress();
for(const t of d.modelTasks)p=d.recordAnswer(p,t.id,true,false,0);
assert(!d.chapterDone(p,d.courses[0]));p.guides.bogin=1;assert(d.chapterDone(p,d.courses[0]));assert(d.courseUnlocked(p,1));
assert.equal(d.dueTasks(p,86400000).length,d.modelTasks.length);
console.log(JSON.stringify({lines:d.boginLines.length,plies:count,modelTasks:d.modelTasks.length,starts:d.BOGIN_STARTS.length,breakthrough:"verified dragon + gold/silver exchange",branches:"verified common prefix and divergent opponent",review:"pass",chapter:"pass"}));
