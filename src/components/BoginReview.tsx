import { useEffect, useMemo, useRef, useState } from "react";
import { candidateFeatures, chapterReviewTasks, legalAnswer, replayUsi, Task } from "../domain/dojo";
import { applyMove, describeMove, GameState, Move, moveToUsi, parseUsiMove } from "../domain/shogi";
import { chooseFallbackMove, EngineSettings, requestBestMove } from "../engine/engineClient";
import { comparisonScores, observeDecision } from "../domain/boginCoach";
import { TrainingBoard } from "./TrainingBoard";

export type ReviewPlace = {index:number;tried:boolean};
export function BoginReview({moves,startLength,engineSettings,onBack,onRetry,onReviewNote,onPractice,onComplete,place,outcome,otherCourse,reducedMotion,replayMode}:{
  moves:string[];startLength:number;engineSettings:EngineSettings;onBack:()=>void;onRetry:(goal:string)=>void;onReviewNote:()=>void;onComplete?:()=>void;
  onPractice?:(task:Task,place:ReviewPlace)=>void;place?:ReviewPlace;outcome:string;otherCourse?:string;reducedMotion?:boolean;replayMode?:string;
}){
  const own=useMemo(()=>Array.from({length:Math.max(0,moves.length-startLength)},(_,i)=>i+startLength).filter(i=>i%2===0),[moves,startLength]);
  const [index,setIndex]=useState(()=>place && Number.isSafeInteger(place.index) && place.index>=0 && place.index<own.length ? place.index:0),[view,setView]=useState<"before"|"actual"|"candidate"|"branch">("before");
  const [branch,setBranch]=useState<{state:GameState;label:string}>();
  const [tried,setTried]=useState(place?.tried===true);
  const [result,setResult]=useState<{usi:string;label:string;source:string;note:string;actualScore?:number;candidateScore?:number;depth?:number}|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const token=useRef(0);
  useEffect(()=>()=>{token.current++;},[]);
  const cursor=own[index]??startLength;
  const before=useMemo(()=>replayUsi(moves.slice(0,cursor)),[moves,cursor]);
  const actual=own.length?parseUsiMove(moves[cursor]):undefined;
  const after=actual?applyMove(before,actual):before;
  const candidate=result?legalAnswer(before,result.usi):undefined;
  const reply=moves[cursor+1]?parseUsiMove(moves[cursor+1]):undefined;
  const state=view==="branch"&&branch?branch.state:view==="candidate"&&candidate?applyMove(before,candidate):view==="actual"?(reply?applyMove(after,reply):after):before;
  const cue=useMemo(()=>actual?observeDecision(before,actual,reply):undefined,[before,moves,cursor]);
  const goal=otherCourse??cue?.question??"相手の応手を確かめよう。";
  const practice=chapterReviewTasks.find(task=>task.id===`bogin:chapter:${cue?.drill}`);
  function select(i:number){token.current++;setIndex(i);setView("before");setBranch(undefined);setResult(null);setBusy(false);setError("");}
  function tryMove(move:Move) {
    if (moveToUsi(move)===moves[cursor]) {
      setBranch({state:before,label:"これは実戦と同じ手です。別の手を指してみよう。"});
      return;
    }
    const next=applyMove(before,move);
    const response=next.result?undefined:chooseFallbackMove(next,{...engineSettings,randomness:0});
    setBranch({state:response?applyMove(next,response):next,label:`${describeMove(before,move)}。${response?`練習CPUの応手は ${describeMove(next,response)}。`:next.result??""}`});
    setTried(true);
  }
  async function analyse(){
    if(busy||!actual)return;const id=++token.current;setBusy(true);setError("");setResult(null);setView("before");
    try{
      const r=await requestBestMove(before,{...engineSettings,moveTimeMs:Math.min(900,engineSettings.moveTimeMs),multiPV:3});
      if(id!==token.current)return;
      const m=legalAnswer(before,r.bestmove);
      if(!m){setError("候補を取得できませんでした。棋譜の見直しはできます。");return;}
      if(r.source!=="usi")setError("エンジンの解析は未取得です。練習CPUの一例を示します。");
      setResult({usi:r.bestmove,label:describeMove(before,m),source:r.source==="usi"?"やねうら王の探索候補":"練習CPUの候補",note:candidateFeatures(before,m),
        ...comparisonScores(r,moves[cursor])});
    }catch{if(id===token.current)setError("解析を取得できませんでした。棋譜の見直しはできます。");}
    finally{if(id===token.current)setBusy(false);}
  }
  return <section className="dojo boginStudy"><header className="boginTop"><button className="dojoBtn" onClick={onBack}>{otherCourse?"← 学習道場":"← 棒銀"}</button><div><small>{replayMode?replayMode+" · ":""}実戦の振り返り</small><strong>指した手を見直す</strong></div></header>
    <div className="dojoCard"><h1>感想戦</h1><p>本譜 · {outcome}　自分の手 {own.length}手</p>
      {own.length>0&&<p>{tried?"指し直しを確認しました。本譜はそのままです。":"「この局面から指し直す」で別の一手を試そう。AIの解析は任意です。"}</p>}</div>
    {own.length>0?<><div className="boginPlayerLayout"><div className="boginBoardArea">
      <div className="boginPlayerHeader"><strong>{index+1}/{own.length}手目　{describeMove(before,actual!)}</strong><span>先手</span></div>
      <div className="dojoSwitch"><button className={view==="before"?"active":""} onClick={()=>setView("before")}>指す前</button><button className={view==="actual"?"active":""} onClick={()=>setView("actual")}>実戦手と応手</button><button disabled={!candidate} className={view==="candidate"?"active":""} onClick={()=>setView("candidate")}>候補手</button></div>
      <TrainingBoard key={cursor+view} animateMove={!reducedMotion} state={state} disabled={view!=="branch"||state!==before} onMove={tryMove} guideMove={view==="before"?actual:undefined}/>
      <button className="dojoBtn" onClick={()=>{setBranch(undefined);setView("branch");}}>この局面から指し直す</button>
      {view==="branch"&&<p role="status">{branch?.label??"実戦と別の合法手を試そう。"}</p>}
      <div className="boginTransport practiceControls"><button disabled={index===0} onClick={()=>select(index-1)}>前の手</button><button disabled={index>=own.length-1} onClick={()=>select(index+1)}>次の手</button></div>
      </div><div className="boginNotes"><div className="dojoCard"><h2>本譜で確かめられること</h2>
        {reply&&<p>{describeMove(before,actual!)} → 相手の応手 {describeMove(after,reply)}</p>}
        <p>{cue?.fact}</p>
        <button className="dojoBtn" disabled={busy} onClick={()=>void analyse()}>{busy?"探索中…":"AIの候補と比較"}</button>{error&&<p role="alert">{error}</p>}
        {result&&<div className="dojoFeedback solved"><strong>{result.source}：{result.label}</strong><p>{result.note}</p>{result.actualScore!==undefined&&result.candidateScore!==undefined?<p>短時間の探索（指し手側、深さ{result.depth}） · 実戦手 {result.actualScore} ／候補手 {result.candidateScore}</p>:<p>比較できる確定値がそろわないため、評価差は表示しません。</p>}<button className="dojoBtn" onClick={()=>setView("candidate")}>候補手を盤面で見る</button></div>}
        </div><div className="dojoCard"><h2>次の実戦で意識すること</h2><p>{goal}</p>
          {onPractice&&practice&&<button className="dojoBtn" onClick={()=>onPractice(practice,{index,tried})}>関連稽古「{practice.title}」</button>}
        </div></div></div>
    </>:<p>まだ稽古で指した手がありません。</p>}
    {onComplete&&<>{!tried&&<p className="dojoMuted">感想戦を終えるには、上の盤で実戦と別の合法手を1回試してください。</p>}<button className="dojoBtn primary" disabled={!tried} onClick={onComplete}>感想戦を終えて章へ</button></>}
    <div className="dojoSwitch"><button onClick={()=>onRetry(goal)}>同じ局面から再挑戦</button><button onClick={onReviewNote}>復習ノートへ</button></div>
  </section>;
}
