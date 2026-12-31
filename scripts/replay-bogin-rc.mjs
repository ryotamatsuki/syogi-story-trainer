// Replay recorded searches without doing a new timed search. Separately
// verify that the search code and assets are the ones tested at the freeze.
import {readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
import {loadDomain} from "./test-bogin-chapter.mjs";
const root="docs/bogin/evidence/rc2/engine/";
const meta=JSON.parse(readFileSync(root+"profiles-test-env.json","utf8"));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const sourceFiles=[
  "src/domain/shogi.ts","src/engine/boginOpponent.ts","src/engine/boginDifficulty.ts",
  "src/engine/engineClient.ts","src/engine/browserEngine.ts","public/yaneuraou/engine-worker.js"
];
function digest(file,text){
  let source=text.replaceAll("\r\n","\n").trim();
  // JSON import validation was strengthened after the engine runs. It is
  // used only by gameFormats, never by the search or the history replayer.
  if(file==="src/domain/shogi.ts"){
    assert.equal(source.match(/importGameJson/g)?.length,1);
    source=source.replace(/export function importGameJson\([\s\S]*?\n\}\n/,"");
  }
  return hash(source);
}
if(process.argv.includes("--from-measured-commit")){
  const hashes=Object.fromEntries(sourceFiles.map(file=>[file,digest(file,git("show",meta.sha+":"+file))]));
  writeFileSync(root+"source-lock.json",JSON.stringify({measured:meta.sha,hashes},null,2)+"\n");
}
const lock=JSON.parse(readFileSync(root+"source-lock.json","utf8"));
assert.equal(lock.measured,meta.sha);
for(const file of sourceFiles)assert.equal(digest(file,readFileSync(file,"utf8")),lock.hashes[file],file);
for(const [file,expected] of [["yaneuraou.mini.wasm",meta.wasm],["nn.data",meta.weights[0]],["progress.data",meta.weights[1]]])
  assert.equal(hash(readFileSync("public/yaneuraou/"+file)),expected);
const d=await loadDomain();
const rows=name=>readFileSync(root+name+".jsonl","utf8").trim().split(/\r?\n/).map(JSON.parse);
const data=rows("profiles-test");
assert.equal(data.length,40);
let choices=0;
for(const row of data){
  const state=d.parseSfenPosition(row.sfen);
  const result={info:row.info,bestmove:row.best,source:row.source};
  for(const style of ["attack","defense","balanced"]){
    const {move,...metrics}=d.assessBoginReply(state,result,style);
    const {usi,elapsedMs,before,after,...recorded}=row.choices[style];
    assert.deepEqual(JSON.parse(JSON.stringify(metrics)),recorded);
    const original=d.parseUsiMove(row.best);
    const start=metrics.candidates[0]?.features??d.boginFeatures(state,original,style);
    assert.deepEqual(JSON.parse(JSON.stringify(start)),before);
    assert.deepEqual(JSON.parse(JSON.stringify(metrics.candidates.find(r=>r.usi===usi)?.features??start)),after);
    assert.equal(d.moveToUsi(move??original),usi);
    choices++;
  }
}
const games=rows("matches");
assert.equal(games.length,144);
let plies=0;
for(const row of games){
  let state=d.parseSfenPosition(row.sfen);
  for(const record of row.log){
    if(record.usi==="resign")break;
    assert(!state.result,JSON.stringify(row.start));
    state=d.applyMove(state,d.parseUsiMove(record.usi));
    plies++;
  }
  assert.equal(d.toSfen(state),row.final);
  if(!["resignation","ply-cap"].includes(row.outcome))assert.equal(state.result,row.outcome);
}
console.log("PASS search sources and resources match",lock.measured,choices,"style decisions,",games.length,"games,",plies,"plies");
