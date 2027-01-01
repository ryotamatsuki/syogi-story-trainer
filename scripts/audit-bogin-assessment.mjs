// Make a reproducible, assessor-only key and an overlap report. No import
// from src/ links the A/B forms or assessor notes to the participant build.
import assert from "node:assert/strict";
import {readFileSync, writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {loadDomain} from "./test-bogin-chapter.mjs";
const d=await loadDomain();
const read=file=>readFileSync(file,"utf8").replace(/\r/g,"").trim();
const json=path=>JSON.parse(read(path));
const includeForms=process.argv.includes("--private");
const source=process.env.BOGIN_FORMS??"reports/rc2-assessor/private/form-design.psv";
const hash=value=>createHash("sha256").update(value).digest("hex");
const save=(name,data)=>writeFileSync(".tmp/"+name+".json",JSON.stringify(data,null,2)+"\n");
const exact=new Map(),withoutEdge=new Map(),intents=new Set();
const stats={enrolled:{},nonTestRepetitions:[],assessed:[],sameFirstMove:[],checkPositions:[]};
function index(map,key,id,distinct){
  const other=map.get(key);
  if(distinct)assert(!other,id+" repeats "+other);
  if(!other)map.set(key,id);
  return other;
}
function enroll(state,id,group,distinct=false){
  stats.enrolled[group]=(stats.enrolled[group]??0)+1;
  const repeated=index(exact,d.positionKey(state),id,distinct);
  const simple={...state,board:state.board.map(row=>row.map((p,x)=>
    (x===0||x===8)&&p?.kind==="P"&&!p.promoted?null:p))};
  index(withoutEdge,d.positionKey(simple),id,distinct);
  if(repeated&&group==="chapter")stats.nonTestRepetitions.push({id,previous:repeated});
  if(distinct)stats.assessed.push(id);
}
for(const task of d.tasks)if(!task.id.startsWith("bogin:chapter:"))enroll(d.replayUsi(task.prefix),task.id,"dojo");
for(const line of d.boginLines){
  let s=d.initialState();
  enroll(s,line.id+":0","model");
  for(const [i,ply] of line.plies.entries()){
    s=d.applyMove(s,d.parseUsiMove(ply.usi));
    enroll(s,line.id+":"+(i+1),"model");
  }
}
for(const item of json("src/data/lessons.json")){
  let s=d.initialState();
  for(const [i,step] of item.steps.entries()){
    enroll(s,item.id+":"+i,"legacy");
    s=d.applyMove(s,d.parseUsiMove(step.answer));
    if(step.opponent)s=d.applyMove(s,d.parseUsiMove(step.opponent));
  }
}
for(const item of json("src/data/tsume-puzzles.json")){
  let s={...d.initialState(),board:d.initialState().board.map(r=>r.map(()=>null)),
    hands:{black:{...item.hands?.black},white:{...item.hands?.white}},turn:item.turn??"black"};
  for(const p of item.pieces??[]){
    const sq=d.usiToSquare(p.square);
    s.board[sq.y][sq.x]={color:p.color,kind:p.kind,promoted:p.promoted};
  }
  if(item.historyBefore?.length)s=d.replayUsi(item.historyBefore);
  else if(item.difficulty!=="実戦復習"&&item.strictTsume!==false)s=d.completeTsumeDefenderHand(s,d.otherColor(s.turn));
  enroll(s,item.id,"tsume");
}
function boardFromPieces(placement){
  const cells=Array.from({length:9},()=>Array(9).fill(""));
  const hand=[];
  for(const token of placement.split(" ")){
    if(token.length===1){hand.push(token);continue;}
    const {x,y}=d.usiToSquare(token.slice(0,2));
    assert(!cells[y][x],token);
    cells[y][x]=token.slice(2);
  }
  const board=cells.map(row=>row.map(p=>p||"1").join("").replace(/1+/g,s=>String(s.length))).join("/");
  return d.parseSfenPosition(board+" b "+(hand.join("")||"-")+" 1");
}
function pieceSquare(state,kind){
  const y=state.board.findIndex(row=>row.some(p=>p?.kind===kind&&p.color==="black"));
  const x=state.board[y].findIndex(p=>p?.kind===kind&&p.color==="black");
  return {x,y};
}
function rubric(rule,state,legal) {
  if(!["diagonal","rank","escapeR","escapeB"].includes(rule))return rule.split(",");
  return legal.filter(usi=>{
    const move=d.parseUsiMove(usi);
    const after=d.applyMove(state,move);
    const piece=d.getPiece(state.board,move.from);
    const replies=d.generateLegalMoves(after);
    if(replies.some(r=>d.squareToUsi(r.to)===d.squareToUsi(move.to)))return false;
    if(rule.startsWith("escape"))return piece.kind===rule.at(-1);
    const major=rule==="diagonal"?"R":"B";
    if(!["K",major].includes(piece.kind))return false;
    const king=pieceSquare(after,"K"),target=pieceSquare(after,major);
    if(rule==="diagonal")return Math.abs(king.y-target.y)!==Math.abs(king.x-target.x);
    return king.y!==target.y&&king.x!==target.x;
  });
}
const rows=[];
function register(state,item,group,distinct){
  const {id,plan,intent,origin,hints,reason,trap,warning}=item;
  enroll(state,id,group,distinct);
  assert.equal(state.turn,"black");
  assert(!d.isInCheck(state,"white"),id+" has opponent in check");
  if(d.isInCheck(state,"black")){
    stats.checkPositions.push(id);
    assert.equal(plan,"受ける",id);
  }
  if(distinct){
    assert(!intents.has(intent),id);
    intents.add(intent);
  }
  const sfen=d.toSfen(state);
  const legal=d.generateLegalMoves(state).map(d.moveToUsi).sort();
  const answers=item.rule?rubric(item.rule,state,legal):item.answers;
  assert(answers.length && answers.every(a=>legal.includes(a)),id+" "+JSON.stringify(answers));
  const replyByAnswer={};
  for(const answer of answers){
    const after=d.applyMove(state,d.parseUsiMove(answer));
    const reply=d.legalAnswer(after,item.reply)?item.reply:
      (answers.length>4?d.generateLegalMoves(after).map(d.moveToUsi).sort()[0]:null);
    assert(reply,id+" "+answer+" cannot answer "+item.reply);
    replyByAnswer[answer]=reply;
    for(const row of rows)if(row.answers.includes(answer)&&row.group!==group)
      stats.sameFirstMove.push({answer,a:row.id,b:id});
  }
  let counterexample;
  if(trap){
    const [move,reply]=trap;
    assert(!answers.includes(move)&&legal.includes(move),id+" alternate "+move);
    const after=d.applyMove(state,d.parseUsiMove(move));
    assert(d.legalAnswer(after,reply),id+" "+move+" cannot reply "+reply);
    counterexample={move,reply,explanation:warning};
  }
  assert.equal(hints.length,2);
  rows.push({group,id,origin,sfen,moves:[],plan,intent,answers,replyByAnswer,
    reason,lessonByAnswer:item.lessonByAnswer,counterexample,warning,
    hints:[...hints,(plan?plan+" · ":"")+d.describeMove(state,d.parseUsiMove(answers[0]))],
    legal,review:"未実施"});
}
const origins={
  gate:"初期配置",silver:"突破例12手",push:"突破例14手",take:"突破例16手",open:"突破例18手",
  dragon:"突破例20手",bishop:"角受け例12手",counter:"反撃例14手",block:"遮断例18手",
  clear:"突破例18手を再提示。open と同じ判断で初回集計外",
  "exam-defend":"反撃例14手から6手改作","exam-attack":"遮断例18手から4手改作","exam-wait":"保留例22手から2手改作"
};
const testIntent={"exam-defend":"侵入した龍を金で捕獲","exam-attack":"成銀と飛車の両方が利く金を取る","exam-wait":"3五の被捕獲を避け玉に金を寄せる"};
const wrong={
  gate:"別の筋の歩では飛車先が開かない",silver:"銀が2四に利かない移動",push:"支えの重なる升を使わない前進",
  take:"飛車での取りは今回の銀を前に出す目的と異なる",open:"2筋に銀を残すと飛車が通らない",
  dragon:"不成も合法だが龍を作る練習には含めない",bishop:"3三角による2四の守りの見落とし",
  counter:"8筋の歩を放置して攻めを急ぐ",block:"飛車を遮る歩を放置",clear:"遮断された局面と同じ対応をする",
  "exam-defend":"侵入した龍を取り残す","exam-attack":"遠い8筋の受けを優先し金を逃す"
};
for(const t of d.chapterDrills){
  register(d.replayUsi(t.moves),{...t,origin:origins[t.id],intent:testIntent[t.id]??t.goal,
    plan:t.strategy??"",reason:t.lesson,warning:t.counterexample?.explanation??wrong[t.id],
    trap:t.counterexample?[t.counterexample.move,t.counterexample.reply]:undefined},"chapter",t.scene===5);
}
for(const t of json("src/data/bogin-challenges.json")){
  register(d.parseSfenPosition(t.sfen),{...t,origin:"本作のために構成した部分図"},t.id[0],true);
}
const old=json("docs/bogin/evidence/assessment-bank-de.json");
const design=includeForms?read(source).split("\n").slice(1):[];
for(const line of design){
  const fields=line.split("|");
  assert.equal(fields.length,12,line);
  const [id,origin,plan,pieces,rule,reply,example,intent,h1,h2,reason,warning]=fields;
  const state=boardFromPieces(pieces);
  if(origin.endsWith("原図"))assert.equal(d.toSfen(state),old.find(r=>r.id===origin.slice(0,3)).sfen,id);
  register(state,{id,origin,plan,intent,rule,reply,trap:example.split(" "),reason,hints:[h1,h2],warning},"form-"+id[0],true);
}
assert.equal(new Set(rows.map(r=>r.id)).size,includeForms?58:38);
const summary={};
for(const group of ["G","T","R",...(includeForms?["form-A","form-B"]:[])]){
  const cohort=rows.filter(r=>r.group===group);
  const mean=fn=>Number((cohort.reduce((n,r)=>n+fn(r),0)/cohort.length).toFixed(2));
  const plans=Object.fromEntries(d.strategies.map(p=>[p,cohort.filter(r=>r.plan===p).length]));
  summary[group]={n:cohort.length,plans,meanLegal:mean(r=>r.legal.length),meanKey:mean(r=>r.answers.length),
    checked:cohort.filter(r=>stats.checkPositions.includes(r.id)).length,
    withHands:cohort.filter(r=>r.sfen.split(" ")[2]!=="-").length};
}
if(includeForms){
  assert.equal(summary["form-A"].n,10);
  assert.equal(summary["form-B"].n,10);
  assert.deepEqual(summary["form-A"].plans,summary["form-B"].plans);
  const formRows=rows.filter(r=>r.group.startsWith("form-"));
  save("bogin-forms-manifest",{
    designSha256:hash(read(source)+"\n"),keySha256:hash(JSON.stringify(formRows)+"\n"),
    items:formRows.length,legalMoves:formRows.reduce((n,r)=>n+r.legal.length,0),
    acceptedMovesAndReplies:formRows.reduce((n,r)=>n+r.answers.length,0),
    sameFirstMoveAcrossSets:stats.sameFirstMove.length,
    exactOverlaps:0,overlapsIgnoringEdgePawns:0,levels:summary,
    status:"内部原案・独立査読待ち"
  });
}
save(includeForms?"bogin-assessor-ledger":"bogin-chapter-ledger",rows);
save(includeForms?"bogin-overlap":"bogin-chapter-overlap",{...stats,uniqueSFEN:exact.size,uniqueIgnoringEdgePawns:withoutEdge.size,summary});
console.log("PASS",rows.length,"ledger rows",stats.assessed.length,"distinct, including",design.length,"assessor-only items",JSON.stringify(summary));
