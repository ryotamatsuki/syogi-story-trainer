// Immutable inventory of the actual web payload. Do not include local
// directories, instructor-only answer keys, source maps or personal paths.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync,readdirSync,writeFileSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import path from "node:path";
const build="dist/";
const out=process.env.BOGIN_EVIDENCE_DIR||"reports/rc2-build";
const read=file=>readFileSync(file,"utf8");
const sha256=data=>createHash("sha256").update(data).digest("hex");
const candidate=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const upstream="ed791a9af1c7402703e6a8090326b09ec5dacedc";
const blobs={"yaneuraou.mini.js":"6bd98541b47fbcd7384e2818e72ce333a1d6f968","yaneuraou.mini.wasm":"b5263516caf7095226f899a22186d40e40186ccc"};
for(const [name,expected] of Object.entries(blobs)){
  const bytes=readFileSync(build+"yaneuraou/"+name);
  const blob=createHash("sha1").update("blob "+bytes.byteLength+"\0").update(bytes).digest("hex");
  assert.equal(blob,expected);
}
assert(read(build+"yaneuraou/SOURCE.md").includes(upstream));
assert(read(build+"yaneuraou/COPYING").includes("GNU GENERAL PUBLIC LICENSE"));
assert(read(build+"yaneuraou/EVAL-LICENSE.txt").includes("Permission is hereby granted"));
const notices=read(build+"THIRD_PARTY_NOTICES.txt");
const packages=Object.entries(JSON.parse(read("package-lock.json")).packages)
  .filter(([k,p])=>k&&!p.dev&&!p.optional&&!p.devOptional).map(([k,p])=>k.replace(/^node_modules\//,"")+" "+p.version);
for(const key of packages)assert(notices.includes(key+" (MIT)"),key);
const names=readdirSync(build,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>
  path.relative(build,path.join(f.parentPath,f.name)).replaceAll("\\","/")).sort();
const files={};
for(const file of names) {
  assert(/^(index\.html|THIRD_PARTY_NOTICES\.txt|assets\/[-\w]+\.(js|css|webp)|yaneuraou\/(COPYING|EVAL-LICENSE\.txt|SOURCE\.md|engine-worker\.js|yaneuraou\.mini\.(js|wasm)|(nn|progress)\.data(\.packed)?))$/.test(file),file);
  const bytes=readFileSync(build+file);
  if(/\.(js|html|css|md|txt)$/.test(file)){
    const text=bytes.toString("utf8");
    assert(!/([A-Z]:[\\/]+Users[\\/]|\/home\/(runner|user)\/|form-design\.psv|answer-key\.json|RESPONSES\.csv|FORM_LOCK\.json)/i.test(text),file);
  }
  files[file]={bytes:bytes.length,sha256:sha256(bytes)};
}
for(const key of ["nn","progress"])assert(files["yaneuraou/"+key+".data.packed"]);
assert(files["index.html"]);
const aliases=JSON.parse(read("src/data/asset-library.json"));
const mapping={};
for(const [,alias,relative] of read("src/data/assets.ts").matchAll(/import (\w+) from "\.\.\/(assets\/[^"]+)"/g)){
  const file="src/"+relative;
  const data=readFileSync(file);
  const item=mapping[file]??={sha256:sha256(data),aliases:[],records:[]};
  item.aliases.push(alias);
  for(const a of aliases.filter(a=>a.svg===alias))item.records.push({id:a.id,origin:a.license});
  if(file.endsWith(".webp"))assert(Object.values(files).some(o=>o.sha256===item.sha256),file);
  if(file.endsWith(".svg"))assert(!/<script|(?:href|src)=["']https?:/i.test(data.toString("utf8")),file);
}
assert.equal(Object.keys(mapping).length,10);
assert.equal(Object.values(mapping).flatMap(m=>m.records).length,aliases.length);
const manifest={candidate,created:new Date().toISOString(),node:process.version,platform:process.platform,
  fileCount:names.length,bytes:Object.values(files).reduce((n,f)=>n+f.bytes,0),files,
  upstream,blobs,packages,mapping,ownerReview:"pending"};
mkdirSync(out,{recursive:true});
writeFileSync(out+"/build-manifest.json",JSON.stringify(manifest,null,2)+"\n");
console.log("PASS browser inventory",candidate,names.length,"files",manifest.bytes,"bytes",packages.length,"packages,",Object.keys(mapping).length,"images. Rights review pending.");
