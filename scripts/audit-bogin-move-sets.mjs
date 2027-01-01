// Full one-ply legal sets, independent of the moves actually selected.
// This includes the final positions and mirrors every boundary case.
import {loadDomain} from "./test-bogin-chapter.mjs";
import {readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
const d=await loadDomain();
const rows=readFileSync("docs/bogin/evidence/rc2/engine/matches.jsonl","utf8").trim().split(/\r?\n/).map(JSON.parse);
const output=".tmp/bogin-legal-sets.jsonl";
const checks=[];
function inspect(state,id,fixture=false){
  const legal=d.generateLegalMoves(state).map(d.moveToUsi).sort();
  assert.equal(legal.length,new Set(legal).size);
  checks.push(JSON.stringify({id,fixture,sfen:d.toSfen(state),check:d.isInCheck(state,state.turn),legal}));
}
for(const row of rows){
  let state=d.parseSfenPosition(row.sfen);
  inspect(state,row.id+".0");
  for(const [i,move] of row.log.entries()){
    assert(!state.result);
    state=d.applyMove(state,d.parseUsiMove(move.usi));
    inspect(state,row.id+"."+(i+1));
  }
  assert.equal(d.toSfen(state),row.final);
}
const extras=[
  ["double-check","4r3k/9/9/9/9/1b7/9/9/4K4 b GBS 1"],
  ["pinned-silver","4r3k/9/9/9/9/9/4S4/9/4K4 b P 1"],
  ["drop-interposition","4r3k/9/9/9/9/9/9/9/4K4 b RBGSNLP 1"],
  ["knight-check","8k/9/9/9/9/9/3n5/9/4K4 b RBGSNLP 1"],
  ["lance-promotion","8k/4L4/9/9/9/9/9/9/K8 b L 1"],
  ["knight-promotion","8k/9/4N4/9/9/9/9/9/K8 b N 1"],
  ["tokin-file","8k/9/9/9/4+P4/9/9/9/K8 b P 1"],
  ["drop-escape","4k4/2G6/4G4/9/9/9/9/9/4K4 b P 1"],
  ["drop-capture","3gk4/2G3G2/4G4/9/9/9/9/9/4K4 b P 1"],
  ["quiet-promotion","8k/9/3B5/9/9/9/9/9/K8 b - 1"],
  ["horse-and-dragon","8k/9/9/1+R7/9/9/4+b4/9/K8 b SG 1"],
  ["promoted-minors","8k/9/9/1+L+N+S5/9/9/9/9/K8 b - 1"]
];
const boundary=JSON.parse(readFileSync(".tmp/bogin-content-audit.json","utf8")).filter(r=>r.sfen);
for(const [id,sfen] of [...extras,...boundary.map(r=>[r.id,r.sfen])]){
  const state=d.parseSfenPosition(sfen);
  assert(!d.isInCheck(state,d.otherColor(state.turn)),id);
  inspect(state,"fixture-"+id,true);
  const board=state.board.slice().reverse().map(r=>r.slice().reverse().map(p=>p?{...p,color:d.otherColor(p.color)}:null));
  const r={...state,turn:d.otherColor(state.turn),board,hands:{black:state.hands.white,white:state.hands.black}};
  inspect(r,"reverse-"+id,true);
}
writeFileSync(output,checks.join("\n")+"\n");
console.log("PASS",rows.length,"games,",checks.length,"legal sets emitted");
