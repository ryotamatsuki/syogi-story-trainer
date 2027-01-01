import { useEffect, useMemo, useRef, useState } from "react";
import { candidateFeatures, chapterReviewTasks, legalAnswer, replayUsi, Task } from "../domain/dojo";
import { applyMove, describeMove, GameState, Move, moveToUsi, parseUsiMove } from "../domain/shogi";
import { chooseFallbackMove, EngineSettings, engineLinesToCandidates, requestBestMove } from "../engine/engineClient";
import { TrainingBoard } from "./TrainingBoard";

export function BoginReview({moves,startLength,engineSettings,onBack,onRetry,onReviewNote,onPractice,onComplete,replayMode,alreadyReviewed}:{
  moves:string[];startLength:number;engineSettings:EngineSettings;onBack:()=>void;onRetry:()=>void;onReviewNote:()=>void;onComplete?:()=>void;
  onPractice?:(task:Task)=>void; replayMode?:string; alreadyReviewed?:boolean;
}){
  const own=useMemo(()=>Array.from({length:Math.max(0,moves.length-startLength)},(_,i)=>i+startLength).filter(i=>i%2===0),[moves,startLength]);
  const [index,setIndex]=useState(0),[view,setView]=useState<"before"|"actual"|"candidate"|"branch">("before");
  const [branch,setBranch]=useState<{state:GameState;label:string}>();
  const [tried,setTried]=useState(alreadyReviewed===true);
  const [result,setResult]=useState<{usi:string;label:string;source:string;note:string;actualScore?:number;candidateScore?:number}|null>(null);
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
  const captured=actual&&reply&&actual.to.x===reply.to.x&&actual.to.y===reply.to.y;
  const cue=reply?.to.x===1
    ? {id:"counter",text:"相手は8筋へ指した。次の一手を決める前に、8筋で取られる駒があるか確かめよう。"}
    : captured
      ? {id:"block",text:"動かした駒が同じ升で取られた。交換後も飛車の道が通っているか、指し直して比べよう。"}
      : {id:"push",text:"2筋の仕掛けを考えるなら、飛車と銀が同じ升に利くかを先に数えよう。"};
  const practice=chapterReviewTasks.find(task=>task.id===`bogin:chapter:${cue.id}`);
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
    if(busy||!actual)return;const id=++token.current;setBusy(true);setError("");
    try{
      const r=await requestBestMove(before,{...engineSettings,moveTimeMs:Math.min(900,engineSettings.moveTimeMs),multiPV:3});
      if(id!==token.current)return;
      const m=legalAnswer(before,r.bestmove);
      if(!m){setError("候補を取得できませんでした。棋譜の見直しはできます。");return;}
      const candidates=engineLinesToCandidates(before,r);
      const a=candidates.find(c=>c.usi===moves[cursor]),b=candidates.find(c=>c.usi===r.bestmove);
      setResult({usi:r.bestmove,label:describeMove(before,m),source:r.source==="usi"?"やねうら王の探索候補":"練習CPUの候補",note:candidateFeatures(before,m),
        actualScore:r.source==="usi"?a?.scoreForMover:undefined,candidateScore:r.source==="usi"?b?.scoreForMover:undefined});
    }catch{if(id===token.current)setError("解析を取得できませんでした。棋譜の見直しはできます。");}
    finally{if(id===token.current)setBusy(false);}
  }
  return <section className="dojo boginStudy"><header className="boginTop"><button className="dojoBtn" onClick={onBack}>← 棒銀</button><div><small>{replayMode?replayMode+" · ":""}実戦の振り返り</small><strong>指した手を見直す</strong></div></header>
    <div className="dojoCard"><h1>感想戦</h1><p>実戦で考えた{own.length}手を、攻めと自陣の安全の観点で振り返る。AIの探索候補は絶対の正解ではありません。</p></div>
    {own.length>0?<><div className="boginPlayerLayout"><div className="boginBoardArea">
      <div className="boginPlayerHeader"><strong>{index+1}/{own.length}手目　{describeMove(before,actual!)}</strong><span>先手</span></div>
      <div className="dojoSwitch"><button className={view==="before"?"active":""} onClick={()=>setView("before")}>指す前</button><button className={view==="actual"?"active":""} onClick={()=>setView("actual")}>実戦手と応手</button><button disabled={!candidate} className={view==="candidate"?"active":""} onClick={()=>setView("candidate")}>候補手</button></div>
      <TrainingBoard state={state} disabled={view!=="branch"||state!==before} onMove={tryMove} guideMove={view==="before"?actual:undefined}/>
      <button className="dojoBtn" onClick={()=>{setBranch(undefined);setView("branch");}}>この局面から指し直す</button>
      {view==="branch"&&<p role="status">{branch?.label??"実戦と別の合法手を試そう。"}</p>}
      <div className="boginTransport practiceControls"><button disabled={index===0} onClick={()=>select(index-1)}>前の手</button><button disabled={index>=own.length-1} onClick={()=>select(index+1)}>次の手</button></div>
      </div><div className="boginNotes"><div className="dojoCard"><h2>実戦で指した手</h2><p>{candidateFeatures(before,actual!)}</p>{reply&&<p>相手の応手：{describeMove(after,reply)}{captured?"（動かした駒を取られた。交換・犠牲の可能性も確認）":""}</p>}<button className="dojoBtn primary" disabled={busy} onClick={()=>void analyse()}>{busy?"探索中…":"AIの候補と比較"}</button>{error&&<p role="alert">{error}</p>}
        {result&&<div className="dojoFeedback solved"><strong>{result.source}：{result.label}</strong><p>{result.note}</p>{result.actualScore!==undefined&&result.candidateScore!==undefined?<p>今回の探索の評価（指し手側）：実戦手 {result.actualScore} ／候補手 {result.candidateScore}</p>:<p>実戦手と候補手の比較可能な評価値が未取得のため、評価差は表示しません。</p>}<button className="dojoBtn" onClick={()=>setView("candidate")}>候補手を盤面で見る</button></div>}
        </div><div className="dojoCard"><h2>次の実戦で意識すること</h2><p>{cue.text}</p>
          {onPractice&&practice&&<button className="dojoBtn" onClick={()=>onPractice(practice)}>関連稽古「{practice.title}」</button>}
        </div></div></div>
    </>:<p>まだ稽古で指した手がありません。</p>}
    {onComplete&&<>{!tried&&<p className="dojoMuted">感想戦を終えるには、上の盤で実戦と別の合法手を1回試してください。</p>}<button className="dojoBtn primary" disabled={!tried} onClick={onComplete}>{replayMode==="定跡マップ実戦"?"感想戦を終えて定跡へ":"感想戦を終えて章へ"}</button></>}
    <div className="dojoSwitch"><button onClick={onRetry}>同じ局面から再挑戦</button><button onClick={onReviewNote}>復習ノートへ</button></div>
  </section>;
}
