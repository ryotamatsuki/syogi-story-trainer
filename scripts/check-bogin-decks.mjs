// Validate offline pages using the local key. Never write private diagrams
// or their individual answers into the public summary.
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {readFile,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {loadDomain} from "./test-bogin-chapter.mjs";
const d=await loadDomain();
const dir=(process.env.BOGIN_REVIEW_DIR??"reports/rc2-assessor")+"/";
const json=async file=>JSON.parse(await readFile(dir+"private/"+file+".json","utf8"));
const assignment=await json("assignment");
const originals=await json("bogin-bank-audit");
const data=await json("bogin-assessor-ledger");
const order=await json("blind-map");
const coaches=JSON.parse(await readFile("docs/bogin/evidence/rc2/coach-fixed.json","utf8"));
function blindRows(prefix,source){
  const ids=Object.entries(order).filter(([key])=>key.startsWith(prefix)).map(([,id])=>id);
  assert.deepEqual([...ids].sort(),source.map(r=>r.id).sort());
  return ids.map(id=>source.find(r=>r.id===id));
}
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined});
const result={candidate:assignment.candidate,testedAt:new Date().toISOString(),browser:browser.version(),decks:[]};
function expected(row) {
  const s=d.parseSfenPosition(row.sfen);
  const hands=["white","black"].map(c=>(c==="white"?"後手":"先手")+"の持ち駒　"+
    (Object.entries(s.hands[c]).filter(([,count])=>count>0).map(([kind,count])=>d.pieceLabels[kind]+(count>1?"×"+count:"")).join("　")||"なし"));
  const squares=s.board.flatMap((r,y)=>r.map((piece,x)=>d.squareLabel({x,y})+" "+(piece?
    (piece.color==="white"?"後手":"先手")+d.pieceText(piece):"空き")));
  return {hands,squares};
}
try {
  for(const deck of ["present/A","present/B","private/key","private/original","private/coach","private/unaided","private/coach-blind"]){
    const form=deck.startsWith("present/");
    const rows=form?assignment.order[deck.at(-1)].map(id=>data.find(r=>r.id===id)):
      deck.endsWith("/coach-blind")?blindRows("C",coaches):deck.endsWith("/unaided")?blindRows("Q",data):
      deck.endsWith("/coach")?coaches:deck.endsWith("/original")?originals:data;
    const page=await browser.newPage();
    const errors=[],requests=[];
    page.on("request",r=>{if(!r.url().startsWith("file:"))requests.push(r.url());});
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(pathToFileURL(dir+deck+".html").href);
    const actual=await page.evaluate(()=>Array.from(document.querySelectorAll("article"),row=>({
      hands:Array.from(row.querySelectorAll(".hand"),c=>c.textContent),
      squares:Array.from(row.querySelectorAll(".cell"),c=>c.getAttribute("aria-label"))
    })));
    assert.deepEqual(actual,rows.map(expected));
    assert.equal(await page.locator("article:visible").count(),1);
    assert(await page.locator("#prev").isDisabled());
    if(deck.endsWith("/coach-blind")){
      const contents=await page.content();
      for(const row of rows)assert(!contents.includes(row.id)&&!contents.includes(row.sfen));
      assert(!/内部ラベル|次の課題|犠牲の成否/.test(contents));
    }
    if(form||deck.endsWith("/unaided")){
      const text=await page.content();
      assert(!/正答|採点|見送る理由|回答例|再評価|査読|攻め筋|方針は/.test(text));
      for(const row of rows)assert(!text.includes(row.sfen)&&!text.includes(row.reason)&&!text.includes(row.intent));
    }
    for(const [w,h] of [[375,812],[390,844],[844,390],[1440,940]]){
      await page.setViewportSize({width:w,height:h});
      for(const index of [0,rows.length-1]){
        await page.locator("#select").selectOption(String(index));
        const display=await page.evaluate(()=>{
          const visible=document.querySelector("article:not([hidden])");
          const board=visible.querySelector(".grid").getBoundingClientRect();
          return {scroll:document.documentElement.scrollWidth,board:board.width,rows:board.height};
        });
        assert(display.scroll<=w+1,JSON.stringify({deck,w,display}));
        assert(Math.abs(display.board-display.rows)<1);
      }
    }
    assert(await page.locator("#next").isDisabled());
    await page.locator("#prev").click();
    assert.equal(await page.locator("#select").inputValue(),String(rows.length-2));
    await page.locator("#next").click();
    assert.equal(await page.locator("#select").inputValue(),String(rows.length-1));
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
    result.decks.push({deck,cards:rows.length,squares:81*rows.length,hands:2*rows.length,network:0,widths:[375,390,844,1440]});
    await page.close();
  }
  console.log("PASS",JSON.stringify(result));
  await writeFile(dir+"diagram-check.json",JSON.stringify(result,null,2)+"\n");
}finally{await browser.close();}
