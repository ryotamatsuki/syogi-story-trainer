// Exercise the lab procedure through HTTP on a local non-secure origin.
// The hostname resolves to loopback *inside this isolated test browser*.
import {spawn} from "node:child_process";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {join} from "node:path";
import {chromium} from "@playwright/test";
import {assert,click,move,title,shortGame,stored,d,expect,button} from "./bogin-ui-helpers.mjs";
const expected=JSON.parse(await readFile("docs/bogin/evidence/rc2/ci-artifacts.json","utf8"));
const kit=process.env.BOGIN_PLAYER_DIR;
const control=process.env.BOGIN_CONTROL_DIR;
const out=process.env.BOGIN_EVIDENCE_DIR??"reports/rc2a-operator";
const lab="bogin-lab.test";
await mkdir(out,{recursive:true});
const children=[];
function start(probe){
  const script=probe?(kit?join(kit,"serve.py"):"scripts/serve-bogin-rc.py"):join(control,"serve-control.py");
  const args=probe?["--probe","--archive",kit?join(kit,"web.zip"):"reports/rc2a-ci/web.zip"]:[];
  const child=spawn("python",[script,"--port","0",...args],{windowsHide:true});
  children.push(child);
  return new Promise((ok,fail)=>{
    let text="";
    child.once("error",fail);
    child.stderr.on("data",s=>{text+=s;});
    child.once("exit",code=>fail(new Error(String(code)+" "+text.slice(-240))));
    child.stdout.on("data",chunk=>{
      text+=chunk;
      const url=text.match(/http:\/\/127\.0\.0\.1:\d+\/[^\r\n]+[\r\n]/)?.[0]?.trim();
      if(url)ok(url.replace("127.0.0.1",lab));
    });
  });
}
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,
  args:["--no-proxy-server","--host-resolver-rules=MAP "+lab+" 127.0.0.1"]});
const errors=[];
async function create(url,sha){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  page.on("pageerror",e=>errors.push(e.message));
  page.context().on("request",r=>{
    if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(url).origin)errors.push("unexpected origin");
  });
  const response=await page.goto(url);
  assert.equal(await response.headerValue("x-bogin-candidate"),sha);
  assert.equal(await page.evaluate(()=>window.isSecureContext),false);
  await title(page,"棒銀の里");
  return page;
}
const result={candidate:expected.candidate,archive:expected.artifacts.web.sha256,
  started:new Date().toISOString(),browser:browser.version(),width:390,secureContext:false,
  transport:"HTTP test hostname on loopback",physicalDevice:false,phases:[]};
try{
  const page=await create(await start(true),expected.candidate);
  const nav=page.locator(".mobileNav");
  const phase=state=>page.locator('[data-engine-phase="'+state+'"]').waitFor({timeout:35000});
  await click(nav,"対局");
  for(const [index,status] of ["loading","failed","retrying"].entries()){
    if(status==="retrying")await click(page,"再試行");
    const current=status==="failed"?"failed":"loading";
    await phase(current);
    await click(nav,"学習道場");
    await click(page,index?"修行の続きを指す":"駒の動きから");
    const drill=d.chapterDrills[index];
    await title(page,drill.name);
    await move(page,drill.answers[0]);
    await expect(button(page,"次へ進む")).toBeEnabled();
    assert.equal((await stored(page,d.chapterKey)).drills[drill.id].solved,drill.answers[0]);
    await click(page,"← 章の地図");
    await click(nav,"対局");
    await phase(current);
    result.phases.push({phase:status,cleared:drill.id});
  }
  await phase("ready");
  await click(nav,"学習道場");
  await click(page,"修行の続きを指す");
  for(const item of d.chapterDrills.slice(3)){
    await title(page,item.name);
    if(item.strategy)await click(page,item.strategy);
    await move(page,item.answers[0]);await click(page,"次へ進む");
  }
  await page.getByLabel("難易度").selectOption("normal");
  await click(page,"5手の実戦稽古を始める");
  const game=await shortGame(page);
  assert.deepEqual(game.sources,Array(5).fill("usi"));
  assert(game.gameId);
  await click(page,"感想戦へ進む");
  await click(page,"AIの候補と比較");
  await page.getByText(/やねうら王の探索候補/).first().waitFor();
  result.recovered={phase:"ready",realReplies:game.sources.length,analysis:"usi",sessionID:true};
  await page.close();
  if(control){
    const sha="27d2e852d37e946dd34ce739948cc1c09f54d5ea";
    const address=await start(false);
    for(const entry of ["里の門へ","会話を飛ばして盤へ"]){
      const baseline=await create(address,sha);
      await click(baseline,entry);await move(baseline,"2g2f");
      await expect(button(baseline,"次へ進む")).toBeVisible();
      await baseline.close();
    }
    result.control={sha,entries:2,firstMove:"2g2f"};
  }
  assert.deepEqual(errors,[]);
  result.ended=new Date().toISOString();
  await writeFile(join(out,"operator.json"),JSON.stringify(result,null,2)+"\n");
  console.log("PASS",JSON.stringify(result));
}finally{
  for(const child of children)if(child.exitCode===null)child.kill();
  await browser.close();
}
