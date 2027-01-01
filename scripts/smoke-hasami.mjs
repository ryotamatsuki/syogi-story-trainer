import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {build} from "esbuild";
import {mkdir} from "node:fs/promises";
await mkdir(".tmp",{recursive:true});
await build({entryPoints:["src/domain/hasami.ts"],bundle:true,platform:"node",format:"esm",outfile:".tmp/hasami-smoke-domain.mjs"});
const d=await import("../.tmp/hasami-smoke-domain.mjs");
const base=process.env.APP_URL??"http://127.0.0.1:4173/syogi-story-trainer/",out=process.env.BOGIN_EVIDENCE_DIR??"reports/hasami";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await context.tracing.start({screenshots:true,snapshots:true,sources:true});
const p=await context.newPage(),errors=[],requests=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("requestfailed",r=>{if(r.failure()?.errorText!=="net::ERR_ABORTED")errors.push(r.url()+":"+r.failure()?.errorText);});
p.on("response",r=>{if(r.status()>=400)errors.push(r.url()+":"+r.status());});
p.on("request",r=>requests.push(r.url()));
const click=name=>p.getByRole("button",{name,exact:true}).click();
const cell=i=>p.locator('[data-cell="'+i+'"]');
const stored=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)),d.hasamiKey);
const waitMoves=n=>p.waitForFunction(({k,n})=>JSON.parse(localStorage.getItem(k))?.moves.length===n,{k:d.hasamiKey,n});
try{
 await p.goto(base+"?mode=hasami");
 await p.getByRole("heading",{name:"はさみしょうぎ"}).waitFor();
 assert.equal(await p.locator(".hasamiSquare").count(),25);
 assert.equal(await p.locator(".hasamiStatus").innerText(),"歩（ふ）の ばん！");
 await p.screenshot({path:out+"/hasami-mini-390.png"});
 assert(!requests.some(u=>u.includes("/yaneuraou/")), "hasami must not load shogi engine");
 const old={"syogi-story-trainer.bogin-chapter-v1":"{\"test\":1}","syogi-story-trainer.bogin-study-v1":"{\"test\":2}","syogi-story-trainer.bogin-last-game-v1":"{\"test\":3}"};
 await p.evaluate(data=>{for(const [k,v] of Object.entries(data))localStorage.setItem(k,v);},old);
 await click("まず れんしゅう");await cell(18).click();assert.equal(await cell(13).getAttribute("class").then(s=>s.includes("target")),true);await cell(13).click();
 await p.getByText("歩（ふ）の かち！",{exact:true}).waitFor();
 assert.equal(await stored(),null);
 await click("たいきょくで あそぶ");
 await cell(20).click();assert(await cell(15).getAttribute("class").then(s=>s.includes("target")));await cell(15).click();
 await waitMoves(2);const saved=await stored();assert.equal(d.replayHasami(saved).turn,1);
 await p.reload();await p.getByRole("heading",{name:"はさみしょうぎ"}).waitFor();
 assert.deepEqual(await stored(),saved);
 await click("↶ まった");await waitMoves(0);
 await click("あいて・ルール");await p.getByRole("button",{name:/ふつう 9×9/}).click();await click("ふたりで");await click("はじめる！");
 assert.equal(await p.locator(".hasamiSquare").count(),81);
 await cell(72).click();await cell(64).click();assert.equal((await stored()).moves.length,0);await cell(63).click();await waitMoves(1);
 await cell(0).click();await cell(9).click();await waitMoves(2);
 await click("↶ まった");await waitMoves(1);
 for(const width of [360,390,768,1024,1440]){
  await p.setViewportSize({width,height:900});
  const layout=await p.evaluate(()=>{const b=document.querySelector(".hasamiBoard").getBoundingClientRect(),a=document.querySelector(".hasamiActions").getBoundingClientRect();return {w:innerWidth,scroll:document.documentElement.scrollWidth,board:b.width,overlap:b.bottom>a.top};});
  assert(layout.scroll<=layout.w+1&&!layout.overlap&&layout.board>=Math.min(width*.80,400),JSON.stringify(layout));
  await p.screenshot({path:out+"/hasami-"+width+".png",fullPage:true});
 }
 await p.setViewportSize({width:390,height:844});
 // A full legal game ending in a win is generated from the real initial board.
 let g=d.initialHasami("mini"),moves=[];
 for(let i=0;i<300&&!g.reason;i++){const m=d.chooseHasamiMove(g,"normal",()=>.12);assert(m);moves.push(m);g=d.playHasami(g,m);}
 assert(g.reason,"generated game terminates");
 const before={variant:"mini",opponent:"human",difficulty:"normal",moves:moves.slice(0,-1)};
 await p.evaluate(({k,v})=>localStorage.setItem(k,JSON.stringify(v)),{k:d.hasamiKey,v:before});
 await p.reload();await p.getByRole("heading",{name:"はさみしょうぎ"}).waitFor();
 await cell(moves.at(-1).from).click();await cell(moves.at(-1).to).click();await waitMoves(moves.length);
 assert.equal(d.replayHasami(await stored()).reason,g.reason);await click("もういちど！");await waitMoves(0);
 for(const [k,v] of Object.entries(old))assert.equal(await p.evaluate(k=>localStorage.getItem(k),k),v);
 // Entry from the existing mobile navigation, with saved game preserved.
 await click("← もどる");await p.getByRole("heading",{name:"通常対局"}).waitFor();
 await click("その他");await p.getByRole("group",{name:"その他の機能"}).getByRole("button",{name:"はさみ将棋",exact:true}).click();
 await p.getByRole("heading",{name:"はさみしょうぎ"}).waitFor();
 await click("学習道場");await p.getByRole("button",{name:"こども向け・はさみ将棋で遊ぶ",exact:true}).click();
 await click("← もどる");await p.getByRole("heading",{name:"学習道場",exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 console.log("PASS tutorial, mini CPU, save/reload, undo, standard local multiplayer, five widths, complete game, restart, old record integrity, entry");
}finally{await context.tracing.stop({path:out+"/hasami-trace.zip"});await browser.close();}
