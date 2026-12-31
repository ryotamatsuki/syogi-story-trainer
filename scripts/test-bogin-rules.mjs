import assert from "node:assert/strict";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d = await loadDomain();
const cases=[
  ["9/4k4/9/9/9/9/9/4K4/9 b - 1",["5h6h","5b6b","6h5h","6b5b"],"千日手（指し直し）"],
  ["4k4/9/5R3/9/9/9/9/9/K8 b - 1",["4c5c","5a4a","5c4c","4a5a"],"後手の勝ち（連続王手の千日手）"],
  ["4k4/9/4R4/9/9/9/9/9/K8 w - 1",["5a4a","5c4c","4a5a","4c5c"],"後手の勝ち（連続王手の千日手）"],
  ["8k/9/9/9/9/9/5r3/9/4K4 w - 1",["4g5g","5i4i","5g4g","4i5i"],"先手の勝ち（連続王手の千日手）"]
];
for(const [sfen,cycle,outcome] of cases){
  let state=d.parseSfenPosition(sfen);
  for(let i=0;i<12;i++){
    const move=d.legalAnswer(state,cycle[i%4]);
    assert(move);
    const before=JSON.stringify(state);
    state=d.applyMove(state,move);
    assert.equal(state.result,i===11?outcome:undefined);
    if(i===11) assert.equal(JSON.parse(before).history.length,11);
  }
  assert.equal(d.positionKey(state),d.positionKey(d.parseSfenPosition(sfen)));
  assert.notEqual(d.positionKey(state),d.positionKey({...state,turn:d.otherColor(state.turn)}));
  assert.notEqual(d.positionKey(state),d.positionKey({...state,hands:{black:{P:1},white:{}}}));
}
const promoted=d.parseSfenPosition("4k4/9/9/1+R7/9/9/9/9/4K4 b - 1");
assert.equal(d.describeMove(promoted,d.parseUsiMove("8d7d")),"7四龍");
console.log("PASS fourfold repetition and perpetual check on either side, hands, turn and promoted piece notation");
