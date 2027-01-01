import { loadDomain } from "./test-bogin-chapter.mjs";
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
const d=await loadDomain();
const audit=[];
const normalized=new Set();
const edgeReduced=new Set();
function key(s){
  return d.positionKey({...s,board:s.board.map(row=>row.map((piece,i)=>
    (i===0||i===8)&&piece?.kind==="P"&&!piece.promoted?null:piece))});
}
const enroll=(state,id,strict=true)=>{
  if(strict){
    assert(!normalized.has(d.positionKey(state)),id+" repeats a position");
    assert(!edgeReduced.has(key(state)),id+" changes only edge pawns");
  }
  normalized.add(d.positionKey(state));
  edgeReduced.add(key(state));
};
for(const t of d.tasks)enroll(d.replayUsi(t.prefix),t.id,false);
for(const l of d.boginLines){
  let s=d.initialState();
  for(const step of l.plies){
    s=d.applyMove(s,d.parseUsiMove(step.usi));
    enroll(s,l.id,false);
  }
}
for(const t of d.chapterDrills)enroll(d.replayUsi(t.moves),t.id,t.scene===5);
const start=new Date(2027,0,3,23,40).getTime();
const tomorrow=new Date(2027,0,4,0,10).getTime();
let m=d.emptyMastery();
const intents=new Set();
const solve=(data,item,now)=>d.recordChallenge(data,item,item.plan,item.answers[0],now);
const trialA={id:"one",at:start,start:"before",line:[...d.boginMoves("breakthrough",22).slice(14),"8g8f","8b8f"]};
const trialB={id:"two",at:start,start:"block",line:[...d.boginMoves("block").slice(18),"P*8g","8f8b","7g7f","7c7d"]};
const attempted=d.recordChallenge(m,d.levels.T[0],d.levels.T[0].plan,d.levels.T[0].answers[0],start);
assert.equal(attempted,m);
for(const level of ["G","T","R"]){
  const now=level==="R"?tomorrow:start;
  if(level==="R"){
    assert.equal(d.canOpenLevel(m,level,start+60_000),false);
    assert.equal(d.canOpenLevel(m,level,tomorrow),true);
    assert.equal(solve(m,d.levels.R[0],start),m);
  }
  const list=d.levels[level];
  assert.equal(list.length,level==="G"?5:10);
  assert.equal(new Set(list.map(x=>x.plan)).size,3);
  for(const [i,t] of list.entries()){
    const s=d.parseSfenPosition(t.sfen);
    assert(!d.isInCheck(s,d.otherColor(s.turn)),t.id+" starts with the opponent in check");
    enroll(s,t.id);
    assert(!intents.has(t.intent),t.id);
    intents.add(t.intent);
    assert.equal(t.hints.length,2);
    const legal=d.generateLegalMoves(s).map(d.moveToUsi).sort();
    for(const answer of t.answers){
      assert(legal.includes(answer),t.id);
      const result=d.applyMove(s,d.parseUsiMove(answer));
      assert(d.legalAnswer(result,t.reply),t.id+" "+answer);
      assert(d.firstCorrect(t,d.recordChallenge(m,t,t.plan,answer,now).items[t.id]));
    }
    const [wrong,reply]=t.trap;
    assert(legal.includes(wrong)&&!t.answers.includes(wrong),t.id);
    assert(d.legalAnswer(d.applyMove(s,d.parseUsiMove(wrong)),reply),t.id+" trap");
    audit.push({id:t.id,sfen:t.sfen,moves:[],answers:t.answers,reply:t.reply,legal,counterexample:{move:wrong,reply}});
    const hinted=d.challengeHint(m,t,now);
    assert(!d.firstCorrect(t,solve(d.restoreMastery(hinted),t,now).items[t.id]));
    const different=d.strategies.find(plan=>plan!==t.plan);
    const wrongPlan=d.recordChallenge(m,t,different,t.answers[0],now);
    assert(!d.firstCorrect(t,solve(d.restoreMastery(wrongPlan),t,now).items[t.id]));
    if(i%5===0)m=d.recordChallenge(m,t,t.plan,wrong,now);
    m=solve(m,t,now);
    assert.equal(solve(m,t,now),m);
    assert.equal(d.challengeHint(m,t,now),m);
    assert.equal(d.firstCorrect(t,m.items[t.id]),i%5!==0);
    assert.deepEqual(d.restoreMastery(JSON.parse(JSON.stringify(m))),m);
  }
  assert.equal(d.levelResult(m,level).passed,true);
  assert.equal(d.levelResult(m,level).independent,d.levels[level].length*.8);
  assert.equal(d.rankStatus(m,"銀").masterReady,false);
}
const approved={gold:true,transfer:true};
assert.equal(d.rankStatus(m,"銀",approved).title,"銀");
m=d.addTrial(m,trialA);
assert.equal(d.rankStatus(m,"銀",approved).title,"金");
assert.equal(d.addTrial(m,trialA),m);
assert.equal(d.addTrial(m,{...trialA,id:"copy"}),m);
assert.equal(d.addTrial(m,{...trialB,id:"one"}),m);
assert.equal(d.addTrial(m,{...trialB,line:trialB.line.slice(0,2)}),m);
assert.equal(d.addTrial(m,{...trialB,line:["9g9f",...trialB.line.slice(1)]}),m);
const below=d.restoreMastery(m);
below.items.G02.first.hint=1;
assert.equal(d.rankStatus(below,"銀",approved).title,"銀");
m=d.addTrial(m,trialB);
assert.equal(d.rankStatus(m,"銀",approved).title,"皆伝");
assert.equal(d.rankStatus(m,"銀").title,"銀","no unapproved rank");
assert.deepEqual(d.restoreMastery(m),m);
assert.deepEqual(d.restoreMastery(null),d.emptyMastery());
assert.deepEqual(d.restoreMastery({...m,version:"unknown"}),d.emptyMastery());
const invalid=d.restoreMastery({...m,items:{G01:{first:{plan:"待つ",usi:"Z",at:start}},T01:m.items.T01},games:[{},null]});
assert.equal(d.levelResult(invalid,"G").independent,0);
assert.equal(invalid.games.length,0);
const p=d.creditGame(d.emptyProgress(),"bogin","g1");
assert.equal(d.creditGame(p,"bogin","g1"),p);
assert.equal(d.creditGame(p,"bogin","g2").guides.bogin,2);
const cleared={...d.emptyChapter,version:2,practice:true,review:true,drills:Object.fromEntries(d.chapterDrills.map(item=>[item.id,{...d.emptyDrill,solved:item.answers[0],firstIndependent:true}]))};
assert(d.chapterResults(cleared).complete);
delete cleared.drills["exam-wait"];
assert(!d.chapterResults(d.restoreChapter(cleared)).complete);
assert(d.chapterResults(d.restoreChapter({...cleared,version:undefined})).complete);
delete cleared.drills.dragon;
assert.equal(d.chapterResults(cleared).title,null);
writeFileSync(".tmp/bogin-mastery-audit.json",JSON.stringify(audit,null,2));
console.log("PASS 25 challenge positions, all choices and replies, day boundary, non-duplicated games, approval, ranks and migration");
