// Build the reviewer's local kit only after both legality checks have passed.
// The private template and answer key are deliberately excluded from dist/.
import assert from "node:assert/strict";
import {existsSync,mkdirSync,readFileSync,writeFileSync,copyFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {loadDomain} from "./test-bogin-chapter.mjs";
const d=await loadDomain();
const dir=(process.env.BOGIN_REVIEW_DIR??"reports/rc2-assessor")+"/";
const sha=process.env.BOGIN_RC_SHA??"4c13cab13c135de84974e9147a49b948fafa4eaf";
assert(/^[0-9a-f]{40}$/.test(sha));
execFileSync("git",["diff","--exit-code",sha,"--","src","public","package.json","package-lock.json"]);
for(const filename of ["REVIEW.csv","RESPONSES.csv","BLIND.csv"]){
  const file=dir+"private/"+filename;
  if(!existsSync(file))continue;
  const rows=readFileSync(file,"utf8").trim().split(/\r?\n/).slice(1);
  assert(!rows.some(line=>filename==="RESPONSES.csv"?line.trim():line.split(",").slice(2).some(Boolean)),
    "Preserve existing observations. Choose a new BOGIN_REVIEW_DIR.");
}
const json=file=>JSON.parse(readFileSync(file,"utf8"));
const ledger=json(".tmp/bogin-assessor-ledger.json");
const forms=json(".tmp/bogin-forms-manifest.json");
const old=json(".tmp/bogin-bank-audit.json");
const coaches=json("docs/bogin/evidence/rc2/coach-fixed.json");
const feedback=json(".tmp/coach-results.json").rows;
assert.equal(ledger.length,58);
assert.equal(old.length,20);
assert.equal(coaches.length,36);
const order={A:[4,7,3,5,9,6,8,2,1,10],B:[8,9,10,4,1,7,3,2,6,5]};
for(const key of ["private","present"])mkdirSync(dir+key,{recursive:true});
const write=(name,content)=>writeFileSync(dir+name,content.replace(/\r/g,"").trimEnd()+"\n");
const escape=s=>String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const digest=s=>createHash("sha256").update(s).digest("hex");
const styles=[
  "*{box-sizing:border-box}body{margin:0;color:#173c32;background:#f2f2e9;font-family:system-ui,'Yu Gothic UI',sans-serif;line-height:1.6}",
  "header,nav{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin:auto;max-width:1060px;padding:12px 20px}",
  "header{background:#174738;color:#f9faf2;max-width:none;justify-content:center}header small{opacity:.8}nav{position:sticky;top:0;background:#f2f2e9;z-index:3;max-width:780px}",
  "button,select{font:inherit;border:1px solid #367463;padding:8px 16px;border-radius:8px;color:#15392f;background:#fff;min-height:44px;cursor:pointer}button:disabled{opacity:.4}",
  "article{max-width:1040px;padding:12px 18px 24px;margin:auto;text-align:center}h1,h2,p{margin:.4em 0}h1{font-size:1.25rem}h2{font-size:1.06rem;color:#245947}",
  ".position{margin:auto;width:min(100%,490px,64vh)}.grid{width:100%;aspect-ratio:1;display:grid;grid-template-columns:repeat(9,1fr);grid-template-rows:repeat(9,1fr);border:2px solid #604018;background:#f6cc88;container-type:inline-size}",
  ".cell{display:grid;place-items:center;border-right:1px solid #977041;border-bottom:1px solid #977041;position:relative}.cell small{position:absolute;top:0;left:1px;font:2.25cqi/1.2 sans-serif;color:#62451f}",
  ".piece{display:grid;place-items:center;background:#ffedc0;clip-path:polygon(50% 0,94% 20%,100% 100%,0 100%,6% 20%);height:80%;width:70%;font:bold 5.1cqi/1 serif;padding-top:8%}",
  ".white{transform:rotate(180deg);background:#f3f3ea}.promoted{color:#9e3414}.hand{font-size:.96rem;text-align:left;padding:6px 0}",
  ".note{background:white;border:1px solid #abbcaf;border-radius:10px;font-size:1rem;text-align:left;padding:16px;overflow-wrap:anywhere}",
  ".note code{font-size:.92rem}article.key{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:20px;align-items:center}article[hidden]{display:none!important}",
  "@media(max-width:690px){article.key{display:block}.position{width:min(100%,52vh)}header{font-size:.87rem;padding:8px}nav{gap:4px;padding:8px}button,select{padding:6px 8px}}",
  "@media print{nav,header{display:none}article[hidden]{display:block!important}article{break-after:page}article.key{display:block}.position{width:85mm}.grid,.piece{print-color-adjust:exact}.note{font-size:10pt}body{background:white}}"
].join("\n");
function diagram(sfen) {
  const s=d.parseSfenPosition(sfen);
  const hand=color=>'<div class="hand">'+(color==="white"?"後手":"先手")+"の持ち駒　"+
    (Object.entries(s.hands[color]).filter(([,n])=>n>0).map(([kind,n])=>d.pieceLabels[kind]+(n>1?"×"+n:"")).join("　")||"なし")+"</div>";
  const cells=s.board.flatMap((row,y)=>row.map((p,x)=>{
    const piece=p?'<span class="piece '+p.color+(p.promoted?" promoted":"")+'">'+d.pieceText(p)+'</span>':"";
    const label=d.squareLabel({x,y});
    return '<div class="cell" aria-label="'+label+" "+(p?(p.color==="white"?"後手":"先手")+d.pieceText(p):"空き")+'"><small>'+label+"</small>"+piece+"</div>";
  })).join("");
  return '<section class="position">'+hand("white")+'<div class="grid">'+cells+"</div>"+hand("black")+"</section>";
}
const instructions="先手です。今の方針（攻める・受ける・待つ）と、最初の一手を選んでください。";
function entry(row,number,key){
  const keyText=key?'<section class="note"><h1>'+escape(row.id)+"　"+escape(row.plan)+"</h1><p>"+escape(row.origin)+"</p>"+
    "<h2>"+escape(row.intent)+'</h2><code>'+escape(row.sfen)+"</code><p>正答・別解 → 相手の一例</p><p>"+
    row.answers.map(a=>escape(a)+" → "+escape(row.replyByAnswer[a])).join("　／　")+"</p><p>"+escape(row.reason)+"</p>"+
    Object.entries(row.lessonByAnswer??{}).map(([k,v])=>"<p>"+escape(k)+"　"+escape(v)+"</p>").join("")+
    "<h2>別の判断・要確認</h2><p>"+(row.counterexample?escape(row.counterexample.move)+" → "+escape(row.counterexample.reply)+"　":"")+escape(row.warning)+
    "</p><h2>ヒント（試験中には提示しない）</h2><ol>"+row.hints.map(s=>"<li>"+escape(s)+"</li>").join("")+
    "</ol><p>先手番　合法手"+row.legal.length+"　独立査読待ち</p></section>":"";
  return '<article class="'+(key?"key":"question")+'">'+(key?"":"<h1>第"+number+"問</h1><p>"+instructions+"</p>")+diagram(row.sfen)+keyText+"</article>";
}
function deck(filename,heading,articles,labels) {
  const source='<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+
    heading+'</title><style>'+styles+'</style><header><strong>'+heading+'</strong>　<small>棒銀の里　'+sha.slice(0,10)+'</small></header>'+
    '<nav><button id="prev">前へ</button><select id="select" aria-label="問題番号">'+
    articles.map((_,i)=>'<option value="'+i+'">'+escape(labels?.[i]??"第"+(i+1)+"問")+' / '+articles.length+'</option>').join("")+
    '</select><button id="next">次へ</button></nav><main>'+articles.join("\n")+'</main>'+
    '<script>const pages=Array.from(document.querySelectorAll("article")),select=document.querySelector("#select"),prev=document.querySelector("#prev"),next=document.querySelector("#next");'+
    'let current=0; function show(n){current=Math.max(0,Math.min(pages.length-1,n));pages.forEach((p,i)=>p.hidden=i!==current);select.value=current;prev.disabled=current===0;next.disabled=current===pages.length-1;window.scrollTo(0,0)}'+
    'prev.onclick=()=>show(current-1);next.onclick=()=>show(current+1);select.onchange=()=>show(Number(select.value));window.addEventListener("keydown",e=>{if(e.target===select)return;if(e.key==="ArrowRight")show(current+1);if(e.key==="ArrowLeft")show(current-1)});show(0)</script></html>';
  write(filename,source);
}
const mapped={};
for(const [version,indices] of Object.entries(order)){
  const items=indices.map(n=>ledger.find(r=>r.id===version+String(n).padStart(2,"0")));
  assert.equal(new Set(items.map(r=>r.id)).size,10);
  mapped[version]=items.map(r=>r.id);
  deck("present/"+version+".html","盤面を見て考えよう",items.map((row,i)=>entry(row,i+1,false)));
  const contents=readFileSync(dir+"present/"+version+".html","utf8");
  for(const r of items)assert(!contents.includes(r.reason)&&!contents.includes(r.intent));
  assert(!contents.includes("正答")&&!contents.includes("採点"));
}
const key=ledger.map((r,i)=>entry(r,i+1,true));
deck("private/key.html","教材・評価問題の照合台帳",key,ledger.map(r=>r.id));
// Deterministic, unlabeled order for first-pass review. Keep the mapping
// out of each HTML document, including ids such as "loss-1".
const scramble=list=>[...list].sort((a,b)=>digest(a.id)<digest(b.id)?-1:1);
const blind={Q:scramble(ledger),C:scramble(coaches)};
const map=Object.fromEntries(Object.entries(blind).flatMap(([prefix,list])=>
  list.map((r,i)=>[prefix+String(i+1).padStart(2,"0"),r.id])));
write("private/blind-map.json",JSON.stringify(map,null,2));
write("private/BLIND.csv","\uFEFFcandidate_sha,card,reviewer_id,plan_or_class,usi,alternatives,confidence,difficulty,reason\n"+
  Object.keys(map).map(card=>[sha,card,...Array(7).fill("")].join(",")).join("\n"));
deck("private/unaided.html","先行判定 Q",blind.Q.map((r,i)=>entry(r," Q"+String(i+1).padStart(2,"0"),false)));
deck("private/coach-blind.html","先行判定 C",blind.C.map((c,i)=>{
  const position=d.parseSfenPosition(c.sfen),first=d.parseUsiMove(c.move);
  const after=d.applyMove(position,first);
  const second=c.reply?d.parseUsiMove(c.reply):null;
  return '<article><h1>C'+String(i+1).padStart(2,"0")+'</h1><p>先手　'+escape(d.describeMove(position,first))+
    '（'+escape(c.move)+'）'+(second?' → 後手　'+escape(d.describeMove(after,second))+'（'+escape(c.reply)+'）':'')+
    '</p><p>この手順から確認できる事実と、保留すべき点を記録してください。</p>'+diagram(c.sfen)+'</article>';
}));
deck("private/original.html","D・E原図の先行査読",old.map((r,i)=>'<article><h1>第'+(i+1)+'問</h1><p>先手の方針と着手を、盤面だけで考えてください。</p>'+diagram(r.sfen)+'</article>'),old.map(r=>r.id));
deck("private/coach.html","感想戦の分類・説明点検",coaches.map(c=>{
  const f=feedback.find(r=>r.id===c.id);
  assert(f);
  return '<article class="key">'+diagram(c.sfen)+'<section class="note"><h1>'+c.id+'</h1><p>先手　'+escape(c.move)+(c.reply?" → "+escape(c.reply):"")+
    '</p><code>'+escape(c.sfen)+'</code><h2>盤上の事実と問い</h2><p>'+escape(f.fact)+'</p><p>'+escape(f.question)+'</p><p>次の課題　'+escape(f.drill)+
    '</p><details><summary>内部ラベルと分類</summary><p>'+escape(c.expected)+" → "+escape(f.kind)+'</p></details></section></article>';
}),coaches.map(r=>r.id));
const indexes=[...old,...ledger,...coaches];
const header="candidate_sha,item_id,reviewer_id,review_date,qualification,legality,goal_and_plan,allowed_alternatives,reply_and_reason,hint_leak,overlap,difficulty_pair,assertion_accuracy,decision,severity,finding_code,fix_sha,recheck_date,recheck_result";
write("private/REVIEW.csv","\uFEFF"+header+"\n"+indexes.map(r=>[sha,r.id,...Array(header.split(",").length-2).fill("")].join(",")).join("\n"));
const formsKey=ledger.filter(r=>r.group.startsWith("form-"));
assert.equal(digest(JSON.stringify(formsKey)+"\n"),forms.keySha256);
write("private/assignment.json",JSON.stringify({candidate:sha,order:mapped,manifest:forms},null,2));
write("private/answer-key.json",JSON.stringify(formsKey,null,2));
write("private/key.csv","\uFEFFset,number,id,plan,accepted_usi,reason_probe\n"+Object.entries(mapped).flatMap(([set,ids])=>ids.map((id,i)=>{
  const item=formsKey.find(r=>r.id===id);
  return [set,i+1,id,item.plan,item.answers.join(" "),id.endsWith("01")?"attack":id.endsWith("03")?"wait":""].join(",");
})).join("\n"));
write("private/RESPONSES.csv","\uFEFFanonymous_id,candidate_sha,stage,form,number,plan,usi,missing_reason,disputed\n");
for(const file of ["bogin-assessor-ledger","bogin-overlap","bogin-bank-audit","coach-results"])
  copyFileSync(".tmp/"+file+".json",dir+"private/"+file+".json");
for(const file of ["ORIGINAL_REVIEW.md","INDEPENDENT_REVIEW_CHECKLIST.md","ASSESSMENT_BANK.md","EXAM_REVIEW.md"])
  copyFileSync("docs/bogin/"+file,dir+"private/"+file);
write("private/FORM_LOCK.json",JSON.stringify({candidate:sha,forms,files:Object.fromEntries(
  ["private/form-design.psv","private/assignment.json","private/answer-key.json","private/key.csv","present/A.html","present/B.html"].map(file=>[file,digest(readFileSync(dir+file))])
)},null,2));
console.log("PASS offline diagrams:",indexes.length,"review entries,",forms.items,"blind prompts,",sha);
