// The map uses actual authored moves, not the practice-entry offset ("fork").
// These are teaching examples, not claims of forced best play.
import { boginLines, boginLine, BoginLineId } from "./bogin";
import { chapterDrills } from "./boginChapter";
export type MapPosition = {line:BoginLineId;cursor:number};
export type DrillLink = MapPosition & {id:string;exact:boolean;depth:number};
export function commonPrefix(a:readonly string[],b:readonly string[]) {
  let n=0;while(n<Math.min(a.length,b.length)&&a[n]===b[n])n++;return n;
}
type Trie = {prefix:string[];routes:BoginLineId[];ends:BoginLineId[];children:Map<string,Trie>};
export type MapNode = {
  id:string;depth:number;from:number;routes:BoginLineId[];ends:BoginLineId[];
  line:BoginLineId;prefix:string[];children:MapNode[];
};
const make=(prefix:string[]):Trie=>({prefix,routes:[],ends:[],children:new Map()});
export function buildBoginMap():MapNode {
  const root=make([]);
  for(const line of boginLines) {
    let node=root;node.routes.push(line.id);
    for(const p of line.plies) {
      if(!node.children.has(p.usi))node.children.set(p.usi,make([...node.prefix,p.usi]));
      node=node.children.get(p.usi)!;node.routes.push(line.id);
    }
    node.ends.push(line.id);
  }
  function compact(node:Trie,from:number):MapNode {
    while(node.children.size===1&&!node.ends.length)node=node.children.values().next().value!;
    return {id:node.prefix.join("/")||"root",depth:node.prefix.length,from,routes:node.routes,
      ends:node.ends,line:node.routes[0],prefix:node.prefix,children:[...node.children.values()].map(c=>compact(c,node.prefix.length))};
  }
  return compact(root,0);
}
export const boginMap=buildBoginMap();
export function flattenMap(node:MapNode=boginMap):MapNode[] {return [node,...node.children.flatMap(n=>flattenMap(n))];}
export const mapNodes=flattenMap();
export const mapForks=mapNodes.filter(n=>n.children.length>1);
export const mapDrills:DrillLink[]=chapterDrills.map(d=>{
  const matches=boginLines.map(l=>({line:l.id,cursor:commonPrefix(d.moves,l.plies.map(p=>p.usi))})).sort((a,b)=>b.cursor-a.cursor);
  const best=matches[0];
  return {id:d.id,...best,exact:best.cursor===d.moves.length,depth:d.moves.length};
});
export function drillsOnLine(id:BoginLineId) {
  const line=boginLine(id).plies.map(p=>p.usi);
  return mapDrills.filter(link=>{
    const d=chapterDrills.find(x=>x.id===link.id)!;
    return commonPrefix(d.moves,line)===d.moves.length||link.line===id;
  });
}
export function nearestFork(id:BoginLineId,cursor:number):MapNode|undefined {
  return mapForks.filter(n=>n.routes.includes(id)).sort((a,b)=>Math.abs(a.depth-cursor)-Math.abs(b.depth-cursor)||a.depth-b.depth)[0];
}
export function validMapStart(input:unknown):input is MapPosition {
  if(!input||typeof input!=="object")return false;
  const p=input as Partial<MapPosition>;
  const line=boginLines.find(l=>l.id===p.line);
  return !!line&&typeof p.cursor==="number"&&Number.isInteger(p.cursor)&&p.cursor>=0&&p.cursor<=line.plies.length&&p.cursor%2===0;
}
