import { build } from "esbuild";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
await mkdir(".tmp",{recursive:true});
await build({stdin:{contents:'export * from "./src/domain/dojo"; export * from "./src/domain/shogi";',resolveDir:process.cwd()},bundle:true,platform:"node",format:"esm",outfile:".tmp/dojo-test.mjs"});
const d=await import("../.tmp/dojo-test.mjs");
let p=d.emptyProgress(), count=0;
for(const course of d.courses){
  for(const kind of ["basic","branch"]){
    const path=d.pathTasks(course,kind);
    for(const task of path){
      const state=d.replayUsi(task.prefix);
      assert.equal(state.turn,"black",task.id);
      const answer=d.legalAnswer(state,task.answers[0]);assert(answer,task.id);
      const next=d.applyMove(state,answer);
      assert(d.legalAnswer(next,task.opponent),task.id+" opponent "+task.opponent);
      d.replayUsi([...task.prefix,task.answers[0],task.opponent]);
      assert(d.taskHint(task,3).includes("この課題の例"));
      p=d.recordAnswer(p,task.id,true,false,0);
      count++;
    }
    const end=d.replayUsi(d.courseEnd(course,kind));assert.equal(end.turn,"black");
    assert(d.pathDone(p,course,kind));
  }
}
assert(!d.courseUnlocked(p,1));p.guides.bogin=1;assert(d.courseUnlocked(p,1));
let r=d.emptyProgress();r=d.recordAnswer(r,d.tasks[0].id,true,false,0);
assert.equal(r.recall[d.tasks[0].id].due,86400000);
r=d.recordAnswer(r,d.tasks[0].id,true,false,86400000);
assert.equal(r.recall[d.tasks[0].id].due,4*86400000);
r=d.recordAnswer(r,d.tasks[0].id,true,true,2*86400000);
assert.equal(r.recall[d.tasks[0].id].streak,0);assert.equal(d.dueTasks(r,2*86400000).length,1);
assert.equal(new Set(d.dailyTasks("2026-12-31").map(x=>x.id)).size,3);
assert.deepEqual(d.dailyTasks("2026-12-31"),d.dailyTasks("2026-12-31"));
const state=d.replayUsi(["7g7f","3c3d","8h3c+","2b3c"]);
const personal=d.personalTask(state,"black");assert(personal);
for(const usi of personal.answers){const before=d.replayUsi(personal.prefix);const m=d.legalAnswer(before,usi);assert(m);const after=d.applyMove(before,m);assert(!d.generateLegalMoves(after).some(r=>r.to.x===m.to.x&&r.to.y===m.to.y));}
r=d.addPersonal(r,personal);r=d.addPersonal(r,personal);assert.equal(r.personal.length,1);
console.log(JSON.stringify({courses:d.courses.length,paths:d.courses.length*2,tasks:count,personalAnswers:personal.answers.length,recall:"pass",chapter:"pass",daily:"pass",personal:"pass"}));
