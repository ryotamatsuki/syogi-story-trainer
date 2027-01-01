// Regression cases for reported board facts, separate from the blind label set.
import assert from "node:assert/strict";
import {loadDomain} from "./test-bogin-chapter.mjs";
const d=await loadDomain();

const question=prefix=>d.observeDecision(d.replayUsi(prefix),d.parseUsiMove("7g7f"),d.parseUsiMove("5c5d"));
assert.match(question([]).question,/8八の角/);
assert.equal(question([]).drill,"bishop");
const moved=question(["9g9f","1c1d","8h9g","1d1e"]);
assert.doesNotMatch(moved.question,/角/);
assert.notEqual(moved.drill,"bishop");
const other=d.observeDecision(d.parseSfenPosition("4k4/9/9/9/9/9/2S6/1B7/4K4 b - 1"),d.parseUsiMove("7g7f"));
assert.notEqual(other.drill,"bishop");

for(const start of ["before","counter"]){
  const trial=(...moves)=>{
    d.replayUsi([...d.boginStart(start),...moves]);
    return d.observedSkill(start,moves);
  };
  assert.match(trial("2e2d","5c5d"),/仕掛け/);
  assert.doesNotMatch(trial("2e2d","5c5d"),/交換/);
  assert.equal(trial("2e2d","2c2d"),undefined);
  assert.equal(trial("2e2d","2c2d","9g9f"),undefined);
  assert.match(trial("2e2d","2c2d","1e2d"),/交換/);
}

const horse=d.levels.R.find(c=>c.id==="R08");
for(const answer of horse.answers){
  const note=d.candidateFeatures(d.parseSfenPosition(horse.sfen),d.parseUsiMove(answer));
  assert.match(note,/馬を取る手/);
  assert.doesNotMatch(note,/角を取る手/);
}
const task=d.chapterDrills.find(c=>c.id==="exam-attack");
const promoted={prefix:task.moves,answers:["1c2c"]};
assert.match(d.taskHint(promoted,2),/1三の全/);
assert.match(d.candidateFeatures(d.replayUsi(task.moves),d.parseUsiMove("1c2c")),/全の利き/);
const dragon=d.chapterDrills.find(c=>c.id==="exam-defend");
assert.match(d.candidateFeatures(d.replayUsi(dragon.moves),d.parseUsiMove("7h8g")),/龍を取る手/);
console.log("PASS bishop location, 2-file exchange evidence on both starts, horse, promoted silver and dragon");
