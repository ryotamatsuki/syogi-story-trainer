// Audit authored lines with the shipped engine, not a claim of optimal theory.
// Each distinct prefix gets a MultiPV search. Values are for the side to move.
import {chromium} from "@playwright/test";
import {build} from "esbuild";
import {mkdir} from "node:fs/promises";
await mkdir(".tmp",{recursive:true});
await build({stdin:{contents:'export * from "./src/domain/bogin";',resolveDir:process.cwd()},bundle:true,platform:"node",format:"esm",outfile:".tmp/bogin-audit.mjs"});
const {boginLines}=await import("../.tmp/bogin-audit.mjs");
const url=process.env.APP_URL||"http://127.0.0.1:4178/syogi-story-trainer/";
const b=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE_PATH||undefined,headless:true});
try{
 const p=await b.newPage();await p.goto(url,{waitUntil:"domcontentloaded"});
 await p.evaluate(async url=>{
   window.auditWorker=new Worker(new URL("yaneuraou/engine-worker.js?v=2&packed=0",url));
   await new Promise((resolve,reject)=>{auditWorker.onmessage=({data})=>{if(data.type==="ready")resolve();if(data.type==="error")reject(data.error)};auditWorker.onerror=reject;});
 },url);
 const prefixes=new Map();
 for(const l of boginLines)for(const [i,m] of l.plies.entries()){
   const prefix=l.plies.slice(0,i).map(p=>p.usi),key=prefix.join(" ");
   if(!prefixes.has(key))prefixes.set(key,{prefix,expected:[]});
   prefixes.get(key).expected.push({line:l.id,ply:i+1,usi:m.usi});
 }
 for(const q of prefixes.values()){
   const ms=q.expected.some(x=>x.ply>=15&&x.line==="breakthrough")?1000:500;
   const output=await p.evaluate(({prefix,ms})=>new Promise((resolve,reject)=>{
     auditWorker.onmessage=({data})=>{if(data.type==="result")resolve(data.lines);if(data.type==="error")reject(data.error)};
     auditWorker.postMessage({position:"position startpos"+(prefix.length?" moves "+prefix.join(" "):""),moveTimeMs:ms,multiPV:4});
   }),{prefix:q.prefix,ms});
   const candidates={};for(const line of output){const match=line.match(/depth (\d+).*?multipv (\d+).*?score (cp|mate) (-?\d+)(?: (upperbound|lowerbound))?.*?pv (\S+)/);if(match)candidates[match[2]]={usi:match[6],type:match[3],score:Number(match[4]),bound:match[5]||null,depth:Number(match[1])};}
   console.log(JSON.stringify({...q,ms,best:output.find(x=>x.startsWith("bestmove ")),candidates}));
 }
}finally{await b.close()}
