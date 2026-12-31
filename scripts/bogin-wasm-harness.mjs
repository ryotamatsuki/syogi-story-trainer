// Bundle exactly the checked-out TS for one run. A page reload must not
// import code that has changed while paired games are in flight.
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import { preview } from "vite";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, cpSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import os from "node:os";
import assert from "node:assert/strict";

const base = "/syogi-story-trainer/";
export const evidence = "docs/bogin/evidence/rc2";
export function frozen(name) {
  return JSON.parse(readFileSync(evidence+"/"+name+"-fixed.json","utf8"));
}
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
export async function startHarness(name,{profiles=false}={}) {
  const out = process.env.BOGIN_EVIDENCE_DIR || "reports/rc2-engine";
  mkdirSync(out,{recursive:true});
  const wasm = hash(readFileSync("dist/yaneuraou/yaneuraou.mini.wasm"));
  cpSync("dist/yaneuraou",".tmp/rc2-wasm-dist/yaneuraou",{recursive:true});
  assert.equal(wasm,"cf2c20ccda83b8488d11d6322472b1da3d07b0a13517483e6a7cb24627a46e45");
  const {outputFiles} = await build({
    stdin:{contents:[
      'export * from "./src/domain/shogi"',
      'export * from "./src/engine/engineClient"',
      'export * from "./src/engine/browserEngine"',
      'export * from "./src/engine/boginDifficulty"',
      ...(profiles?['export * from "./src/engine/boginOpponent"']:[])
    ].join("\n"),resolveDir:process.cwd()},
    bundle:true,write:false,platform:"browser",format:"iife",globalName:"dojo",
    define:{"import.meta.env.BASE_URL":JSON.stringify(base),"import.meta.env.MODE":'"pages"'}
  });
  const source = outputFiles[0].text;
  const browser = await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,args:["--no-proxy-server","--disable-background-timer-throttling","--disable-renderer-backgrounding"]});
  const server = await preview({base,build:{outDir:".tmp/rc2-wasm-dist"},preview:{host:"127.0.0.1",port:0},logLevel:"error"});
  const url = "http://127.0.0.1:"+server.httpServer.address().port+base+"validation.html";
  const meta = {sha:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
    startedAt:new Date().toISOString(),browser:browser.version(),platform:os.type()+" "+os.release(),
    cpu:os.cpus()[0].model,node:process.version,wasm,bundle:hash(source),name,
    worker:hash(readFileSync("dist/yaneuraou/engine-worker.js")),
    weights:["nn","progress"].map(key=>hash(readFileSync("dist/yaneuraou/"+key+".data")))};
  await writeFile(out+"/"+name+"-env.json",JSON.stringify(meta,null,2)+"\n");
  return { out, meta,
    open:async()=>{
      const page=await browser.newPage();
      page.on("pageerror",err=>console.error(err));
      await page.route(url,route=>route.fulfill({body:"<!doctype html><title>Dojo QA</title>",contentType:"text/html"}));
      await page.goto(url);
      await page.addScriptTag({content:source});
      await page.evaluate(async()=>{await dojo.startBrowserEngine();});
      return page;
    },
    close:async()=>{
      await browser.close();
      server.httpServer.close();
    }
  };
}
