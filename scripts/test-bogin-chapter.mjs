import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";

export async function loadDomain() {
  await mkdir(".tmp", {recursive:true});
  await build({
    stdin:{contents:`
      export * from "./src/domain/boginChapter";
      export * from "./src/domain/boginCoach";
      export * from "./src/domain/boginMastery";
      export * from "./src/domain/bogin";
      export * from "./src/domain/dojo";
      export * from "./src/domain/shogi";
      export * from "./src/domain/gameFormats";
      export * from "./src/domain/tsume";
      export * from "./src/engine/boginOpponent";
    `,resolveDir:process.cwd()},
    bundle:true,platform:"node",format:"esm",outfile:".tmp/bogin-chapter-domain.mjs"
  });
  return import("../.tmp/bogin-chapter-domain.mjs");
}

if (process.argv[1]?.endsWith("test-bogin-chapter.mjs")) {
  const d=await loadDomain();
  const audit=[];
  const practicePositions=new Set();
  const examPositions=new Set();
  const solved={};
  const base=d.emptyChapter;
  for (const drill of d.chapterDrills) {
    let state=d.initialState();
    for (const [index,usi] of drill.moves.entries()) {
      const move=d.legalAnswer(state,usi);
      assert(move,`${drill.id} prefix ${index+1}: ${usi}`);
      state=d.applyMove(state,move);
      assert(!state.result,`${drill.id} reached terminal position in prefix`);
    }
    const signature=d.toSfen(state).split(" ").slice(0,3).join(" ");
    assert.equal(state.turn,"black");
    if (drill.scene<5) practicePositions.add(signature);
    else {
      assert(!practicePositions.has(signature),`${drill.id} duplicates a teaching position`);
      assert(!examPositions.has(signature),`${drill.id} duplicates an exam position`);
      assert.equal(drill.goal,d.examPrompt);
      examPositions.add(signature);
      for (const line of d.boginLines) for (let n=0;n<=line.plies.length;n+=2) {
        const example=d.replayUsi(d.boginMoves(line.id,n));
        assert.notEqual(d.toSfen(example).split(" ").slice(0,3).join(" "),signature);
      }
    }
    const record={...d.emptyDrill,strategy:drill.strategy};
    const legal=d.generateLegalMoves(state).map(d.moveToUsi).sort();
    for (const usi of drill.answers) {
      const move=d.legalAnswer(state,usi);
      assert(move,`${drill.id} answer ${usi}`);
      const after=d.applyMove(state,move);
      if (drill.reply) assert(d.legalAnswer(after,drill.reply),`${drill.id} reply ${drill.reply}`);
      const result=d.answerDrill(drill,record,move);
      assert.equal(result.solved,usi);
      assert.equal(d.answerDrill(drill,result,move),result);
      assert.equal(d.answerDrill(drill,{...record,hint:1},move).firstIndependent,false);
      if (drill.strategy) assert.equal(d.answerDrill(drill,d.emptyDrill,move),d.emptyDrill);
      solved[drill.id]=result;
    }
    const other=d.generateLegalMoves(state).find(move=>!drill.answers.includes(d.moveToUsi(move)));
    const mistake=d.answerDrill(drill,record,other);
    assert.equal(mistake.mistakes,1);
    assert.equal(d.answerDrill(drill,mistake,d.parseUsiMove(drill.answers[0])).firstIndependent,false);
    if(drill.counterexample) {
      const example=d.legalAnswer(state,drill.counterexample.move);
      assert(example);
      assert(d.legalAnswer(d.applyMove(state,example),drill.counterexample.reply));
    }
    audit.push({id:drill.id,moves:drill.moves,answers:drill.answers,reply:drill.reply,counterexample:drill.counterexample,legal});
  }
  const ranked={...base,cursor:d.chapterDrills.length,drills:solved,practice:true,review:true};
  assert.deepEqual(d.restoreChapter(JSON.parse(JSON.stringify(ranked))),ranked);
  assert.equal(d.chapterResults(ranked).percent,100);
  assert.equal(d.chapterResults(ranked).independent.length,11);
  assert.equal(d.chapterResults(ranked).complete,true);
  const {["exam-wait"]:added,...previousDrills}=ranked.drills;
  const legacy=d.restoreChapter({...ranked,drills:previousDrills});
  assert.equal(d.chapterResults(legacy).complete,true);
  assert.equal(legacy.drills["exam-wait"],undefined);
  assert.equal(d.chapterResults(ranked).title,"銀");
  const freshReplay=d.newChapterReplay("replay-1");
  assert.equal(d.replayComplete(freshReplay),false);
  const replay={...freshReplay,cursor:d.chapterDrills.length,drills:solved,practice:true,review:true};
  const extended={...ranked,replay,drillReplays:{gate:{count:2,last:solved.gate}},replayClears:1};
  const restored=d.restoreChapter(JSON.parse(JSON.stringify(extended)));
  assert.deepEqual(restored,extended);
  assert.equal(d.replayComplete(restored.replay),true);
  assert.equal(d.chapterResults(restored).title,"銀");
  assert.equal(d.chapterResults({...extended,replay:freshReplay}).complete,true);
  assert.equal(d.restoreChapter({...extended,drillReplays:{gate:{count:-1,last:solved.gate}}}).drillReplays,undefined);

  assert.equal(d.chapterResults({...ranked,review:false}).complete,false);
  assert.equal(d.chapterResults({...ranked,drills:{}}).title,null);
  assert.deepEqual(d.restoreChapter(null),base);
  assert.deepEqual(d.restoreChapter([]),base);
  assert.equal(d.restoreChapter({cursor:999,volume:10}).volume,1);
  assert.equal(d.restoreChapter({drills:{gate:{solved:"bad",hint:10}}}).drills.gate.solved,undefined);
  const today=1_800_000_000_000;
  const day=86_400_000;
  const chapter={...base,drills:{
    gate:{...solved.gate,solvedAt:today},
    push:{...solved.push,firstIndependent:false,solvedAt:today},
    open:{...solved.open,solvedAt:undefined},
    "exam-defend":solved["exam-defend"],
    clear:solved.clear
  }};
  const enrolled=d.enrollChapterReviews(d.emptyProgress(),chapter);
  const id="bogin:chapter:gate";
  assert.equal(enrolled.recall[id].due,today+day);
  assert.deepEqual(d.dueTasks(enrolled,today).map(task=>task.id),["bogin:chapter:open","bogin:chapter:push"]);
  assert.equal(d.enrollChapterReviews(enrolled,chapter),enrolled);
  const practiced=d.recordAnswer(enrolled,id,true,false,today+day);
  assert.equal(d.enrollChapterReviews(practiced,chapter).recall[id].due,today+4*day);
  assert.equal(practiced.guides.bogin,undefined);
  const position=d.replayUsi(d.boginMoves("hold",22));
  const engineResult={source:"usi",bestmove:"9g9f",info:[
    {multipv:1,depth:12,scoreCp:32,pv:["9g9f"]},
    {multipv:2,depth:12,scoreCp:25,pv:["P*2d","3c2d","2h2d"]},
    {multipv:3,depth:12,scoreCp:20,pv:["6g6f"]}
  ]};
  assert.equal(d.moveToUsi(d.chooseBoginReply(position,engineResult,"attack")),"P*2d");
  assert.equal(d.moveToUsi(d.chooseBoginReply(position,engineResult,"defense")),"6g6f");
  assert.equal(d.boginStylePreference(position,d.parseUsiMove("3f2e"),"attack"),0,"advancing alone is not an attack");
  assert.equal(d.boginStylePreference(position,d.parseUsiMove("7h6h"),"defense"),0,"king distance alone is not a defense");
  assert.equal(d.assessBoginReply(position,{...engineResult,source:"fallback"},"defense").reason,"engine-unavailable");
  for (const alternative of [{mate:4},{scoreCp:undefined},{pv:["9z9z"]},{scoreCp:-69},{depth:11}]) {
    const only={...engineResult,info:[engineResult.info[0],{...engineResult.info[1],...alternative}]};
    assert.equal(d.chooseBoginReply(position,only,"attack"),undefined);
  }
  const inCheck=d.parseSfenPosition("4r3k/9/9/9/9/9/9/9/4K4 b - 1");
  assert.equal(d.assessBoginReply(inCheck,engineResult,"defense").reason,"in-check");
  assert.equal(d.chooseBoginReply(position,engineResult,"balanced"),undefined);
  const bounded={...engineResult,info:[engineResult.info[0],{...engineResult.info[1],bound:true}]};
  assert.equal(d.chooseBoginReply(position,bounded,"attack"),undefined);
  const outsideWindow={...engineResult,info:[engineResult.info[0],{...engineResult.info[1],scoreCp:-100}]};
  assert.equal(d.chooseBoginReply(position,outsideWindow,"attack"),undefined);
  const interrupted={...engineResult,info:[...engineResult.info,{...engineResult.info[0],depth:13,bound:true}]};
  assert.equal(d.moveToUsi(d.chooseBoginReply(position,interrupted,"attack")),"P*2d");
  const stale={...interrupted,info:[...engineResult.info,{...engineResult.info[0],depth:14,bound:true}]};
  assert.equal(d.assessBoginReply(position,stale,"attack").reason,"best-bound");
  const boundaries=[
    {id:"nifu",sfen:"4k4/9/9/9/9/9/4P4/9/4K4 b P 1",allowed:"P*4f",forbidden:"P*5f"},
    {id:"pawn-drop-mate",sfen:"4k4/2G3G2/4G4/9/9/9/9/9/4K4 b RP 1",allowed:"R*5b",forbidden:"P*5b",mate:true},
    {id:"mandatory-promotion",sfen:"8k/4P4/9/9/9/9/9/9/K8 b - 1",allowed:"5b5a+",forbidden:"5b5a"},
    {id:"leave-check",sfen:"4r3k/9/9/9/9/9/P8/9/4K4 b - 1",allowed:"5i4i",forbidden:"9g9f"}
  ];
  for(const fixture of boundaries){
    const state=d.parseSfenPosition(fixture.sfen);
    const allowed=d.legalAnswer(state,fixture.allowed);
    assert(allowed,fixture.id);
    assert(!d.legalAnswer(state,fixture.forbidden),fixture.id);
    if(fixture.mate)assert(d.applyMove(state,allowed).result,fixture.id);
    audit.push({id:fixture.id,sfen:fixture.sfen,moves:[],answers:[fixture.allowed],legal:d.generateLegalMoves(state).map(d.moveToUsi).sort()});
  }
  await writeFile(".tmp/bogin-content-audit.json",JSON.stringify(audit,null,2));
  console.log(`PASS ${d.chapterDrills.length} chapter positions and ${boundaries.length} rule fixtures: legal prefixes, authorized answers/replies, distinct exam positions, ranks, hints, strategy, restore and no duplicate scoring`);
}
