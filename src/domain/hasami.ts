// Standard: Japan Shogi Association https://www.shogi.or.jp/knowledge/hasami_shogi/
// Also allow a continuous row of opponents between two friendly pieces.
// Mini is an explicitly separate two-capture children's variant.
export type Side=1|2;
export type Cell=0|Side;
export type Variant="standard"|"mini";
export type HasamiMove={from:number;to:number};
export type HasamiState={size:number;target:number;lead:number;board:Cell[];turn:Side;captured:[number,number];winner:Side|0;reason:""|"target"|"lead"|"blocked"|"draw";last?:HasamiMove;removed:number[];positions:string[];quiet:number};
export const other=(s:Side):Side=>s===1?2:1;
const directions=[[0,1],[0,-1],[1,0],[-1,0]] as const;
const positionKey=(b:Cell[],s:Side)=>b.join("")+":"+s;
const neighbor=(n:number,at:number,dx:number,dy:number)=>{
 const x=at%n+dx,y=Math.floor(at/n)+dy;
 return x>=0&&x<n&&y>=0&&y<n?y*n+x:-1;
};
export function initialHasami(variant:Variant):HasamiState{
 const size=variant==="mini"?5:9,board:Cell[]=Array(size*size).fill(0);
 for(let x=0;x<size;x++){board[x]=2;board[(size-1)*size+x]=1;}
 return {size,target:variant==="mini"?2:5,lead:variant==="mini"?0:3,board,turn:1,captured:[0,0],winner:0,reason:"",removed:[],positions:[positionKey(board,1)],quiet:0};
}
export function targets(s:HasamiState,from:number):number[]{
 if(s.reason||!Number.isInteger(from)||s.board[from]!==s.turn)return [];
 const out:number[]=[];
 for(const [dx,dy] of directions){
  for(let to=neighbor(s.size,from,dx,dy);to>=0&&s.board[to]===0;to=neighbor(s.size,to,dx,dy))out.push(to);
 }
 return out;
}
export function hasamiMoves(s:HasamiState):HasamiMove[]{
 return s.board.flatMap((_,from)=>targets(s,from).map(to=>({from,to})));
}
function captures(board:Cell[],n:number,to:number,side:Side):number[]{
 const enemy=other(side),taken=new Set<number>();
 for(const [dx,dy] of directions){
  const row:number[]=[];let p=neighbor(n,to,dx,dy);
  for(;p>=0&&board[p]===enemy;p=neighbor(n,p,dx,dy))row.push(p);
  if(p>=0&&board[p]===side)row.forEach(x=>taken.add(x));
 }
 // A group touching the boundary is captured when the new move closes its
 // last escape square. Evaluate all directions on the same pre-capture board.
 const examined=new Set<number>();
 for(const [dx,dy] of directions){
  const start=neighbor(n,to,dx,dy);
  if(start<0||board[start]!==enemy||examined.has(start))continue;
  const group=[start];examined.add(start);let edge=false,escape=false;
  for(let i=0;i<group.length;i++){
   for(const [gx,gy] of directions){
    const p=neighbor(n,group[i],gx,gy);
    if(p<0)edge=true;
    else if(board[p]===0)escape=true;
    else if(board[p]===enemy&&!examined.has(p)){examined.add(p);group.push(p);}
   }
  }
  if(edge&&!escape)group.forEach(p=>taken.add(p));
 }
 return [...taken].sort((a,b)=>a-b);
}
export function playHasami(s:HasamiState,m:HasamiMove):HasamiState|null{
 if(!targets(s,m.from).includes(m.to))return null;
 const board=[...s.board];board[m.from]=0;board[m.to]=s.turn;
 const removed=captures(board,s.size,m.to,s.turn);removed.forEach(p=>board[p]=0);
 const captured:[number,number]=[...s.captured];captured[s.turn-1]+=removed.length;
 const turn=other(s.turn),key=positionKey(board,turn),positions=[...s.positions,key],quiet=removed.length?0:s.quiet+1;
 const next:HasamiState={...s,board,captured,turn,last:m,removed,positions,quiet,winner:0,reason:""};
 if(captured[s.turn-1]>=s.target){next.winner=s.turn;next.reason="target";}
 // A three-piece lead only wins when the leading player's turn returns.
 else if(s.lead&&captured[turn-1]-captured[s.turn-1]>=s.lead){next.winner=turn;next.reason="lead";}
 else if(!hasamiMoves(next).length){next.winner=s.turn;next.reason="blocked";}
 // Digital anti-stalemate rule, explicitly separate from the association rules.
 else if(positions.filter(p=>p===key).length>=4||quiet>=120){next.reason="draw";}
 return next;
}
export type HasamiSettings={variant:Variant;opponent:"cpu"|"human";difficulty:"gentle"|"normal"};
export type HasamiSave=HasamiSettings&{moves:HasamiMove[]};
export const hasamiKey="syogi-story-trainer.hasami-v1";
export const defaultHasami:HasamiSave={variant:"mini",opponent:"cpu",difficulty:"gentle",moves:[]};
export function replayHasami(save:HasamiSave):HasamiState|null{
 let s=initialHasami(save.variant);
 for(const m of save.moves){const next=playHasami(s,m);if(!next)return null;s=next;}
 return s;
}
export function restoreHasami(value:unknown):HasamiSave{
 if(!value||typeof value!=="object")return defaultHasami;
 const s=value as HasamiSave;
 if(!["standard","mini"].includes(s.variant)||!["cpu","human"].includes(s.opponent)||!["gentle","normal"].includes(s.difficulty)||!Array.isArray(s.moves)||s.moves.length>2000||s.moves.some(m=>!m||!Number.isInteger(m.from)||!Number.isInteger(m.to)))return defaultHasami;
 return replayHasami(s)?s:defaultHasami;
}
function evaluate(s:HasamiState,side:Side):number{
 if(s.reason)return s.winner===side?10000:s.winner===other(side)?-10000:0;
 return (s.captured[side-1]-s.captured[other(side)-1])*100+(s.turn===side?hasamiMoves(s).length*.08:0);
}
export function chooseHasamiMove(s:HasamiState,difficulty:HasamiSettings["difficulty"],random:()=>number=Math.random):HasamiMove|undefined{
 const side=s.turn,moves=hasamiMoves(s);
 const ranked=moves.map(m=>{
  const n=playHasami(s,m)!;
  let score=evaluate(n,side);
  if(!n.reason&&difficulty==="normal"){
   const replies=hasamiMoves(n);
   score=Math.min(...replies.map(r=>evaluate(playHasami(n,r)!,side)));
  }
  // Gentle CPU sometimes chooses a less tactical move, but always a legal one.
  return {m,score:score+(difficulty==="gentle"?random()*65:random()*.01)};
 }).sort((a,b)=>b.score-a.score);
 return ranked[0]?.m;
}
export function practiceHasami():HasamiState{
 const s=initialHasami("mini"),board:Cell[]=Array(25).fill(0);
 board[11]=1;board[12]=2;board[18]=1;
 return {...s,board,target:1,positions:[positionKey(board,1)]};
}
