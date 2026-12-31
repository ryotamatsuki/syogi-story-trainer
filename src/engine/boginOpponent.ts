import { GameState, Move, generateLegalMoves, getPiece, isInCheck, previewMove } from "../domain/shogi";
import { EngineMoveResult, engineLinesToCandidates } from "./engineClient";

export const boginProfiles = {
  attack: "攻めを好む",
  defense: "玉の周りを固める",
  balanced: "総合"
} as const;
export type BoginProfile = keyof typeof boginProfiles;

export function boginStylePreference(state: GameState, move: Move, profile: BoginProfile): number {
  if (profile==="balanced") return 0;
  const piece=move.from && getPiece(state.board,move.from);
  if (profile === "attack") {
    const advances=move.from && (state.turn==="white"?move.to.y>move.from.y:move.to.y<move.from.y);
    const reachesFront=state.turn==="white"?move.to.y>=4:move.to.y<=4;
    const joinsAttack=advances&&reachesFront&&piece?.kind==="S"&&
      generateLegalMoves(previewMove(state,move,state.turn),state.turn).some(next=>
        next.from?.x===move.to.x&&next.from.y===move.to.y&&Boolean(getPiece(state.board,next.to)));
    return Number(Boolean(joinsAttack))*3+
      Number(Boolean(getPiece(state.board,move.to)))*2+Number(Boolean(move.promote));
  }
  const protector=["G","S"].includes(piece?.kind??move.drop??"");
  const kingRank=state.board.findIndex(row=>row.some(p=>p?.kind==="K"&&p.color===state.turn));
  const kingFile=state.board[kingRank]?.findIndex(p=>p?.kind==="K"&&p.color===state.turn)??-1;
  if (!protector || kingFile<0) return 0;
  const distance=Math.max(Math.abs(move.to.x-kingFile),Math.abs(move.to.y-kingRank));
  const oldDistance=move.from?Math.max(Math.abs(move.from.x-kingFile),Math.abs(move.from.y-kingRank)):3;
  return distance<oldDistance?Math.max(0,3-distance):0;
}

export function assessBoginReply(state: GameState, result: EngineMoveResult, profile: BoginProfile) {
  const excluded={depth:0,bound:0,score:0,window:0,safety:0};
  const outcome=(reason:string,eligible=0,move?:Move,scoreGap?:number)=>({reason,eligible,excluded,move,scoreGap});
  if (profile==="balanced") return outcome("standard");
  if (result.source!=="usi") return outcome("engine-unavailable");
  if (isInCheck(state,state.turn)) return outcome("in-check");
  const finalLines=[...(result.info??[])].reverse();
  const latest=engineLinesToCandidates(state,result);
  const leader=latest[0];
  const lastLeader=finalLines.find(line=>(line.multipv??1)===1&&line.pv?.length);
  // Time-limited USI can finish on a bound at the next iteration. Use a
  // completed nearby iteration only if it agrees with the final best move.
  const exactDepth=finalLines.find(line=>(line.multipv??1)===1&&line.pv?.[0]===result.bestmove&&
    !line.bound&&line.scoreCp!==undefined&&line.depth!==undefined&&lastLeader?.depth!==undefined&&
    line.depth>=lastLeader.depth-1)?.depth;
  const candidates=exactDepth!==undefined&&lastLeader?.bound
    ? engineLinesToCandidates(state,{...result,info:result.info?.filter(line=>line.depth===exactDepth)})
    : latest;
  const best=candidates[0];
  const bounded=(multipv:number)=>finalLines.find(line=>(line.multipv??1)===multipv&&line.pv?.length&&
    (!lastLeader?.bound||exactDepth===undefined||line.depth===exactDepth))?.bound===true;
  if (!best || best.usi!==result.bestmove) return outcome("no-best-line");
  if (leader?.mate!==undefined||latest.some(candidate=>candidate.mate!==undefined)||candidates.some(candidate=>candidate.mate!==undefined)) return outcome("mate");
  if (bounded(best.multipv)) return outcome("best-bound");
  if (best.depth===undefined || best.scoreForMover===undefined) return outcome("no-best-score");
  const bestScore=best.scoreForMover;
  let choice=best;
  let preference=boginStylePreference(state,best.move,profile);
  let eligible=0;
  for (const candidate of candidates.slice(1)) {
    if (candidate.depth!==best.depth) {excluded.depth++;continue;}
    if (bounded(candidate.multipv)) {excluded.bound++;continue;}
    if (candidate.scoreForMover===undefined) {excluded.score++;continue;}
    if (Math.abs(bestScore-candidate.scoreForMover)>100) {excluded.window++;continue;}
    const moved=candidate.move.from&&getPiece(state.board,candidate.move.from);
    if (["R","B","G","S"].includes(moved?.kind??candidate.move.drop??"") && !getPiece(state.board,candidate.move.to)) {
      const after=previewMove(state,candidate.move,state.turn);
      if (generateLegalMoves(after,after.turn).some(reply=>{
        if(reply.to.x!==candidate.move.to.x||reply.to.y!==candidate.move.to.y)return false;
        const taken=previewMove(after,reply,after.turn);
        return !generateLegalMoves(taken,taken.turn).some(recapture=>recapture.to.x===reply.to.x&&recapture.to.y===reply.to.y);
      })) {
        excluded.safety++;continue;
      }
    }
    eligible++;
    const score=boginStylePreference(state,candidate.move,profile);
    if (score>preference) {choice=candidate;preference=score;}
  }
  if(choice===best)return outcome(eligible?"no-preference-gain":"no-comparable-alternative",eligible);
  return outcome("changed",eligible,choice.move,bestScore-choice.scoreForMover!);
}

export function chooseBoginReply(state: GameState, result: EngineMoveResult, profile: BoginProfile): Move | undefined {
  return assessBoginReply(state,result,profile).move;
}
