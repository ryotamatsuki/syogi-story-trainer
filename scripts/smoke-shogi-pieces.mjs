import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
import {mkdir} from "node:fs/promises";
const base=process.env.APP_URL??"http://127.0.0.1:4173/syogi-story-trainer/",out=process.env.BOGIN_EVIDENCE_DIR??"reports/shogi-pieces";
await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
await context.tracing.start({screenshots:true,snapshots:true,sources:true});
const p=await context.newPage(),errors=[];
p.on("pageerror",e=>errors.push(e.message));
p.on("response",r=>{if(r.status()>=400)errors.push(r.url()+":"+r.status());});
p.on("requestfailed",r=>{if(r.failure()?.errorText!=="net::ERR_ABORTED")errors.push(r.url()+":"+r.failure()?.errorText);});
const sfen="lnsgkgsnl/9/p1pp3pp/5+Pp2/9/P3+r4/6PPP/4R4/L2GKGSNL w B3Pbsn4p 1";
const cell=(name)=>p.locator(".boardGrid").getByRole("button",{name,exact:true});
const targets=()=>p.locator(".square.target").evaluateAll(nodes=>nodes.map(n=>n.getAttribute("aria-label").split(" ")[0]).sort());
const load=async(s)=>{await p.getByLabel("SFEN局面開始").fill(s);await p.getByRole("button",{name:"SFEN開始",exact:true}).click();await p.locator(".gameConditions").filter({hasText:"人対人"}).waitFor();};
try{
 await p.goto(base);
 await load(sfen);
 await cell("5六 後手 龍").click();
 assert.deepEqual(await targets(),["5七","5二","5五","5八","5四","5三"].sort());
 const notice=p.locator(".kingSafetyNotice");
 assert.match(await notice.innerText(),/5八の飛車から5一の玉/);
 assert.equal(await p.locator(".kingSafetyFocus").count(),2);
 await cell("4六 空き").click();assert.equal(await cell("5六 後手 龍").count(),1);assert(await notice.isVisible());
 for(const width of [360,390,768,1024,1440]){
  await p.setViewportSize({width,height:900});
  const layout=await p.evaluate(()=>{const b=document.querySelector(".boardGrid").getBoundingClientRect(),n=document.querySelector(".kingSafetyNotice").getBoundingClientRect();return {w:innerWidth,scroll:document.documentElement.scrollWidth,overlap:n.bottom>b.top,width:b.width};});
  assert(layout.scroll<=layout.w+1&&!layout.overlap&&layout.width>0,JSON.stringify(layout));
  await p.locator(".boardColumn").screenshot({path:out+"/king-safety-"+width+".png"});
 }
 await cell("5八 先手 飛").click();
 assert.equal(await cell("5八 後手 龍").count(),1);
 assert.equal(await notice.count(),0);
 await load(sfen.replace("4R4","5R3").replace("L2GKGSNL","L2KGGSNL"));
 await cell("5六 後手 龍").click();
 assert((await targets()).includes("4六"));assert((await targets()).includes("6五"));assert.equal(await notice.count(),0);
 await cell("4六 空き").click();assert.equal(await cell("4六 後手 龍").count(),1);
 await load(sfen.replace("+r","+b"));
 // Imported position has both kings and an isolated vertical pin on the horse.
 await cell("5六 後手 馬").click();
 assert.deepEqual(await targets(),["5七","5五"].sort());assert.match(await notice.innerText(),/馬は/);
 assert.deepEqual(errors,[]);
 console.log("PASS screenshot position, legal targets, invalid tap, capture, unpin, horse, 5 viewport widths, no page errors");
}finally{await context.tracing.stop({path:out+"/king-safety-trace.zip"});await browser.close();}
