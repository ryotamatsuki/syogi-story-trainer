import { chromium } from "@playwright/test";

const base=process.env.APP_URL??"http://127.0.0.1:4173/syogi-story-trainer/";
const baseline=process.env.BOGIN_BASELINE==="1";
const url=base+"?mode=learn&course=bogin";
const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server"]});
const rows=[];

async function measure(page,temperature) {
  const pageStart=performance.now();
  await page.goto(base,{waitUntil:"domcontentloaded"});
  await page.locator(".boardGrid .square").last().waitFor();
  const bootMs=performance.now()-pageStart;
  if (baseline) await page.evaluate(()=>localStorage.removeItem("syogi-story-trainer.bogin-study-v1"));
  const chapterStart=performance.now();
  await page.goto(url,{waitUntil:"domcontentloaded"});
  await page.getByRole("button",{name:baseline?/^棒銀を組む/:"対局経験あり"}).click();
  const square=page.locator(".trainingBoard .square:not([aria-disabled=true])").last();
  await square.waitFor();
  const firstDrillMs=performance.now()-chapterStart;
  const resources=await page.evaluate(()=>{
    const entries=performance.getEntriesByType("resource");
    return {
      imageBytes:entries.filter(entry=>/\.(webp|svg|png)(\?|$)/.test(entry.name)).reduce((total,entry)=>total+entry.transferSize,0),
      audioBytes:entries.filter(entry=>/\.(wav|ogg|mp3)(\?|$)/.test(entry.name)).reduce((total,entry)=>total+entry.transferSize,0),
      heapMiB:performance.memory?.usedJSHeapSize/1048576||null
    };
  });
  rows.push({temperature,bootMs,firstDrillMs,...resources});
}

function percentile(data,p) {
  const sorted=[...data].sort((a,b)=>a-b);
  return Math.round(sorted[Math.ceil(sorted.length*p)-1]);
}

try {
  for(let run=0;run<10;run++){
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    try {
      const page=await context.newPage();
      await measure(page,"cold");
      await measure(page,"warm");
    } finally {
      await context.close();
    }
  }
  for(const temperature of ["cold","warm"]){
    const data=rows.filter(row=>row.temperature===temperature);
    const fields=["bootMs","firstDrillMs","imageBytes","audioBytes","heapMiB"];
    const summary=Object.fromEntries(fields.map(field=>[field,[percentile(data.map(row=>row[field]),.5),percentile(data.map(row=>row[field]),.9)]]));
    console.log(JSON.stringify({baseline,viewport:390,temperature,runs:data.length,summary}));
  }
} finally {
  await browser.close();
}
