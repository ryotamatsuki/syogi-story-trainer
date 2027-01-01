import assert from "node:assert/strict";
import {build} from "esbuild";
import {mkdir,writeFile} from "node:fs/promises";
await mkdir(".tmp",{recursive:true});
await build({entryPoints:["src/domain/shogi.ts"],bundle:true,platform:"node",format:"esm",outfile:".tmp/shogi-pieces.mjs"});
const d=await import("../.tmp/shogi-pieces.mjs");
const rows=[];
function audit(id,s){const legal=d.generateLegalMoves(s).map(d.moveToUsi);rows.push({id,sfen:d.toSfen(s),moves:[],legal,answers:[]});return legal;}
const screenshot="lnsgkgsnl/9/p1pp3pp/5+Pp2/9/P3+r4/6PPP/4R4/L2GKGSNL w B3Pbsn4p 1";
const s=d.parseSfenPosition(screenshot);
const dragon={x:4,y:5};
assert.deepEqual(d.legalMovesForSquare(s,dragon).map(d.moveToUsi).sort(),["5f5b","5f5c","5f5d","5f5e","5f5g","5f5h"]);
const note=d.explainMoveRestriction(s,dragon);
assert.match(note.message,/5八の飛車から5一の玉/);
assert.deepEqual(note.focus,[{x:4,y:0},{x:4,y:7}]);
assert.throws(()=>d.applyMove(s,d.parseUsiMove("5f4f")),/Illegal move/);
assert.throws(()=>d.applyMove(s,d.parseUsiMove("5f6e")),/Illegal move/);
audit("reported-position",s);
audit("capture-pinning-rook",d.applyMove(s,d.parseUsiMove("5f5h")));
const unpinned=d.parseSfenPosition(screenshot.replace("4R4","5R3").replace("L2GKGSNL","L2KGGSNL"));
assert(!d.explainMoveRestriction(unpinned,dragon));
assert(d.legalMovesForSquare(unpinned,dragon).some(m=>d.moveToUsi(m)==="5f4f"));
assert(d.legalMovesForSquare(unpinned,dragon).some(m=>d.moveToUsi(m)==="5f6e"));
audit("unpinned-dragon",unpinned);
const kinds=["P","L","N","S","G","B","R","K","+P","+L","+N","+S","+B","+R"];
const center={x:4,y:4};
function fixture(color,kind,mode){
 const st=d.initialState(); st.board=Array.from({length:9},()=>Array(9).fill(null));st.turn=color;
 const other=color==="black"?"white":"black";
 const place=(x,y,c,k)=>st.board[y][x]={color:c,kind:k.at(-1),promoted:k.startsWith("+")};
 const own=mode==="vertical"?[4,8]:mode==="horizontal"?[0,4]:mode==="diagonal"?[0,0]:[1,8];
 const enemy=mode==="vertical"?[4,0]:mode==="horizontal"?[8,4]:mode==="diagonal"?[8,8]:null;
 if(kind!=="K")place(...own,color,"K");
 place(7,0,other,"K");
 if(enemy)place(...enemy,other,mode==="diagonal"?"B":"R");
 place(4,4,color,kind);
 return st;
}
const counts={P:1,L:4,N:2,S:5,G:6,B:16,R:16,K:8,"+P":6,"+L":6,"+N":6,"+S":6,"+B":20,"+R":20};
for(const color of ["black","white"]){
 for(const kind of kinds){
  const open=fixture(color,kind,"open");
  const moves=d.legalMovesForSquare(open,center);
  assert.equal(new Set(moves.map(m=>d.squareLabel(m.to))).size,counts[kind],color+kind);
  assert.equal(d.explainMoveRestriction(open,center),undefined);
  audit(color+kind+"-open",open);
  if(kind==="K")continue;
  for(const mode of ["vertical","horizontal","diagonal"]){
   const pinned=fixture(color,kind,mode); 
   assert(!d.isInCheck(pinned,color));
   const legal=d.legalMovesForSquare(pinned,center);
   assert(legal.every(m=>mode==="vertical"?m.to.x===4:mode==="horizontal"?m.to.y===4:m.to.x===m.to.y),color+kind+mode);
   if(!(mode==="vertical"&&["P","L"].includes(kind))&&new Set(legal.map(m=>d.squareLabel(m.to))).size<counts[kind])assert(d.explainMoveRestriction(pinned,center)?.message.includes("玉を守っています"),color+kind+mode);
   audit(color+kind+"-"+mode,pinned);
  }
 }
}
// King may not walk into an attack, and a checked side must answer the check.
const kingSafe=d.parseSfenPosition("4k4/9/9/9/3r5/9/9/9/4K4 b - 1");
assert.match(d.explainMoveRestriction(kingSafe,{x:4,y:8}).message,/玉を動かせません/);
audit("king-attacked-destinations",kingSafe);
const checked=d.parseSfenPosition("4k4/9/9/9/4r4/9/9/9/3GK4 b - 1");
assert(d.isInCheck(checked,"black"));
assert.match(d.explainMoveRestriction(checked,{x:3,y:8}).message,/王手です/);
audit("in-check",checked);
let seed=1907;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
for(let game=0;game<6;game++){
 let st=d.initialState();
 for(let ply=0;ply<48;ply++){
  const legal=audit("game-"+game+"-"+ply,st);
  if(!legal.length||st.result)break;
  st=d.applyMove(st,d.parseUsiMove(legal[Math.floor(random()*legal.length)]));
 }
}
await writeFile(".tmp/shogi-pieces-audit.json",JSON.stringify(rows));
console.log("PASS screenshot, unpin, every piece & promotion (both sides), three pin directions, game transitions:",rows.length,"positions");
