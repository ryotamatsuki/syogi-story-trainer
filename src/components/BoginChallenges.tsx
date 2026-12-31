import { useMemo, useState } from "react";
import {
  canOpenLevel, challengeHint, firstCorrect, Level, levelNames, levelResult, levels, Mastery,
  observedSkill, rankStatus, recordChallenge
} from "../domain/boginMastery";
import { applyMove, describeMove, Move, moveToUsi, parseSfenPosition, parseUsiMove } from "../domain/shogi";
import { strategies } from "../domain/boginChapter";
import { TrainingBoard } from "./TrainingBoard";

export function MasteryRecord({data,base,onOpen}:{data:Mastery;base:string|null;onOpen:(level:Level)=>void}) {
  const rank=rankStatus(data,base);
  return <section className="silverLedger" aria-label="技能の巻物">
    <h2>技能の巻物</h2>
    <p>{rank.next}</p>
    <p>実戦で確かめた技能　{rank.games}/2局</p>
    {data.games.map((game,i)=><small key={game.id}>{i+1}局目 · {observedSkill(game.start,game.line)}</small>)}
    {(["G","T","R"] as const).map(level=>{
      const {independent,total,solved,complete}=levelResult(data,level);
      const open=canOpenLevel(data,level);
      return <div key={level} className="silverLevel">
        <div><strong>{levelNames[level]}</strong>
          <small>{solved}題達成 · 初回独力 {independent}/{total}</small>
          {!open&&<small>{level==="R"?"未知の10題を終えた翌日から":"分岐の5題を終えたら挑戦できるよ"}</small>}</div>
        <button className="dojoBtn" disabled={!open} onClick={()=>onOpen(level)}
          aria-label={levelNames[level]+(complete?"を復習":solved?"の続き":"に挑戦")}>{complete?"復習":solved?"続きから":"挑戦"}</button>
      </div>;
    })}
    <details>
      <summary>称号の取得条件</summary>
      <p>銅は支援付きでも基本と実戦稽古を終えると達成。銀は基本5題で初回独力4題以上。道場内の称号で、実際の段級位とは異なります。</p>
      <p>金は分岐の初回独力4/5以上と実戦1局での技能。皆伝は未知の初回独力8/10以上、異なる実戦2局での技能、翌日以降の別の10題でも初回独力8/10以上。</p>
      <p>実戦は「やさしい」か「標準」の5手稽古で、候補を聞かずに飛車と銀の連携や8筋の受けを試そう。練習CPUに切り替えた局や同じ手順の繰り返しは数えません。</p>
      <p>何度でも復習できます。初回の記録は変わりません。休んでも成績は下がりません。</p>
    </details>
    <p className="silverPrivacy">金と皆伝は問題の査読中です。今は初回の成績と実戦で確かめた技能を記録します。</p>
    {rank.goldReady&&<p>金の数値条件を達成しました。</p>}
    {rank.masterReady&&<p>皆伝の数値条件を達成しました。</p>}
  </section>;
}

export function BoginChallenges({data,level,save,back,reducedMotion}:{
  data:Mastery;level:Level;save:(data:Mastery)=>void;back:()=>void;reducedMotion:boolean;
}) {
  const list=levels[level];
  const [practice]=useState(()=>levelResult(data,level).complete);
  const [index,setIndex]=useState(()=>Math.max(0,list.findIndex(item=>!data.items[item.id]?.solved)));
  const [plan,setPlan]=useState("");
  const [hint,setHint]=useState(0);
  const [solved,setSolved]=useState("");
  const [feedback,setFeedback]=useState("");
  const [showReply,setShowReply]=useState(false);
  const [trap,setTrap]=useState(false);
  const item=list[index];
  const state=useMemo(()=>parseSfenPosition(item.sfen),[item]);
  const record=data.items[item.id];
  const n=practice?hint:record?.hint??0;
  const answer=practice?solved:record?.solved;
  const example=parseUsiMove(item.answers[0]);
  const line=trap?item.trap:answer?[answer,...(showReply?[item.reply]:[])]:[];
  const board=line.reduce((s,usi)=>applyMove(s,parseUsiMove(usi)),state);
  function move(m:Move){
    if(!plan||answer||trap)return;
    const usi=moveToUsi(m);
    if(!practice)save(recordChallenge(data,item,plan,usi));
    if(plan===item.plan && item.answers.includes(usi)){
      setSolved(usi);setFeedback("");return;
    }
    if(usi===item.trap[0]){setTrap(true);setFeedback(item.warning);return;}
    setFeedback(plan!==item.plan
      ? "合法手です。今回のねらいに合う方針をもう一度考えよう。"+item.hints[0]
      : "合法手です。この課題では「"+item.intent+"」を試そう。ほかの手の良し悪しは判定していません。");
  }
  function next(){
    if(index===list.length-1){back();return;}
    setPlan("");setSolved("");setFeedback("");setTrap(false);setShowReply(false);setHint(0);
    setIndex(index+1);window.scrollTo(0,0);
  }
  return <>
    <div className="silverLessonHeading">
      <small>{practice?"復習 · 成績は変わりません":"初回の方針と一手を記録"}　{index+1}/{list.length}</small>
      <h1>{levelNames[level]}</h1>
      <p>部分図 · 先手。今の方針を選び、一手指そう。</p>
    </div>
    {!answer&&<div className="silverChoices" aria-label="方針">
      {strategies.map(choice=><button key={choice} disabled={trap} aria-pressed={choice===plan} className="dojoBtn"
        onClick={()=>{setPlan(choice);setFeedback("");}}>{choice}</button>)}
    </div>}
    <div className="boginPlayerLayout">
      <div className="boginBoardArea">
        <TrainingBoard key={item.id} compact state={board} disabled={!plan||!!answer||trap}
          animateMove={!reducedMotion} onMove={move} guideMove={n===3&&!answer&&!trap?example:undefined}/>
      </div>
      <div className="dojoCard silverActions">
        {feedback&&<p role="status" className="dojoFeedback tryAgain">{feedback}</p>}
        {trap&&<button className="dojoBtn" onClick={()=>{setTrap(false);setFeedback("");}}>元の局面へ戻る</button>}
        {answer?<>
          <p className="dojoFeedback solved" role="status"><strong>{practice?"復習完了":firstCorrect(item,record)?"初回独力":"課題達成"}</strong>　{item.reason}</p>
          <button className="dojoBtn" onClick={()=>setShowReply(!showReply)}>{showReply?"自分の手に戻す":"相手の応手を見る"}</button>
          <button className="dojoBtn primary" onClick={next}>{index===list.length-1?"巻物に戻る":"次の局面へ"}</button>
        </>:<>
          <button disabled={n===3||trap} className="dojoBtn" onClick={()=>{
            if(practice)setHint(n+1);else save(challengeHint(data,item));
          }}>ヒント {n}/3</button>
          {n>0&&<p role="status" className="dojoHint">{n===3?item.plan+" · "+describeMove(state,example):item.hints[n-1]}</p>}
          <p className="silverPrivacy">ヒントは自由に使えます。初回独力には、ヒントなしの最初の正答だけを数えます。</p>
        </>}
        <button className="dojoBtn" onClick={back}>修了記録へ戻る</button>
      </div>
    </div>
  </>;
}
