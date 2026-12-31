import assert from "node:assert/strict";
import { mkdir,writeFile } from "node:fs/promises";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d=await loadDomain();
// Composed, reduced-material positions for assessor-led trials, never imported by the UI.
// A/B pairs have a shared objective but different piece geometry. Equivalence is provisional.
const pairs=[
  ["飛車の成り込み","飛車で駒を取り、敵陣で成れるか。",["2fR 2cS","2f2c+"],["7eR 7bG","7e7b+"],"飛車の筋が空き、着地点が成り区域にある。"],
  ["斜めの進出","銀を使って相手の駒を取れるか。",["4eS 3dP","4e3d"],["7fS 8eG","7f8e"],"銀は斜めへ一升動ける。"],
  ["角の利き","角で駒を取れるか。",["8gB 5dR","8g5d"],["2fB 5cS","2f5c"],"途中の升が空いており、角の斜線が通る。"],
  ["歩による取り","歩で相手の駒を取れるか。",["2eP 2dS","2e2d"],["6gP 6fG","6g6f"],"歩は正面の隣の駒を取る。"],
  ["取り返し","近くの金で敵の駒を取れるか。",["3gG 2fR","3g2f"],["7gG 7fB","7g7f"],"金が前方に利き、相手の大駒を取れる。"],
  ["王手への対応","王手をかけた駒を取って玉を守る。",["2dB 5aR","2d5a"],["6iG 5hR","6i5h"],"王手をかけた駒を取れば、自玉への利きが消える。"],
  ["放置できない反撃","次に取られそうな大駒を安全な升へ。",["2gR 2fP","2g3g"],["8gB 8fP","8g7h"],"歩の正面の利きから大駒を外せる。"],
  ["遮断への対応","飛車と前線の間にいる駒を飛車で取る。",["2hR 2fP 2cS","2h2f"],["7hR 7eG 7cP","7h7e"],"手前の駒が飛車の利きを遮っている。"],
  ["玉に金を寄せる","敵陣へ進む前に、金を玉の隣へ寄せる。",["4gG 8bS","4g4h"],["7hG 2cB","7h6h"],"金を玉の隣に置くと玉の周りを支えられる。"],
  ["無理な前進を見送る","銀を、相手の歩に取られない隣の升へ引く。",["3fS 3eP","3f2g"],["7eS 7dP","7e8f"],"歩が次に取れる升から銀を外す。"]
];
const board=(placement)=>{
  const cells=Array.from({length:9},()=>Array(9).fill(""));
  for(const piece of ("5iK 1ak "+placement).split(" ")){
    const square=d.usiToSquare(piece.slice(0,2));
    const raw=piece[2];
    const isExtraKing=piece==="5iK"||piece==="1ak";
    const enemy=!isExtraKing&&placement.split(" ").indexOf(piece)%2===1;
    assert(!cells[square.y][square.x],piece);
    cells[square.y][square.x]=enemy?raw.toLowerCase():raw;
  }
  return cells.map(row=>row.map(piece=>piece||"1").join("").replace(/1+/g,run=>String(run.length))).join("/")+" b - 1";
};
const used=new Set(d.chapterDrills.map(drill=>d.toSfen(d.replayUsi(drill.moves)).split(" ").slice(0,3).join(" ")));
for(const line of d.boginLines)for(let n=0;n<=line.plies.length;n++)used.add(d.toSfen(d.replayUsi(d.boginMoves(line.id,n))).split(" ").slice(0,3).join(" "));
const rows=pairs.flatMap(([skill,prompt,a,b,reason],index)=>[a,b].map(([placement,recommended],version)=>{
  const id=(version===0?"D":"E")+String(index+1).padStart(2,"0");
  const sfen=board(placement);
  const fingerprint=sfen.split(" ").slice(0,3).join(" ");
  assert(!used.has(fingerprint),id);
  used.add(fingerprint);
  const state=d.parseSfenPosition(sfen);
  const legal=d.generateLegalMoves(state).map(d.moveToUsi).sort();
  assert(legal.includes(recommended),id+" "+recommended);
  return {id,sfen,skill,prompt,source:"内部作成の部分図",answers:[recommended],alternatives:"査読待ち",
    moves:[],legal,reason,responseNotes:"未規定・査読待ち",incorrectFeedback:"盤上の利きと設問の目標を確認",engine:"評価未使用",review:"未実施"};
}));
await mkdir(".tmp",{recursive:true});
await writeFile(".tmp/bogin-bank-audit.json",JSON.stringify(rows,null,2));
console.log("PASS provisional D/E positions:",rows.length);
