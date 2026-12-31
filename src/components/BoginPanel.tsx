import { useMoveEffect } from "./moveEffects";
import { useEffect, useMemo, useRef, useState } from "react";
import { assets } from "../data/assets";
import { BOGIN_STARTS, BoginLineId, BoginStart, boginLine, boginLines, boginMilestones, boginMoves, boginTaskId } from "../domain/bogin";
import { loadDojo, saveDojo, recordAnswer, replayUsi, modelTasks, dueTasks, taskHint } from "../domain/dojo";
import { Move, moveToUsi, parseUsiMove, describeMove } from "../domain/shogi";
import { readJson, writeJson } from "../domain/progress";
import { TrainingBoard } from "./TrainingBoard";

type Mode="overview"|"watch"|"guided"|"recall"|"branches"|"practice";
type Study={mode:Mode;line:BoginLineId;cursor:number;hint:number;wrong:boolean;done?:boolean};
type Progress={watched:boolean;guided:boolean;recall:boolean;branches:BoginLineId[]};
const KEY="syogi-story-trainer.bogin-study-v1", PROGRESS="syogi-story-trainer.bogin-plan-v1";
const initial:Study={mode:"overview",line:"breakthrough",cursor:0,hint:0,wrong:false};
const initialProgress:Progress={watched:false,guided:false,recall:false,branches:[]};
function loadStudy():Study{
  const s=readJson<Study>(KEY,initial);
  if(!s||!boginLines.some(l=>l.id===s.line)||!["overview","watch","guided","recall","branches","practice"].includes(s.mode)||!Number.isInteger(s.cursor)||s.cursor<0||s.cursor>boginLine(s.line).plies.length)return initial;
  return s;
}
const stages=[["全体像","overview"],["見本","watch"],["一緒に指す","guided"],["自力","recall"],["変化","branches"],["実戦","practice"]] as const;
const modeLabel={overview:"棒銀の全体像",watch:"お手本を見る",guided:"師匠と一緒に指す",recall:"自力で再現する",branches:"相手の変化に対応",practice:"実戦へ"};
export function BoginPanel({onBack,onGuide,onReview,onResume,resumeLabel}:{
  onBack:()=>void;onGuide:(start:BoginStart,full:boolean,difficulty:"intro"|"easy"|"normal")=>void;onReview:()=>void;onResume?:()=>void;resumeLabel?:string;
}){
  const breakthroughEffect = useMoveEffect(500);
  const [s,setS]=useState(loadStudy);
  const [p,setP]=useState(()=>{const old=readJson<Progress>(PROGRESS,initialProgress);return old&&Array.isArray(old.branches)?old:initialProgress;});
  const [playing,setPlaying]=useState(false),[speed,setSpeed]=useState(1000);
  const [peek,setPeek]=useState<number|null>(null);
  const [feedback,setFeedback]=useState(""),[storageError,setStorageError]=useState(false);
  const [start,setStart]=useState<BoginStart>("before"),[difficulty,setDifficulty]=useState<"intro"|"easy"|"normal">("easy");
  const line=boginLine(s.line),len=line.plies.length;
  const display=peek??s.cursor;
  const state=useMemo(()=>replayUsi(boginMoves(s.line,display)),[s.line,display]);
  const current=useRef(s);current.current=s;
  const progress=(next:Progress)=>{setP(next);try{writeJson(PROGRESS,next);}catch{setStorageError(true);}};
  const save=(next:Study)=>{current.current=next;setS(next);try{writeJson(KEY,next);}catch{setStorageError(true);}};
  function complete(next:Study){
    save({...next,done:true});setPlaying(false);
    if(next.line==="breakthrough"){
      if(next.mode==="watch")progress({...p,watched:true});
      if(next.mode==="guided")progress({...p,guided:true});
      if(next.mode==="recall")progress({...p,recall:true});
    }else if(next.mode==="recall")progress({...p,branches:[...new Set([...p.branches,next.line])]});
  }
  const advance=(n:number)=>{
    const v={...current.current,cursor:n,hint:0,wrong:false};
    if(n===len)complete(v);else save(v);
  };
  function enter(mode:Mode,id:BoginLineId="breakthrough"){
    setPlaying(false);setPeek(null);setFeedback("");
    save({mode,line:id,cursor:mode==="guided"||mode==="recall"?boginLine(id).fork:mode==="watch"&&id!=="breakthrough"?boginLine(id).fork-1:0,hint:0,wrong:false});
    window.scrollTo(0,0);
  }
  useEffect(()=>{
    if(s.done||peek!==null)return;
    if(s.mode==="watch"&&playing&&s.cursor<len){const id=setTimeout(()=>advance(s.cursor+1),speed);return()=>clearTimeout(id);}
    if((s.mode==="guided"||s.mode==="recall")&&s.cursor%2===1&&s.cursor<len){
      const id=setTimeout(()=>{setFeedback("");advance(s.cursor+1);},750);return()=>clearTimeout(id);
    }
  },[s.mode,s.line,s.cursor,s.done,playing,speed,peek]);
  const practice=s.mode==="guided"||s.mode==="recall";
  const next=line.plies[s.cursor];
  const task=modelTasks.find(t=>t.id===boginTaskId(s.line,s.cursor));
  const guide=practice&&peek===null&&!s.done&&s.cursor%2===0&&(s.mode==="guided"||s.hint>=3)&&next?parseUsiMove(next.usi):undefined;
  const answer=(m:Move)=>{
    const cur=current.current;if(cur.done||peek!==null||cur.cursor%2||!next||!task)return;
    const ok=moveToUsi(m)===next.usi;
    try{saveDojo(recordAnswer(loadDojo(),task.id,ok,cur.mode==="guided"||cur.hint>0||cur.wrong));}catch{setStorageError(true);}
    if(!ok){setFeedback("合法手です。この見本では別の狙いを練習します。ヒントを確認してもう一度。");save({...cur,wrong:true});return;}
    if (cur.line === "breakthrough" && next.usi === "2h2c+") breakthroughEffect.play();
    setFeedback("");advance(cur.cursor+1);
  };
  const seek=(n:number)=>{
    const clamped=Math.max(0,Math.min(len,n));setPlaying(false);
    if(s.mode==="watch"){setFeedback("");save({...s,cursor:clamped,done:clamped===len});if(clamped===len&&s.line==="breakthrough")progress({...p,watched:true});}
    else setPeek(clamped===s.cursor?null:clamped);
  };
  const previous=display>0?line.plies[display-1]:undefined;
  const phase=practice&&peek===null&&next?next.phase:previous?.phase??line.plies[0].phase;
  const recall=loadDojo();
  const total=modelTasks.length, independent=modelTasks.filter(t=>(recall.recall[t.id]?.independent??0)>0).length;
  const due=dueTasks(recall).filter(t=>t.id.startsWith("bogin:model:")).length;
  const lessonsDone=[true,p.watched,p.guided,p.recall,boginLines.filter(l=>l.id!=="breakthrough").every(l=>p.branches.includes(l.id)),(recall.guides.bogin??0)>0];
  const navIndex=stages.findIndex(x=>x[1]===s.mode);
  const nextMode=s.mode==="watch"?"guided":s.mode==="guided"?"recall":s.mode==="recall"?"branches":"practice";
  return <section className={`dojo boginStudy ${breakthroughEffect.active ? "boginCelebration" : ""} ${["watch","guided","recall"].includes(s.mode)?"boginPlaying":""}`}>
    <header className="boginTop"><button className="dojoBtn" onClick={onBack}>← 道場</button><div><small>第一章　棒銀の里</small><strong>銀と飛車で攻める</strong></div><button className="dojoBtn" onClick={()=>enter("overview")}>全体像</button></header>
    <nav className="boginStages" aria-label="棒銀の学習段階">{stages.map(([label,mode],i)=><button key={mode} aria-current={navIndex===i?"step":undefined} onClick={()=>{if(s.mode!==mode)enter(mode);}}><span>{lessonsDone[i]?"✓":i+1}</span>{label}</button>)}</nav>
    {onResume&&["overview","branches","practice"].includes(s.mode)&&<button className="dojoBtn primary" onClick={onResume}>{resumeLabel}</button>}
    {storageError&&<p role="alert" className="dojoMuted">端末に保存できません。画面を開いている間は続けられます。</p>}
    {s.mode==="overview"?<>
      <div className="boginHero dojoCard"><div><span className="dojoEyebrow">相掛かり棒銀・入門</span><h1>棒銀で敵陣を突破せよ</h1><p>飛車だけでなく銀を前へ送り、2筋に攻めを集中する。相手の守りと反撃も見ながら攻めよう。</p></div><img src={assets.ginShinobiPortrait} alt="師匠しのび丸"/></div>
      <button className="dojoBtn primary" onClick={()=>enter("watch")}>初手からお手本を見る</button>
      <div className="boginOverviewGrid">
        <div className="dojoCard boginGoal"><h2>ゴールの局面</h2><TrainingBoard state={replayUsi(boginMoves("breakthrough",21))} disabled onMove={()=>{}} focusSquares={[{x:7,y:2}]}/><p>銀を使って道を開き、2三で飛車を成る成功例。必ずこの形になるわけではない。</p></div>
        <div className="dojoCard"><h2>攻めの作戦地図</h2><div className="boginTimeline">{boginMilestones.map((m,i)=><button key={m.title} onClick={()=>{enter("watch");save({mode:"watch",line:"breakthrough",cursor:m.cursor,hint:0,wrong:false});}}><span>{i+1}</span><div><strong>{m.title}</strong><small>{["飛車先と自陣を整える","右銀を1五まで運ぶ","2筋の歩を交換","銀と飛車で敵陣へ"][i]}</small></div><b>›</b></button>)}</div><p className="dojoMuted">全22手・先後連続。約1〜3分。成功例は受けが遅れた相手の一例。</p></div>
      </div>
      <div className="dojoCard"><h2>学習の進め方</h2><div className="boginTimeline">{stages.slice(1).map(([label,mode],i)=><button key={mode} onClick={()=>enter(mode)}><span>{lessonsDone[i+1]?"✓":i+1}</span><div><strong>{modeLabel[mode]}</strong><small>{["初手から突破まで","矢印と説明を頼りに","ヒントなしで再現","角・歩の受けと反撃","やねうら王と自由に指す"][i]}</small></div><b>›</b></button>)}</div><p>独力正答 {independent}/{total} · 要復習 {due}問</p><button className="dojoBtn" onClick={onReview}>復習ノートへ</button></div>
    </>:s.mode==="branches"?<>
      <div className="dojoCard"><h1>相手の変化で作戦を変える</h1><p>同じ準備をしても相手の受け方が違えば、攻める条件は変わる。ここでは3つの分岐を比較する。</p></div>
      <div className="boginBranchTree"><div className="dojoCard"><strong>共通：飛車先を伸ばし、右銀を進出</strong><small>最初の11手を共有し、その後の後手の選択で分かれる。</small></div>{boginLines.map(l=><div className="dojoCard boginBranch" key={l.id}><span className="dojoEyebrow">{l.id==="breakthrough"?"本筋":l.fork+"手目で分岐"}</span><h2>{l.title}</h2>{l.id!=="breakthrough"&&<p className="boginFork">本筋：△{describeMove(replayUsi(boginMoves(l.id,l.fork-1)),parseUsiMove(boginLine("breakthrough").plies[l.fork-1].usi))} ／ 変化：△{describeMove(replayUsi(boginMoves(l.id,l.fork-1)),parseUsiMove(l.plies[l.fork-1].usi))}</p>}<p>{l.summary}</p><div className="dojoSwitch"><button onClick={()=>enter("watch",l.id)}>手順を見る</button>{l.id!=="breakthrough"&&<button onClick={()=>enter("recall",l.id)}>{p.branches.includes(l.id)?"もう一度":"分岐を指す"}</button>}</div></div>)}</div>
      <button className="dojoBtn primary" onClick={()=>enter("practice")}>実戦へ進む</button>
    </>:s.mode==="practice"?<>
      <div className="dojoCard"><h1>道場主に挑戦</h1><p>見本から離れて、自分で相手の応手を判断する。勝敗より攻めと受けの判断を振り返ろう。</p><h2>開始局面</h2><div className="boginOptions">{BOGIN_STARTS.map(x=><button key={x.id} aria-pressed={start===x.id} className="dojoBtn" onClick={()=>setStart(x.id)}>{x.label}</button>)}</div><TrainingBoard state={replayUsi(boginMoves(BOGIN_STARTS.find(x=>x.id===start)!.line,BOGIN_STARTS.find(x=>x.id===start)!.cursor))} disabled onMove={()=>{}}/><h2>難易度</h2><div className="dojoSwitch">{(["intro","easy","normal"] as const).map((d,i)=><button key={d} className={d===difficulty?"active":""} onClick={()=>setDifficulty(d)}>{["入門","やさしい","標準"][i]}</button>)}</div><p className="dojoMuted">入門は練習CPU。やさしい・標準はやねうら王、利用できなければ練習CPU。</p><button className="dojoBtn primary" onClick={()=>onGuide(start,false,difficulty)}>5手の実戦稽古を始める</button><button className="dojoBtn" onClick={()=>onGuide(start,true,difficulty)}>終局まで指導対局</button></div>
    </>:<>
      <div className="boginPlayerHeader"><div><strong>{modeLabel[s.mode]}</strong><small>{line.title}</small></div><span className="boginCounter">{display}/{len}手</span></div>
      <div className="boginPhases" aria-label="作戦の段階">{["準備","銀の進出","仕掛け","突破","受け・再判断"].filter(x=>line.plies.some(p=>p.phase===x)).map(x=><span key={x} className={phase===x?"current":""}>{x}</span>)}</div>
      <div className="boginPlayerLayout">
        <div className="boginBoardArea">
          <div className="boginCoach" role="status"><img src={assets.ginShinobiPortrait} alt=""/><div><strong>{peek!==null?"棋譜を見直し中":s.done?"手順を完了！":practice&&s.cursor%2===1?"後手の応手":practice?"先手の番":display===0?"初期局面":describeMove(replayUsi(boginMoves(s.line,display-1)),parseUsiMove(previous!.usi))}</strong><p>{s.done&&peek===null?line.takeaway:practice&&peek===null&&s.cursor%2===0?next?.goal:previous?.note??"飛車と銀が協力する流れを見てみよう。"}</p></div></div>
          {breakthroughEffect.active && <span className="moveCelebrationLabel" role="status">棒銀で突破</span>}
          <TrainingBoard state={state} animateMove disabled={!practice||peek!==null||s.done||s.cursor%2===1} onMove={answer} guideMove={guide??(s.mode==="watch"&&previous?parseUsiMove(previous.usi):undefined)} focusSquares={s.mode==="watch"&&display>=13&&display<=21&&line.id==="breakthrough"?[{x:7,y:display>=19?2:3}]:[]}/>
          {s.mode==="watch"?<div className="boginTransport" role="group" aria-label="棋譜再生"><button onClick={()=>seek(0)} aria-label="最初へ">|◀</button><button onClick={()=>seek(display-1)} disabled={display===0} aria-label="一手戻る">◀</button><button className="play" onClick={()=>{if(s.done)save({...s,cursor:0,done:false});setPlaying(!playing);}} aria-label={playing?"一時停止":"自動再生"}>{playing?"Ⅱ":"▶"}</button><button onClick={()=>seek(display+1)} disabled={display===len} aria-label="一手進む">▶</button><button onClick={()=>seek(len)} aria-label="最後へ">▶|</button></div>:
          <div className="boginTransport practiceControls"><button onClick={()=>seek(display-1)} disabled={display===0}>一手戻る</button><button onClick={()=>setPeek(null)} disabled={peek===null}>稽古に戻る</button><button onClick={()=>seek(Math.min(s.cursor,display+1))} disabled={display>=s.cursor}>一手進む</button></div>}
          {s.mode==="watch"&&<div className="boginScrub"><input type="range" aria-label="棋譜位置" min={0} max={len} value={display} onChange={e=>seek(Number(e.target.value))}/><button className="dojoBtn" onClick={()=>setSpeed(speed===1000?1800:1000)}>{speed===1000?"標準速度":"ゆっくり"}</button></div>}
          {practice&&peek===null&&!s.done&&s.cursor%2===0&&<div className="boginPractice"><button className="dojoBtn" disabled={s.hint>=3} onClick={()=>save({...s,hint:s.hint+1})}>ヒント {s.hint}/3</button>{s.mode==="guided"&&guide&&<p>見本：{describeMove(state,guide)}（矢印の手）</p>}{s.hint>0&&task&&<p className="dojoHint">{taskHint(task,s.hint)}</p>}{feedback&&<p role="alert" className="dojoFeedback tryAgain">{feedback}</p>}</div>}
        </div>
        <div className="boginNotes">
          {previous&&<div className="dojoCard"><h2>この一手の意味</h2><p>{previous.note}</p></div>}
          {s.done&&<div className="dojoCard"><h2>{line.id==="breakthrough"?"見本のゴールへ到達":"変化を確認できた"}</h2><p>{line.takeaway}</p><button className="dojoBtn primary" onClick={()=>enter(line.id==="breakthrough"?nextMode:"branches")}>{line.id==="breakthrough"?modeLabel[nextMode]:"他の変化を見る"}</button></div>}
          <details className="dojoCard boginNotation"><summary>棋譜と作戦地図</summary><p className="dojoMuted">{practice?"学習済みの手だけ確認できます。":"指し手をタップして、その局面へ。"}</p><div className="boginMoves">{line.plies.slice(0,practice?s.cursor:len).map((m,i)=><button key={i} className={display===i+1?"current":""} onClick={()=>seek(i+1)}>{i+1} {i%2?"△":"▲"}{describeMove(replayUsi(boginMoves(s.line,i)),parseUsiMove(m.usi))}</button>)}</div></details>
          {s.line==="breakthrough"&&s.mode==="watch"&&<div className="boginMilestones">{boginMilestones.map(m=><button key={m.title} className="dojoBtn" onClick={()=>seek(m.cursor)}>{m.title}へ</button>)}</div>}
          <button className="dojoBtn" onClick={()=>enter("branches")}>本筋・変化を比べる</button>
        </div>
      </div>
    </>}
  </section>;
}
