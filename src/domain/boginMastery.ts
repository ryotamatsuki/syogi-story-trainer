import challenges from "../data/bogin-challenges.json";
import { boginStart, BoginStart } from "./bogin";
import { applyMove, generateLegalMoves, initialState, moveToUsi, parseSfenPosition, parseUsiMove } from "./shogi";

export type Challenge = typeof challenges[number];
export type Level = "G" | "T" | "R";
export const levels: Record<Level, Challenge[]> = {
  G: challenges.filter(c=>c.id.startsWith("G")),
  T: challenges.filter(c=>c.id.startsWith("T")),
  R: challenges.filter(c=>c.id.startsWith("R"))
};
export const levelNames = {G:"分岐の五番勝負",T:"見知らぬ十局",R:"後日の十局"};
export const assessmentVersion="silver-rc2-v1";

type First = { plan:string; usi:string; hint:number; at:number };
export type ChallengeRecord = { hint:number; first?:First; solved?:string; solvedAt?:number };
type Trial = { id:string; start:BoginStart; line:string[]; at:number };
export type Mastery = { version:string; items:Record<string,ChallengeRecord>; games:Trial[] };
export const emptyMastery = ():Mastery=>({version:assessmentVersion,items:{},games:[]});
const plans=["攻める","受ける","待つ"];
const hintLevel=(value:number)=>Number.isInteger(value)?Math.max(0,Math.min(3,value)):0;
const validTime=(value?:number)=>Number.isSafeInteger(value) && value!>0;

export function firstCorrect(item:Challenge,record?:ChallengeRecord) {
  const first=record?.first;
  return Boolean(first && first.hint===0 && first.plan===item.plan && item.answers.includes(first.usi));
}

export function laterDay(time:number,reference:number) {
  const d=new Date(reference);
  return time>=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1).getTime();
}

export function levelResult(data:Mastery,level:Level) {
  const list=levels[level];
  const records=list.map(c=>data.items[c.id]);
  const solved=records.filter(r=>r?.solved).length;
  const independent=list.filter(c=>firstCorrect(c,data.items[c.id])).length;
  const last=Math.max(0,...records.map(r=>r?.solvedAt??0));
  const complete=solved===list.length;
  const passed=complete && list.length>=(level==="G"?5:10) && independent/list.length>=.8;
  return {independent,total:list.length,solved,passed,complete,last};
}

export function canOpenLevel(data:Mastery,level:Level,now=Date.now()) {
  if(level==="G")return true;
  const previous=levelResult(data,level==="T"?"G":"T");
  return previous.complete && (level!=="R" || laterDay(now,previous.last));
}

// The first submitted plan + move is immutable. Retrying a solved item is
// practice only. Assistance remains attached through reloads.
export function recordChallenge(data:Mastery,item:Challenge,plan:string,usi:string,now=Date.now()):Mastery {
  const r=data.items[item.id]??{hint:0};
  if(r.solved || !canOpenLevel(data,item.id[0] as Level,now) || !plans.includes(plan))return data;
  if(!generateLegalMoves(parseSfenPosition(item.sfen)).some(m=>moveToUsi(m)===usi))return data;
  const correct=plan===item.plan && item.answers.includes(usi);
  const updated={...r,first:r.first??{plan,usi,hint:r.hint,at:now},...(correct?{solved:usi,solvedAt:now}:{})};
  return {...data,items:{...data.items,[item.id]:updated}};
}

export function challengeHint(data:Mastery,item:Challenge,now=Date.now()):Mastery {
  const r=data.items[item.id]??{hint:0};
  if(r.solved || r.hint>=3 || !canOpenLevel(data,item.id[0] as Level,now))return data;
  return {...data,items:{...data.items,[item.id]:{...r,hint:r.hint+1}}};
}

// Evidence is tied to a specific opening position and a visible decision,
// never to a generic move count or the winner of a game.
export function observedSkill(start:BoginStart,line:string[]) {
  if(start==="block" && line[0]==="2h2f")return "遮る歩を取って飛車と銀の連携を回復";
  if(start==="bishop" && line[0]==="7g7f")return "3三角の守りを見て角道を開通";
  if(start==="threat" && line[0]==="8g8f" && (line[1]!=="8b8f"||line[2]==="P*8g"))return "8筋の仕掛けを先に受ける";
  if((start==="before"||start==="counter") && line[0]==="2e2d"){
    if(line[1]!=="2c2d")return "飛車と銀が支える2四への仕掛け";
    if(line[2]==="1e2d")return "飛車と銀の支えを生かした歩の交換";
  }
}

function validTrial(trial:Trial) {
  if(!trial || typeof trial.id!=="string" || !trial.id || !validTime(trial.at)
      || !Array.isArray(trial.line) || trial.line.length<9 || trial.line.length>10 ||
      !observedSkill(trial.start,trial.line))return false;
  try{
    const end=[...boginStart(trial.start),...trial.line].reduce((state,usi)=>{
      if(state.result||typeof usi!=="string"||moveToUsi(parseUsiMove(usi))!==usi)throw Error("invalid trial");
      return applyMove(state,parseUsiMove(usi));
    },initialState());
    return trial.line.length===10 || !!end.result;
  }catch{return false;}
}

export function addTrial(data:Mastery,trial:Trial) {
  if(data.games.length>=2 || data.games.some(g=>g.id===trial.id ||
     (g.start===trial.start && g.line.join(" ")===trial.line.join(" "))) || !validTrial(trial))return data;
  return {...data,games:[...data.games,trial]};
}

export function restoreMastery(raw:unknown):Mastery {
  const value=raw as Partial<Mastery>|null;
  if(value?.version!==assessmentVersion)return emptyMastery();
  let data=emptyMastery();
  for(const item of challenges){
    const record=value.items?.[item.id];
    if(!record || typeof record!=="object")continue;
    const first=record.first;
    if(first){
      if(!validTime(first.at) || !Number.isInteger(first.hint) || hintLevel(first.hint)!==first.hint)continue;
      data.items[item.id]={hint:first.hint};
      data=recordChallenge(data,item,first.plan,first.usi,first.at);
      if(!data.items[item.id].first){delete data.items[item.id];continue;}
      if(record.solved && validTime(record.solvedAt) && record.solvedAt!>=first.at)
        data=recordChallenge(data,item,item.plan,record.solved,record.solvedAt!);
    }
    const stored=data.items[item.id];
    data.items[item.id]={...stored,hint:Math.max(stored?.hint??0,hintLevel(record.hint))};
  }
  if(Array.isArray(value.games))for(const game of value.games.slice(0,2))data=addTrial(data,game);
  return data;
}

// Rubric eligibility is observable; certification of the originality and
// educational validity of the fixed sets is a separate, human decision.
export const bankReview={gold:false,transfer:false};
export function rankStatus(data:Mastery,base:string|null,review=bankReview) {
  const gold=levelResult(data,"G"),transfer=levelResult(data,"T"),later=levelResult(data,"R");
  const games=data.games.length;
  const goldReady=gold.passed && games>=1;
  const maintained=levels.R.every(c=>laterDay(data.items[c.id]?.first?.at??0,transfer.last));
  const masterReady=transfer.passed && games>=2 && later.passed && maintained;
  const title=masterReady&&review.transfer?"皆伝":goldReady&&review.gold?"金":base;
  const next=!gold.complete?"分岐5題で、初回にヒントなしで4題を目指そう。":
    !games?"やさしいか標準で、飛車と銀の連携か8筋の受けを試そう。":
    !transfer.complete?"未知の10題で、初回に8題を目指そう。":
    games<2?"もう一局、違う本譜で技能を試そう。":
    !later.complete?"未知の10題を終えた翌日以降に、別の10題で確かめよう。":
    masterReady?(review.transfer?"皆伝の条件を達成しました。":"皆伝の数値条件を達成。問題の独立査読を待っています。"):
    "初回の記録はそのまま残ります。迷った局面をもう一度試そう。";
  return {title,gold,transfer,later,games,goldReady,masterReady,next};
}
