// Timed UI runs. Use an isolated browser profile, never a player's local data.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import os from "node:os";
import { execFileSync } from "node:child_process";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d = await loadDomain();
const output = process.env.BOGIN_EVIDENCE_DIR ?? "reports/rc2-timing";
const repeats = Number(process.env.SAMPLES ?? 20);
const candidate = execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const baseline = "27d2e852d37e946dd34ce739948cc1c09f54d5ea";
assert(Number.isInteger(repeats)&&repeats>0&&repeats%2===0);
const width = Number(process.env.WIDTH ?? 1440);
const versions = process.env.PUBLIC_BASELINE ? ["published"] : ["base", "candidate"];
const base = "/syogi-story-trainer/";
const servers = {};
await mkdir(output, {recursive:true});
const button = (page,name) => page.getByRole("button",{name,exact:true});
const click = (page,name) => button(page,name).click();
const session = "syogi-story-trainer.dojo-session-v1";
const trial = "syogi-story-trainer.bogin-chapter-trial-v1";
const timings = [];
const browser = await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH || undefined, args:["--no-proxy-server"]});
async function pageUrl(version) {
  if (version==="published") return "https://ryotamatsuki.github.io/syogi-story-trainer/" + "?mode=learn&course=bogin";
  if (!servers[version]) {
    servers[version] = await preview({base,build:{outDir:version==="base"?".tmp/rc2-base-dist":"dist"},
      preview:{host:"127.0.0.1",port:0},logLevel:"error"});
  }
  return "http://127.0.0.1:"+servers[version].httpServer.address().port+base+"?mode=learn&course=bogin";
}
const guide = {type:"guide",courseId:"bogin",kind:"basic",modelStart:"before",chapterTrial:true,profile:"balanced",
  difficulty:"normal",target:5,humanTurns:0,hintText:"",response:"",moves:d.boginStart("before"),startLength:d.boginStart("before").length};
const review = {...guide,complete:true,humanTurns:5,moves:[...d.boginMoves("breakthrough",22),"8g8f","8b8f"]};
d.replayUsi(review.moves);
const percentile = (data,p) => data.toSorted((a,b)=>a-b)[Math.ceil(data.length*p)-1];
const ms = start => Math.round(performance.now()-start);
async function run(version,round) {
  const url = await pageUrl(version);
  const route=round%2?"experienced":"first";
  const entry = version==="candidate" ? (route==="first"?"駒の動きから":"対局経験あり") : (route==="first"?"里の門へ":"会話を飛ばして盤へ");
  const result=["cold","warm"].map(temp=>({version,round,temp,route,entry,width,sha:version==="candidate"?candidate:baseline}));
  // Keep the first board, the reply and the analysis independent. A cold
  // reply must not inherit the downloads of a previous board or analysis.
  for(const scenario of ["board","reply","analysis"]) {
    const context=await browser.newContext({viewport:{width,height:width<=430?844:940},isMobile:width<=430,hasTouch:width<=430});
    const page=await context.newPage();
    page.setDefaultTimeout(25000);
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    if(scenario!=="board")await page.addInitScript(({key,record})=>{
      localStorage.setItem(key,JSON.stringify(record));
    },{key:trial,record:scenario==="reply"?guide:review});
    try {
      for (const row of result) {
        const start = performance.now();
        await page.goto(url,{waitUntil:"domcontentloaded"});
        const square=name=>page.locator(".trainingBoard").getByRole("button",{name:new RegExp("^"+name+" ")});
        const touch=async name=>width<=430?square(name).tap():square(name).click();
        if(scenario==="board"){
          await click(page,entry);
          await square("2七").waitFor();
          assert.notEqual(await square("2七").getAttribute("aria-disabled"),"true");
          row.boardMs=ms(start);
          await touch("2七");await touch("2六");
          await button(page,"次へ進む").waitFor();
          row.successMs=ms(start);
          row.js=await page.locator("script[type=module]").first().getAttribute("src");
        }else if(scenario==="reply"){
          await click(page,"前回の実戦を再開");
          await touch("9七");
          const moveStart=performance.now();
          await touch("9六");
          await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.moves?.length===16,session);
          row.replyMs=ms(moveStart);
          row.response=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).response,session);
          assert.match(row.response,/やねうら王/);
        }else{
          await click(page,"前回の実戦の感想戦");
          await button(page,"AIの候補と比較").waitFor();
          const analysisStart=performance.now();
          await click(page,"AIの候補と比較");
          await page.getByText(/やねうら王の探索候補/).first().waitFor();
          row.analysisMs=ms(analysisStart);
        }
        await page.evaluate(()=>localStorage.clear());
      }
      assert.deepEqual(errors,[]);
    }catch(error){
      console.error({version,round,scenario},(await page.locator("body").innerText()).slice(-900));
      throw error;
    }finally{await context.close();}
  }
  timings.push(...result);
  await writeFile(output+"/timing-"+width+".jsonl",timings.map(x=>JSON.stringify(x)).join("\n")+"\n");
}
try {
  const start=new Date().toISOString();
  for(let i=0;i<repeats;i++) {
    for(const version of [1,2].includes(i%4)?versions.toReversed():versions)await run(version,i);
    if((i+1)%5===0)console.log(width,"px",i+1,"of",repeats,"pairs");
  }
  const stats={start,date:new Date().toISOString(),browser:browser.version(),width,candidate,baseline,
    node:process.version,os:os.type()+" "+os.release(),cpu:os.cpus()[0].model,
    method:"nearest rank p50/p90, fresh Edge context per scenario, same context second load warm, isolated storage",groups:[]};
  for(const version of versions) for(const temp of ["cold","warm"]) for(const route of ["all","first","experienced"]) {
    const rows=timings.filter(r=>r.version===version&&r.temp===temp&&(route==="all"||r.route===route));
    const times = Object.fromEntries(["boardMs","successMs","replyMs","analysisMs"].map(k=>[k,[.5,.9].map(p=>percentile(rows.map(r=>r[k]),p))]));
    stats.groups.push({version,temp,route,n:rows.length,...times});
  }
  console.log(JSON.stringify(stats.groups.filter(g=>g.route==="all")));
  await writeFile(output+"/timing-"+width+".json",JSON.stringify(stats,null,2)+"\n");
} finally {
  await browser.close();
  for(const server of Object.values(servers)) server.httpServer.close();
}
