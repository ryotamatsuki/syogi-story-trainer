// Serve exactly the Pages artifact for every test. Produces one log per
// suite, continues after a failure, and fails the whole run if any failed.
import {preview} from "vite";
import {spawn} from "node:child_process";
import {mkdir,writeFile} from "node:fs/promises";
import {execFileSync} from "node:child_process";

const all=["bogin-chapter","bogin","dojo","move-effects","browser-engine","coach-review","test","story-tsume","bogin-journey","bogin-levels","bogin-pc","bogin-availability","bogin-replay"];
const base="/syogi-story-trainer/";
const output=process.env.BOGIN_EVIDENCE_DIR??"reports/rc2-browser";
await mkdir(output,{recursive:true});
const suites=process.argv.length>2?process.argv.slice(2):all;
if(!suites.every(s=>all.includes(s)))throw Error("unknown suite");
const server=await preview({base,preview:{host:"127.0.0.1",port:0},logLevel:"error"});
const APP_URL="http://127.0.0.1:"+server.httpServer.address().port+base;
const run={sha:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),started:new Date().toISOString(),results:[]};
try {
  for(const suite of suites){
    const script="scripts/smoke-"+suite+".mjs";
    const started=performance.now();
    const child=spawn(process.execPath,[script],{env:{...process.env,APP_URL,BOGIN_EVIDENCE_DIR:output},windowsHide:true});
    let log="";
    child.stdout.on("data",chunk=>{log+=chunk;});
    child.stderr.on("data",chunk=>{log+=chunk;});
    const status=await new Promise(resolve=>child.on("close",resolve));
    const ms=Math.round(performance.now()-started);
    const clean=log.replaceAll(process.cwd(),"<workspace>").replaceAll(process.cwd().replaceAll("\\","/"),"<workspace>");
    await writeFile(output+"/"+suite+".log",clean);
    run.results.push({script,status,ms});
    console.log(status===0?"PASS":"FAIL",suite,ms+"ms",status===0?"":clean.slice(-1000));
    await writeFile(output+"/smokes.json",JSON.stringify(run,null,2)+"\n");
    if(status!==0)process.exitCode=1;
  }
}finally{server.httpServer.close();}
