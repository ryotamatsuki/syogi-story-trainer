import {loadDomain} from "./test-bogin-chapter.mjs";
import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";

const d=await loadDomain();
const line=[...d.boginMoves("hold",12),..."8g8f 8b8f 9g9f 8f8h+ 7i8h B*6h 7h6h P*8e B*9g 5c5d 6g6f 5d5e R*5d 6a5b 5d8d 5e5f 8d8a+ 5f5g+ 8a7a".split(" ")];
const mate=d.replayUsi(line);
assert.equal(mate.result,"先手の勝ち");
const resign={...d.replayUsi(["7g7f"]),result:"先手の勝ち（投了）"};
const cycle=(sfen,moves)=>d.importSfen("position sfen "+sfen+" moves "+[...moves,...moves,...moves].join(" "));
const repeated=cycle("9/4k4/9/9/9/9/9/4K4/9 b - 1",["5h6h","5b6b","6h5h","6b5b"]);
const perpetual=cycle("4k4/9/5R3/9/9/9/9/9/K8 b - 1",["4c5c","5a4a","5c4c","4a5a"]);
const promoted=d.importSfen("position sfen 4k4/9/9/1+R7/9/9/9/9/4K4 b - 1 moves 8d7d");
const matrix=[];
for (const [id,game] of Object.entries({mate,resign,promoted,repeated,perpetual,interrupted:d.replayUsi(line.slice(0,20))})) {
  game.history[0].comment="初手の記録\nこの手を見直す";
  for(const format of ["json","sfen","kif","csa"]){
    const text=d.exportGameText(game,format);
    const copy=d.importGameFileContent(text,"sample."+format);
    assert.equal(d.toSfen(copy),d.toSfen(game),id+":"+format);
    assert.deepEqual(copy.history.map(m=>m.usi),game.history.map(m=>m.usi));
    if(format!=="sfen"){
      assert.deepEqual(d.exportGameJson(copy),d.exportGameJson(game),id+":"+format);
    }else if(id!=="resign")assert.equal(copy.result,game.result);
    if(format==="csa"){
      if(id==="mate"){assert(text.includes("+8171RY"));assert(text.endsWith("%TSUMI\n"));}
      if(id==="promoted")assert(text.includes("+8474RY"));
      if(id==="resign")assert(text.endsWith("%TORYO\n"));
      if(id==="repeated")assert(text.endsWith("%SENNICHITE\n"));
      if(id==="perpetual")assert(text.endsWith("%+ILLEGAL_ACTION\n"));
    }
    matrix.push({id,format,plies:game.history.length,sfen:d.toSfen(copy),result:copy.result??null});
  }
}
for(const invalid of [
  {...d.exportGameJson(mate),result:"後手の勝ち"},
  {...d.exportGameJson(mate),sfen:d.toSfen(d.initialState())},
  {...d.exportGameJson(repeated),moves:[...d.exportGameJson(repeated).moves,"5h6h"]},
  {moves:[{usi:"7g7f",color:"white"}]},
  {moves:["7g7fBroken"]}
])assert.throws(()=>d.importGameFileContent(JSON.stringify(invalid)));
for(const invalid of ["-3334FU","+7776KI","+7776FU\n+2726FU","+7776FU\n-3334FU\n+0076TO"])
  assert.throws(()=>d.importGameFileContent(invalid,"bad.csa"));
assert.throws(()=>d.importSfen("9/9/9/9/9/9/9/9/9 q - 1"));
assert.throws(()=>d.importSfen("9/9/9/9/8X/9/9/9/9 b - 1"));
const old=d.exportGameText(mate,"csa").replace("+8171RY","+8171HI").replace("%TSUMI","%TORYO");
assert.deepEqual(d.exportGameJson(d.importCsa(old)),d.exportGameJson(mate));
const progress=d.recordAnswer(d.emptyProgress(),"kept",true,false,1);
progress.guides.bogin=2;
const damaged=d.restoreDojo({...progress,recall:{...progress.recall,bad:null},daily:{a:1,b:["kept"]},personal:[null,{}],creditedGames:[1,"finished"]});
assert.deepEqual(damaged,{...progress,daily:{b:["kept"]},creditedGames:["finished"]});
await writeFile(".tmp/bogin-records.json",JSON.stringify(matrix,null,2)+"\n");
console.log("PASS 24 round trips (4 formats x 6 games), 11 invalid records, legacy CSA and partial save recovery");
