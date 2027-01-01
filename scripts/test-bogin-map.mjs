import assert from "node:assert/strict";
import {writeFile} from "node:fs/promises";
import {loadDomain} from "./test-bogin-chapter.mjs";
const d=await loadDomain();
const ends=[],audit=[],seen=new Set();
function verify(node,parent){
  assert.equal(node.depth,node.prefix.length);
  assert.equal(node.from,parent?.depth??0);
  if(parent)assert.deepEqual(node.prefix.slice(0,parent.depth),parent.prefix);
  for(const id of node.routes)assert.deepEqual(d.boginMoves(id,node.depth),node.prefix);
  const children=new Set(node.children.map(n=>n.prefix[node.depth]));
  assert.equal(children.size,node.children.length);
  assert(node.ends.length||node.children.length!==1);
  for(const id of node.ends){ends.push(id);assert.deepEqual(d.boginMoves(id),node.prefix);}
  assert.deepEqual([...node.routes].sort(),[...node.ends,...node.children.flatMap(c=>c.routes)].sort());
  for(const child of node.children)verify(child,node);
}
verify(d.boginMap);
assert.deepEqual(ends.sort(),d.boginLines.map(l=>l.id).sort());
assert.deepEqual(d.mapForks.map(n=>n.depth).sort((a,b)=>a-b),[6,11,11,13,17,19,20]);
for(const l of d.boginLines){
  let state=d.initialState();
  for(let n=0;n<=l.plies.length;n++){
    const moves=d.boginMoves(l.id,n),key=moves.join(" ");
    assert.equal(d.validMapStart({line:l.id,cursor:n}),n%2===0);
    if(!seen.has(key)){
      seen.add(key);
      audit.push({id:l.id+":"+n,moves,legal:d.generateLegalMoves(state).map(d.moveToUsi),answers:n<l.plies.length?[l.plies[n].usi]:[]});
    }else if(n<l.plies.length)assert(d.legalAnswer(state,l.plies[n].usi));
    if(n<l.plies.length){const m=d.legalAnswer(state,l.plies[n].usi);assert(m);state=d.applyMove(state,m);}
  }
}
assert.equal(d.mapDrills.length,13);
for(const drill of d.chapterDrills){
  const link=d.mapDrills.find(x=>x.id===drill.id);
  assert(link);
  const best=Math.max(...d.boginLines.map(l=>d.commonPrefix(drill.moves,d.boginMoves(l.id))));
  assert.equal(link.cursor,best);
  assert.equal(link.exact,best===drill.moves.length);
  assert.deepEqual(d.boginMoves(link.line,best),drill.moves.slice(0,best));
  assert(d.drillsOnLine(link.line).includes(link));
}
for(const invalid of [null,{}, {line:"bad",cursor:0},{line:"breakthrough",cursor:-2},{line:"breakthrough",cursor:100},{line:"breakthrough",cursor:1.2}])assert(!d.validMapStart(invalid));
await writeFile(".tmp/bogin-map-audit.json",JSON.stringify(audit));
console.log("PASS",JSON.stringify({routes:ends.length,forks:d.mapForks.length,drills:d.mapDrills.length,positions:audit.length,legalMoves:audit.reduce((s,r)=>s+r.legal.length,0)}));
