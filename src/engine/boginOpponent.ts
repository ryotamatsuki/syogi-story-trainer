import { GameState, Move, getPiece, isInCheck, moveToUsi } from "../domain/shogi";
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
    return Number(Boolean(advances && piece?.kind==="S"))*3+
      Number(Boolean(getPiece(state.board,move.to)))*2+Number(Boolean(move.promote));
  }
  const protector=["G","S"].includes(piece?.kind??move.drop??"");
  const kingRank=state.board.findIndex(row=>row.some(p=>p?.kind==="K"&&p.color===state.turn));
  const kingFile=state.board[kingRank]?.findIndex(p=>p?.kind==="K"&&p.color===state.turn)??-1;
  if (!protector || kingFile<0) return 0;
  const distance=Math.max(Math.abs(move.to.x-kingFile),Math.abs(move.to.y-kingRank));
  return Math.max(0,3-distance);
}

// Apply a preference only within the same completed search depth and a fixed score window.
export function chooseBoginReply(state: GameState, result: EngineMoveResult, profile: BoginProfile): Move | undefined {
  if (profile==="balanced" || result.source!=="usi" || isInCheck(state,state.turn)) return;
  const candidates=engineLinesToCandidates(state,result);
  const best=candidates[0];
  const finalLines=[...(result.info??[])].reverse();
  const bounded=(multipv:number)=>finalLines.find(line=>(line.multipv??1)===multipv&&line.pv?.length)?.bound===true;
  if (!best || best.usi!==result.bestmove || best.depth===undefined || best.mate!==undefined ||
      best.scoreForMover===undefined || bounded(best.multipv) || candidates.some(candidate=>candidate.mate!==undefined)) return;
  const bestScore=best.scoreForMover;
  let choice=best;
  let preference=boginStylePreference(state,best.move,profile);
  for (const candidate of candidates.slice(1)) {
    if (candidate.depth!==best.depth || candidate.scoreForMover===undefined || bounded(candidate.multipv) ||
        Math.abs(bestScore-candidate.scoreForMover)>100) continue;
    const score=boginStylePreference(state,candidate.move,profile);
    if (score>preference) {choice=candidate;preference=score;}
  }
  return moveToUsi(choice.move)===result.bestmove?undefined:choice.move;
}
