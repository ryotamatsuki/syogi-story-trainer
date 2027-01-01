// Open the exact CI archive via the same Python server shipped to the lab.
// No real participants or hardware-device certifications are implied.
import {spawn} from "node:child_process";
import {createHash} from "node:crypto";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium,webkit,expect} from "@playwright/test";
import {assert,click,move,title,shortGame,guideTurn,stored,branch,button,d} from "./bogin-ui-helpers.mjs";

const expected=JSON.parse(await readFile("docs/bogin/evidence/rc2/ci-artifacts.json","utf8"));
const kit=process.env.BOGIN_PLAYER_DIR;
const server=kit?join(kit,"serve.py"):"scripts/serve-bogin-rc.py";
const archive=kit?join(kit,"web.zip"):"reports/rc2a-ci/web.zip";
const out=process.env.BOGIN_EVIDENCE_DIR??"reports/rc2-distribution";
const count=Number(process.env.SAMPLES??1);
const engine=process.argv.includes("--webkit")?"webkit":"edge";
const mobile=engine==="webkit"||process.argv.includes("--mobile");
await mkdir(out,{recursive:true});
const children=[];
async function start(measure) {
  const child=spawn("python",[server,"--port","0","--archive",archive,...(measure?["--measure"]:[])],{windowsHide:true});
  children.push(child);
  return new Promise((ok,fail)=>{
    let text="";
    child.once("error",fail);
    child.stderr.on("data",s=>{text+=s;});
    child.once("exit",code=>fail(new Error(String(code)+" "+text.slice(-240))));
    child.stdout.on("data",chunk=>{
      text+=chunk;
      const url=text.match(/http:\/\/127\.0\.0\.1:\d+\/[^\r\n]+[\r\n]/)?.[0]?.trim();
      if(url)ok(url);
    });
  });
}
const launch=()=>engine==="webkit"?webkit.launch():chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
const browser=await launch();
const width=mobile?390:1440;
const options={viewport:{width,height:mobile?844:940},isMobile:mobile,hasTouch:mobile};
const result={sha:expected.candidate,artifact:expected.artifacts.web.sha256,started:new Date().toISOString(),
  engine,browser:browser.version(),width,automated:true,physicalDeviceCertification:false,measurements:[]};
const dest=join(out,"distribution-"+engine+"-"+width+".json");
const write=()=>writeFile(dest,JSON.stringify(result,null,2)+"\n");
const errors=[];
const create=async url=>{
  const page=await browser.newPage(options);
  page.on("pageerror",e=>errors.push(e.message));
  page.context().on("request",r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)errors.push("external web request");});
  page.setDefaultTimeout(20000);
  const response=await page.goto(url);
  assert.equal(await response.headerValue("x-bogin-candidate"),expected.candidate);
  return page;
};
try {
  const url=await start(false);
  const page=await create(url);
  for(const [name,file] of Object.entries(expected.files)){
    const response=await page.request.get(new URL(name,url).href);
    assert(response.ok());
    assert.equal(createHash("sha256").update(await response.body()).digest("hex"),file.ci);
  }
  result.served=Object.keys(expected.files).length;
  for(const file of ["/private/key.html","/device.html","/web.zip","/serve.py","/syogi-story-trainer/private/FORM_LOCK.json"])
    assert.equal((await page.request.get(new URL(file,url).href)).status(),404);
  await title(page,"棒銀の里");
  await click(page,"駒の動きから");
  for(const [i,drill] of d.chapterDrills.entries()){
    await title(page,drill.name);
    if(i===0)await page.screenshot({path:join(out,"entry-"+engine+"-"+width+".jpg"),type:"jpeg",quality:85,fullPage:true});
    if(drill.strategy)await click(page,drill.strategy);
    await move(page,drill.answers[0]);
    await click(page,"次へ進む");
  }
  await title(page,"道場主との一局");
  await page.getByLabel("難易度").selectOption("normal");
  await click(page,"5手の実戦稽古を始める");
  const game=await shortGame(page);
  assert.equal(game.sources.length,5);
  assert(game.sources.every(s=>s==="usi"));
  await click(page,"感想戦へ進む");
  await click(page,"AIの候補と比較");
  await page.getByText(/やねうら王の探索候補/).first().waitFor();
  const related=button(page,/^関連稽古「/);
  const name=(await related.innerText()).slice("関連稽古「".length,-1);
  const quiz=d.chapterReviewTasks.find(t=>t.title===name);
  assert(quiz);
  await related.click();
  await move(page,quiz.answers[0]);
  await click(page,"稽古を完了");await click(page,"感想戦に戻る");
  await title(page,"感想戦");
  assert.deepEqual(await stored(page),game);
  await branch(page,game);
  await click(page,"同じ局面から再挑戦");
  const retry=await guideTurn(page);
  assert(retry.retryGoal);
  assert.deepEqual(retry.moves.slice(0,game.startLength),game.moves.slice(0,game.startLength));
  assert.equal(retry.sources[0],"usi");
  result.rehearsal={drills:13,realReplies:game.sources.length,analysis:"usi",related:true,historyPreserved:true,
    branch:true,retryReply:"usi",retryGoal:retry.retryGoal};
  await page.close();
  assert.deepEqual(errors,[]);
  await write();
  console.log("PASS CI files, no access to private files, chapter, real Wasm, analysis and same-theme retry");
  const operator=await start(true);
  const blocked=await create(operator);
  await blocked.evaluate(()=>localStorage.setItem("syogi-story-trainer.prior","test"));
  await blocked.locator("#begin").click();
  await expect(blocked.locator("#result")).toHaveAttribute("data-status","error");
  assert.equal(await blocked.evaluate(()=>localStorage.getItem("syogi-story-trainer.prior")),"test");
  await blocked.close();
  for(let i=1;i<=count;i++){
    // Each task uses its own fresh browser context so its empty storage
    // and cache cannot affect later measurements.
    for(const task of ["board","reply","analysis"]){
      const device=await create(operator);
      try{
        await device.locator("#run").fill(String(i));
        await device.locator("#task").selectOption(task);
        await device.locator("#begin").click();
        const values=device.locator("#result");
        await expect(values).toHaveAttribute("data-status",/error|done/,{timeout:70000});
        const log=(await values.innerText());
        assert.equal(await values.getAttribute("data-status"),"done",log);
        const cold=Number(log.match(/cold\s+(\d+) ms/)?.[1]);
        const warm=Number(log.match(/warm\s+(\d+) ms/)?.[1]);
        assert(cold>0&&warm>0,log);
        assert.equal(await device.evaluate(()=>Object.keys(localStorage).length),0);
        assert.deepEqual(errors,[]);
        result.measurements.push({i,task,cold,warm});
        await write();
      }finally{
        await device.waitForLoadState("networkidle",{timeout:5000}).catch(()=>{});
        await device.close();
      }
    }
    console.log("PASS pair",i);
  }
  const stats={};
  for(const task of ["board","reply","analysis"]){
    stats[task]={};
    for(const temp of ["cold","warm"]){
      const list=result.measurements.filter(r=>r.task===task).map(r=>r[temp]).sort((a,b)=>a-b);
      stats[task][temp]={n:list.length,p50:list[Math.ceil(list.length*.5)-1],p90:list[Math.ceil(list.length*.9)-1]};
    }
  }
  Object.assign(result,{ended:new Date().toISOString(),stats,errors});
  await write();console.log("PASS",engine,width,JSON.stringify(stats));
}finally{
  for(const child of children)if(child.exitCode===null)child.kill();
  await browser.close();
}
