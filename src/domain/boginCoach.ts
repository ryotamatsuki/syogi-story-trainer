import {
  applyMove, describeMove, GameState, generateLegalMoves, getPiece, isInCheck, Move,
  moveToUsi, otherColor, pieceText, squareLabel, Square, usiToSquare
} from "./shogi";
import type { EngineMoveResult } from "../engine/engineClient";

export type CoachKind = "check" | "mate" | "defense" | "loss" | "exchange" | "defer";
export type CoachObservation = {
  kind: CoachKind;
  fact: string;
  question: string;
  drill: "push" | "take" | "open" | "counter" | "block" | "bishop" | "dragon";
};
const same = (a: Square, b: Square) => a.x === b.x && a.y === b.y;

// Only the recorded moves and legal replies are evidence here. A capture
// alone cannot tell us whether the player intended a sacrifice.
export function observeDecision(before: GameState, move: Move, reply?: Move): CoachObservation {
  const after = applyMove(before, move);
  const answered = reply && !after.result ? applyMove(after, reply) : undefined;
  const own = describeMove(before, move);
  const counter = reply ? describeMove(after, reply) : "";
  const enemy = otherColor(before.turn);
  const onEighth = move.to.x === 1 || reply?.to.x === 1;
  if (after.result && !generateLegalMoves(after).length && isInCheck(after, enemy))
    return {kind:"mate", fact:`${own}で詰み。王手を解く合法手がありません。`,
      question:"相手の玉が逃げられないのは、どの駒の利きかな？",drill:"dragon"};
  if (answered?.result && !generateLegalMoves(answered).length && isInCheck(answered, before.turn))
    return {kind:"mate", fact:`相手の${counter}で詰み。王手を解く合法手がありません。`,
      question:"一手前に戻り、相手の利きが届く場所を確かめよう。",drill:"counter"};
  if (isInCheck(after, enemy))
    return {kind:"check",fact:`${own}は王手。${reply ? "相手は"+counter+"で受けました。" : "詰みではありません。"}`,
      question:"王手のあと、攻めに加われる駒はあるかな？",drill:"dragon"};
  if (answered && isInCheck(answered, before.turn))
    return {kind:"check",fact:`相手の${counter}が王手。`,
      question:"次は指す前に、自分の玉に届く相手の利きを探そう。",drill:"counter"};
  const inCheck = isInCheck(before, before.turn);
  const escaped = move.from && generateLegalMoves(before,enemy).some(m=>same(m.to,move.from!))
    && !generateLegalMoves(after).some(m=>same(m.to,move.to));
  if (inCheck || escaped)
    return {kind:"defense",fact:inCheck ? `${own}で王手を解きました。`
      : `${squareLabel(move.from!)}で取られそうだった駒は、${own}の直後には取られません。`,
      question:"相手の次の狙いはどこかな？ 受けたあと、もう一度攻める場所を探そう。",drill:"counter"};

  const taken = reply && getPiece(after.board,reply.to);
  if (taken && reply && answered) {
    const recapture = !answered.result && generateLegalMoves(answered).find(m=>same(m.to,reply.to));
    const captured = getPiece(before.board,move.to);
    const fact = `${counter}で${squareLabel(reply.to)}の${pieceText(taken)}を取られました。`;
    if (captured || recapture)
      return {kind:"exchange",fact:fact+(recapture ? `ここでは${describeMove(answered,recapture)}と取り返せます。`
        : `その前の${own}でこちらも${pieceText(captured!)}を取りました。`),
        question:"交換の先まで見よう。飛車の道や次に狙う場所はどう変わった？",
        drill:onEighth?"counter":taken.kind==="P"?"take":"open"};
    return {kind:"loss",fact:fact+"同じ升ですぐには取り返せません。犠牲の成否は未判定です。",
      question:"その駒を支えるか、相手の利きから外す手はあるかな？",drill:onEighth?"counter":"block"};
  }
  const pawn = move.from && getPiece(before.board,move.from);
  const bishop = getPiece(before.board,usiToSquare("8h"));
  const opensDiagonal = moveToUsi(move)==="7g7f" && pawn?.kind==="P" && !pawn.promoted &&
    bishop?.color===before.turn && bishop.kind==="B" && !bishop.promoted;
  return {kind:"defer",fact:`${own}の良し悪しは、ここまでの手順だけでは判断を保留します。`,
    question:onEighth?"8筋の次の一手で、取られそうな駒があるか確かめよう。"
      :opensDiagonal?"7七が空いた直後、8八の角の利きはどこまで伸びたかな？"
      :"仕掛けの前に、同じ場所を飛車と銀で支えられるか数えてみよう。",
    drill:onEighth?"counter":opensDiagonal?"bishop":"push"};
}

// USI cp is from the mover's perspective. Never substitute an arbitrary
// penalty for an absent line, or compare a bound to an exact value.
export function comparisonScores(result: EngineMoveResult, played: string) {
  if (result.source !== "usi") return;
  const latest = new Map<number,NonNullable<EngineMoveResult["info"]>[number]>();
  for (const line of result.info ?? []) if (line.pv?.length) latest.set(line.multipv ?? 1,line);
  const first = latest.get(1);
  const actual = Array.from(latest.values()).find(line=>line.pv?.[0]===played);
  if (!first || first.pv?.[0] !== result.bestmove || !actual ||
      !Number.isInteger(first.depth) || first.depth !== actual.depth ||
      [first,actual].some(line=>line.bound || line.mate!==undefined || !Number.isFinite(line.scoreCp))) return;
  return {actualScore:actual.scoreCp!,candidateScore:first.scoreCp!,depth:first.depth!};
}
