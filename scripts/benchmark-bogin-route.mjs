// Timed UI runs. Use an isolated browser profile, never a player's local data.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import { loadDomain } from "./test-bogin-chapter.mjs";

const d = await loadDomain();
const output = process.env.BOGIN_EVIDENCE_DIR ?? "reports/rc2-timing";
const repeats = Number(process.env.SAMPLES ?? 10);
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
  const context = await browser.newContext({viewport:{width,height:width<=430?844:940},isMobile:width<=430,hasTouch:width<=430});
  const page=await context.newPage();
  page.setDefaultTimeout(20000);
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  try {
    for(const temp of ["cold","warm"]) {
      const route=round%2?"experienced":"first";
      const entry = version==="candidate" ? (route==="first"?"駒の動きから":"対局経験あり") : (route==="first"?"里の門へ":"会話を飛ばして盤へ");
      const start = performance.now();
      await page.goto(url,{waitUntil:"domcontentloaded"});
      await click(page,entry);
      const square = name=>page.locator(".trainingBoard").getByRole("button",{name:new RegExp("^"+name+" ")});
      const touch = async name=>width<=430?square(name).tap():square(name).click();
      await square("2七").waitFor();
      assert.notEqual(await square("2七").getAttribute("aria-disabled"),"true");
      const boardMs=ms(start);
      await touch("2七"); await touch("2六");
      await button(page,"次へ進む").waitFor();
      const successMs=ms(start);
      const js=await page.locator("script[type=module]").first().getAttribute("src");
      // Use identical start position and completed main line for each test.
      // Storage fixtures are inserted only after the unseeded first move.
      async function resume(data,name) {
        await page.evaluate(({key,entry})=>localStorage.setItem(key,JSON.stringify(entry)),{key:trial,entry:data});
        await page.reload({waitUntil:"domcontentloaded"});
        await click(page,name);
      }
      await resume(guide,"前回の実戦を再開");
      await touch("9七");
      const moveStart=performance.now();
      await touch("9六");
      await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))?.moves?.length===16,session);
      const replyMs=ms(moveStart);
      const response=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).response,session);
      assert.match(response,/やねうら王/);
      await resume(review,"前回の実戦の感想戦");
      await button(page,"AIの候補と比較").waitFor();
      const analysisStart=performance.now();
      await click(page,"AIの候補と比較");
      await page.getByText(/やねうら王の探索候補/).first().waitFor();
      const analysisMs=ms(analysisStart);
      const row={version,round,temp,entry,width,js,boardMs,successMs,replyMs,analysisMs,response};
      timings.push(row);
      await writeFile(output+"/timing-"+width+".jsonl",timings.map(x=>JSON.stringify(x)).join("\n")+"\n");
      await page.evaluate(()=>localStorage.clear());
    }
    assert.deepEqual(errors,[]);
  } catch(error) {
    console.error((await page.locator("body").innerText()).slice(-900));
    throw error;
  } finally { await context.close(); }
}
try {
  for(let i=0;i<repeats;i++) for(const version of i%2?versions.toReversed():versions) await run(version,i);
  const stats = {date:new Date().toISOString(),browser:browser.version(),width,groups:[]};
  for(const version of versions) for(const temp of ["cold","warm"]) {
    const rows=timings.filter(r=>r.version===version&&r.temp===temp);
    const times = Object.fromEntries(["boardMs","successMs","replyMs","analysisMs"].map(k=>[k,[.5,.9].map(p=>percentile(rows.map(r=>r[k]),p))]));
    stats.groups.push({version,temp,n:rows.length,...times});
  }
  console.log(JSON.stringify(stats));
  await writeFile(output+"/timing-"+width+".json",JSON.stringify(stats,null,2)+"\n");
} finally {
  await browser.close();
  for(const server of Object.values(servers)) server.httpServer.close();
}
