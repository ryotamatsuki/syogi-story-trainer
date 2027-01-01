import {
  Color, GameState, Move, Square, generateLegalMoves, getPiece, isInCheck, moveToUsi,
  otherColor, previewMove, squareToUsi
} from "../domain/shogi";
import type { EngineLine, EngineMoveResult } from "./engineClient";

export const boginProfiles = {
  attack: "攻めを好む",
  defense: "相手の狙いを受ける",
  balanced: "総合"
} as const;
export type BoginProfile = keyof typeof boginProfiles;
const same = (a:Square,b:Square)=>a.x===b.x && a.y===b.y;
const values = {P:1,L:3,N:3,S:4,G:5,B:8,R:10,K:100};
const value = (state:GameState,square:Square) => {
  const piece = getPiece(state.board,square);
  return piece ? Math.max(values[piece.kind],piece.promoted?5:0) : 0;
};
type Feature = {kind:string; target?:string; threat?:string; reply?:string; continuation?:string};
type Threat = {attack:Move; recapture?:Move};

function captures(state:GameState,color:Color,moves=generateLegalMoves(state,color)): Threat[] {
  // Collapse promotion choices on a single attack, but keep different
  // attackers when testing whether a defender can recapture all of them.
  const unique = new Map<string,Move>();
  for(const move of moves)if(getPiece(state.board,move.to))unique.set(moveToUsi(move).slice(0,4),move);
  return Array.from(unique.values()).map(attack=>{
    const next=previewMove(state,attack,color);
    return {attack,recapture:generateLegalMoves(next).find(m=>same(m.to,attack.to))};
  });
}

function threat(attack:Move,recapture?:Move) {
  return {target:squareToUsi(attack.to),threat:moveToUsi(attack),
    continuation:recapture && moveToUsi(recapture)};
}

// Feature evidence is a concrete legal line, not a distance to the king or
// a bonus for advancing a piece. A threat is not a claim of forced gain.
export function boginFeatures(state: GameState, move: Move, profile: BoginProfile, pv:string[]=[]): Feature[] {
  if(profile==="balanced")return [];
  const us=state.turn, them=otherColor(us);
  const after=previewMove(state,move);
  const replies=generateLegalMoves(after);
  const answer=replies.find(m=>moveToUsi(m)===pv[1]) ?? replies[0];
  const reply=answer && moveToUsi(answer);
  const features:Feature[]=[];
  if(isInCheck(after,them)){
    if(profile==="attack" && answer)features.push({kind:"check",reply});
    return features;
  }
  if(profile==="defense"){
    const remaining=captures(after,them,replies);
    for(const {attack,recapture} of captures(state,them)){
      const moved=move.from && same(move.from,attack.to);
      const target=moved?move.to:attack.to;
      const attacks=remaining.filter(t=>same(t.attack.to,target));
      if(!attacks.length){
        const kind=moved?"escape":attack.from&&same(attack.from,move.to)?"remove-attacker":"interpose";
        features.push({kind,...threat(attack),reply});
      }else if(!recapture && attacks.every(t=>t.recapture && t.attack.from
          && value(after,t.attack.from)>=value(after,target))){
        features.push({kind:"cover",...threat(attacks[0].attack,attacks[0].recapture),reply:moveToUsi(attacks[0].attack)});
      }
    }
    return Array.from(new Map(features.map(f=>[f.target,f])).values());
  }
  const oldThreats=generateLegalMoves(state).filter(m=>getPiece(state.board,m.to));
  for(const {attack,recapture} of captures(after,us)){
    if(oldThreats.some(old=>same(old.to,attack.to)))continue;
    if(features.some(f=>f.target===squareToUsi(attack.to)))continue;
    // A newly attacked target must either be loose or worth at least as
    // much as the attacker in a direct exchange.
    if(recapture && attack.from && value(after,attack.from)>value(after,attack.to))continue;
    // Prefer a concrete evasion for this target over an unrelated PV move.
    // The threatened capture is a counterfactual if the defender ignores it.
    const evasion=replies.find(m=>m.from && same(m.from,attack.to))
      ?? replies.find(m=>attack.from && same(m.to,attack.from));
    features.push({kind:"new-threat",...threat(attack,recapture),reply:evasion?moveToUsi(evasion):reply});
  }
  // A supported pawn contact may be the point of a Bogin attack. Require
  // the take, a legal recapture and an attack/check/promotion after it.
  for(const take of replies.filter(m=>same(m.to,move.to))){
    const taken=previewMove(after,take);
    for(const retake of generateLegalMoves(taken).filter(m=>same(m.to,take.to))){
      const next=previewMove(taken,retake);
      const forward=us==="black"?retake.to.y<=3:retake.to.y>=5;
      if(!forward || value(after,move.to)>value(after,take.from!)+value(state,move.to)) continue;
      const follow=generateLegalMoves(next,us).find(m=>m.from && same(m.from,retake.to)
        && (getPiece(next.board,m.to)||m.promote));
      if(retake.promote||isInCheck(next,them)||follow){
        features.push({kind:"exchange-attack",target:squareToUsi(take.to),reply:moveToUsi(take),
          continuation:moveToUsi(retake),threat:follow && moveToUsi(follow)});
        return features;
      }
    }
  }
  return features;
}

export function boginStylePreference(state:GameState,move:Move,profile:BoginProfile):number {
  return boginFeatures(state,move,profile).length;
}

function unsafeAlternative(state:GameState,move:Move):boolean {
  const after=previewMove(state,move);
  const exposed=value(after,move.to)-value(state,move.to);
  for(const reply of generateLegalMoves(after)){
    const next=previewMove(after,reply);
    if(isInCheck(next,next.turn)&&!generateLegalMoves(next).length)return true;
    // Also protect pieces the candidate left behind (e.g. withdrawing
    // the sole defender of a rook). Do not trade a major for a pawn.
    const risk=same(reply.to,move.to)?exposed:value(after,reply.to);
    if(risk<3)continue;
    if(!reply.from || value(after,reply.from)+1<risk ||
      !generateLegalMoves(next).some(m=>same(m.to,reply.to)))return true;
  }
  return false;
}

type RootLine = EngineLine & {pv:string[]};
function comparableRoot(result:EngineMoveResult) {
  const lines = (result.info??[]).filter((line):line is RootLine=>!!line.pv?.length);
  const last = [...lines].reverse().find(line=>(line.multipv??1)===1);
  if(!last || last.pv[0]!==result.bestmove) return {reason:"no-best-line"};
  if(lines.some(line=>line.mate!==undefined))return {reason:"mate"};
  if(!Number.isInteger(last.depth))return {reason:"no-best-score"};
  const depth=last.depth!;
  // Use the deepest comparable iteration. A truncated iteration can have
  // only one exact score, even if PV1 itself has no bound flag.
  let single:RootLine[]|undefined;
  for(const n of [depth,depth-1]){
    const byRank=new Map<number,RootLine>();
    for(const line of lines)if(line.depth===n)byRank.set(line.multipv??1,line);
    const leader=byRank.get(1);
    if(!leader||leader.pv[0]!==result.bestmove||leader.bound||!Number.isFinite(leader.scoreCp))continue;
    const row=[leader,...Array.from(byRank.entries()).filter(([rank])=>rank>1).sort(([a],[b])=>a-b).map(([,line])=>line)];
    if(row.slice(1).some(line=>!line.bound && Number.isFinite(line.scoreCp)))return {row,depth};
    single??=row;
  }
  return single?{row:single,depth}:{reason:last.bound?"best-bound":"no-best-score"};
}

export function assessBoginReply(state:GameState,result:EngineMoveResult,profile:BoginProfile) {
  const excluded={depth:0,bound:0,score:0,window:0,safety:0,illegal:0,duplicate:0};
  const candidates:{usi:string;scoreCp:number;features:Feature[]}[]=[];
  let usedDepth:number|undefined;
  const outcome=(reason:string,move?:Move,scoreGap?:number)=>({
    reason,eligible:Math.max(0,candidates.length-1),excluded,move,scoreGap,
    depth:usedDepth,candidates
  });
  if(result.source!=="usi")return outcome("engine-unavailable");
  if(profile==="balanced")return outcome("standard");
  if(isInCheck(state,state.turn))return outcome("in-check");
  const legal=generateLegalMoves(state);
  if(legal.length<2)return outcome("forced");
  const root=comparableRoot(result);
  if(!root.row)return outcome(root.reason!);
  const [best,...others]=root.row;
  const original=legal.find(m=>moveToUsi(m)===result.bestmove);
  if(!original)return outcome("no-best-line");
  usedDepth=best.depth;
  const latest=new Map<number,EngineLine>();
  for(const line of result.info??[])if(line.pv?.length)latest.set(line.multipv??1,line);
  excluded.depth=Array.from(latest.values()).filter(line=>line.depth!==usedDepth).length;
  candidates.push({usi:result.bestmove,scoreCp:best.scoreCp!,features:boginFeatures(state,original,profile,best.pv)});
  const seen=new Set([result.bestmove]);
  let choice:Move|undefined;
  let gap=Infinity;
  let score=candidates[0].features.length;
  for(const line of others){
    const usi=line.pv[0];
    if(seen.has(usi)){excluded.duplicate++;continue;}
    seen.add(usi);
    const move=legal.find(m=>moveToUsi(m)===usi);
    if(!move){excluded.illegal++;continue;}
    if(line.bound){excluded.bound++;continue;}
    if(!Number.isFinite(line.scoreCp)){excluded.score++;continue;}
    const loss=best.scoreCp!-line.scoreCp!;
    if(loss<0 || loss>100){excluded.window++;continue;}
    // A newer exact value for the same move can veto an old comparison.
    const newer=Array.from(latest.values()).find(l=>l.depth!>usedDepth!&&l.pv?.[0]===usi);
    const top=latest.get(1);
    if(newer&&top&&top.depth===newer.depth&&!newer.bound&&!top.bound&&
        Math.abs(top.scoreCp!-newer.scoreCp!)>100){excluded.window++;continue;}
    if(unsafeAlternative(state,move)){excluded.safety++;continue;}
    const features=boginFeatures(state,move,profile,line.pv);
    candidates.push({usi,scoreCp:line.scoreCp!,features});
    if(features.length>score||(choice&&features.length===score&&loss<gap)){
      choice=move;gap=loss;score=features.length;
    }
  }
  if(choice)return outcome("changed",choice,gap);
  if(candidates.length>1)return outcome(score?"standard-already-fits":"no-feature");
  return outcome(excluded.safety?"unsafe":excluded.window?"outside-window":excluded.bound?"candidate-bound":"no-comparable-alternative");
}

export function chooseBoginReply(state:GameState,result:EngineMoveResult,profile:BoginProfile):Move|undefined {
  return assessBoginReply(state,result,profile).move;
}
