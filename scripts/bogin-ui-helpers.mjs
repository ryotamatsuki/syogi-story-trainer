// Test only a new, isolated browser context. Never open a player's profile.
import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { loadDomain } from "./test-bogin-chapter.mjs";

export { assert, expect };
export const d=await loadDomain();
export const base=process.env.APP_URL ?? "http://127.0.0.1:4173/syogi-story-trainer/";
export const url=base+"?mode=learn&course=bogin";
export const dir=process.env.BOGIN_EVIDENCE_DIR??"reports/rc2-browser";
await mkdir(dir,{recursive:true});
export const prefix="syogi-story-trainer.";
export const sessionKey=prefix+"dojo-session-v1", trialKey=prefix+"bogin-chapter-trial-v1";
export const stored=(page,key=sessionKey)=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
export const seed=async(page,records)=>{
  // Seeds are applied once, not again on page reload.
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.evaluate(values=>{
    for(const [k,v] of Object.entries(values))localStorage.setItem(k,JSON.stringify(v));
  },records);
};
export const button=(root,name)=>root.getByRole("button",{name,exact:typeof name==="string"});
export const click=(root,name)=>button(root,name).click();
export const title=(root,name)=>root.getByRole("heading",{name,exact:typeof name==="string"}).waitFor();
export const cell=(board,square)=>button(board,new RegExp("^"+d.squareLabel(square)+" "));
export async function move(page,usi,board=page.locator(".trainingBoard")){
  const m=d.parseUsiMove(usi);
  const act=target=>page.viewportSize().width<=430?target.tap():target.click();
  if(m.drop)await act(button(board.locator(".stand").last(),new RegExp("^"+d.pieceLabels[m.drop]+" ")));
  else await act(cell(board,m.from));
  await act(cell(board,m.to));
  const dialog=page.getByRole("dialog");
  if(await dialog.isVisible())await click(dialog,m.promote?"成る":"成らない");
}
export const snapshot=async(page,name)=>page.screenshot({path:dir+"/"+name+".jpg",type:"jpeg",quality:82,fullPage:true,animations:"disabled"});
export const write=async(name,data)=>writeFile(dir+"/"+name+".json",JSON.stringify(data,null,2)+"\n");
export function completedChapter({legacy=false,complete=true,missed=[]}={}) {
  const drills={};
  for(const item of d.chapterDrills){
    if(legacy&&item.id==="exam-wait")continue;
    const hint=missed.includes(item.id)?1:0;
    drills[item.id]=d.answerDrill(item,{hint,maxHint:hint,mistakes:0,attempted:false,strategy:item.strategy},d.parseUsiMove(item.answers[0]),Date.now()-2*86400000);
  }
  return JSON.parse(JSON.stringify({...d.emptyChapter,drills,practice:complete,review:complete,cursor:Object.keys(drills).length,...(legacy?{}:{version:2})}));
}
export async function run(scenarios) {
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
  console.log("Browser",browser.version(),"automatic");
  try {
    for(const [name,fn,width=390] of scenarios) {
      const context=await browser.newContext({viewport:{width,height:width<=430?844:940},isMobile:width<=430,hasTouch:width<=430});
      const page=await context.newPage();
      const errors=[],external=new Set();
      context.on("request",r=>{
        const u=new URL(r.url());
        if(/^https?:$/.test(u.protocol)&&u.origin!==new URL(base).origin)external.add(u.origin);
      });
      page.on("pageerror",e=>errors.push(e.message));
      page.setDefaultTimeout(15000);
      try{
        await fn(page,context);
        assert.deepEqual(errors,[]);
        assert.deepEqual([...external],[],"Unexpected external web requests");
        console.log("PASS",name,"no JS exceptions or cross-origin requests");
      }catch(error){
        console.error("FAIL",name,errors,(await page.locator("body").innerText().catch(()=>"")).slice(-1100));
        await snapshot(page,"failed-"+name).catch(()=>{});
        throw error;
      }finally{await context.close();}
    }
  }finally{await browser.close();}
}
export async function guideTurn(page,chosen) {
  const game=await stored(page);
  assert.equal(game.type,"guide");
  const state=d.replayUsi(game.moves);
  assert.equal(state.turn,"black");
  const legal=d.generateLegalMoves(state);
  const safe=legal.find(m=>{
    const after=d.applyMove(state,m);
    return !d.generateLegalMoves(after).some(r=>r.to.x===m.to.x&&r.to.y===m.to.y);
  });
  await move(page,chosen??d.moveToUsi(safe??legal[0]));
  if(await button(page,"この手を指す").isVisible())await click(page,"この手を指す");
  await page.waitForFunction(({key,n})=>{
    const s=JSON.parse(localStorage.getItem(key));
    return s?.humanTurns===n&&(s.complete||s.moves.length===s.startLength+2*n);
  },{key:sessionKey,n:game.humanTurns+1},{timeout:30000});
  return stored(page);
}
export async function shortGame(page,first){
  let game;
  for(let i=0;i<5;i++){
    game=await guideTurn(page,i===0?first:undefined);
    if(game.complete)break;
  }
  await title(page,"実戦稽古、達成！");
  return game;
}
export async function branch(page,game,index=0){
  const cursor=game.startLength+2*index;
  const start=d.replayUsi(game.moves.slice(0,cursor));
  const option=d.generateLegalMoves(start).find(m=>d.moveToUsi(m)!==game.moves[cursor]);
  assert(option);
  await click(page,"この局面から指し直す");
  await move(page,d.moveToUsi(option));
  await page.getByText(/指し直しを確認しました/).waitFor();
  assert.deepEqual(await stored(page),game);
}
