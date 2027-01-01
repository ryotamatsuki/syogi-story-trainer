// Keep a *real* Wasm download pending across the switch from play to
// learning. This exercises the ordinary retry control and chapter together.
import {run,d,url,button,click,title,move,assert,stored,expect} from "./bogin-ui-helpers.mjs";
const weights="**/yaneuraou/*.data.packed";
function check(phase){
  return async (page,context)=>{
    let release,downloaded=0;
    const untilRelease=new Promise(ok=>{release=ok;});
    let defer=phase==="loading";
    await context.route(weights,async route=>{
      if(!defer){await route.abort();return;}
      downloaded++;
      await untilRelease;
      await route.continue();
    });
    const tabs=page.locator(".desktopTabs");
    const status=state=>page.locator('[data-engine-phase="'+state+'"]').waitFor({timeout:30000});
    try{
      await page.goto(url);
      await title(page,"棒銀の里");
      await click(tabs,"対局");
      if(!defer)await status("failed");
      if(phase==="retrying"){
        defer=true;
        await click(page,"再試行");
      }
      if(defer){
        await status("loading");
        await expect.poll(()=>downloaded).toBeGreaterThan(0);
      }
      await click(tabs,"学習道場");
      await click(page,phase==="loading"?"駒の動きから":"対局経験あり");
      await move(page,"2g2f");
      await click(page,"次へ進む");
      await title(page,d.chapterDrills[1].name);
      assert((await stored(page,d.chapterKey)).drills.gate.firstIndependent);
      await click(tabs,"対局");
      await status(defer?"loading":"failed");
      if(!defer){
        defer=true;
        await click(page,"再試行");
      }
      release();
      await status("ready");
      await click(tabs,"学習道場");
      await click(page,"修行の続きを指す");
      await title(page,d.chapterDrills[1].name);
      await move(page,"2f1e");
      await expect(button(page,"次へ進む")).toBeEnabled();
    }finally{release();}
  };
}
await run(["loading","failed","retrying"].map(phase=>["chapter-during-"+phase,check(phase),1440]));
