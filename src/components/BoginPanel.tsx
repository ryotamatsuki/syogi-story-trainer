import { useMoveEffect } from "./moveEffects";
import { useEffect, useMemo, useRef, useState } from "react";
import { assets } from "../data/assets";
import { BOGIN_STARTS, beginnerBoginTopics, BoginLineId, BoginStart, boginLine, boginLines, boginMilestones, boginMoves, boginTaskId } from "../domain/bogin";
import { loadDojo, saveDojo, recordAnswer, replayUsi, modelTasks, dueTasks, taskHint } from "../domain/dojo";
import { Move, moveToUsi, parseUsiMove, describeMove } from "../domain/shogi";
import { readJson, writeJson } from "../domain/progress";
import { TrainingBoard } from "./TrainingBoard";
import { BoginRouteMap, BoginMapOverview, BoginDrillLinks, BoginForkCompare, RouteCoverage } from "./BoginMap";
import { ChapterProgress } from "../domain/boginChapter";
import { boginProfiles, BoginProfile } from "../engine/boginOpponent";
import { MapPosition, nearestFork, mapForks } from "../domain/boginMap";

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
export function BoginPanel({onBack,onGuide,onReview,onResume,resumeLabel,chapter,onDrill,onMapGuide,onMapResume,mapResumeLabel,entryPosition,onEntryConsumed}:{
  onBack:()=>void;onGuide:(start:BoginStart,full:boolean,difficulty:"intro"|"easy"|"normal")=>void;onReview:()=>void;onResume?:()=>void;resumeLabel?:string;
  chapter:ChapterProgress;onDrill:(id:string)=>void;onMapGuide:(position:MapPosition,full:boolean,difficulty:"intro"|"easy"|"normal",profile?:BoginProfile)=>void;
  onMapResume?:()=>void;mapResumeLabel?:string;entryPosition?:MapPosition;onEntryConsumed:()=>void;
}){
  const breakthroughEffect = useMoveEffect(500);
  const [s,setS]=useState(loadStudy);
  const [forkFocus,setForkFocus]=useState<string>();
  const [mapProfile,setMapProfile]=useState<BoginProfile>("balanced");
  const [mapDifficulty,setMapDifficulty]=useState<"intro"|"easy"|"normal">("intro");
  const [p,setP]=useState(()=>{const old=readJson<Progress>(PROGRESS,initialProgress);return old&&Array.isArray(old.branches)?old:initialProgress;});
  const [success, setSuccess] = useState("");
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
  function enter(mode:Mode,id:BoginLineId="breakthrough",position?:number){
    setPlaying(false);setPeek(null);setFeedback("");setSuccess("");setForkFocus(undefined);
    const cursor=position??(mode==="guided"||mode==="recall"?boginLine(id).fork:mode==="watch"&&id!=="breakthrough"?Math.max(0,boginLine(id).fork-1):0);
    save({mode,line:id,cursor,hint:0,wrong:false,done:mode==="watch"&&cursor===boginLine(id).plies.length?true:undefined});
    window.scrollTo(0,0);
  }
  const watchFrom=(id:BoginLineId,cursor:number)=>enter("watch",id,cursor);
  useEffect(()=>{if(entryPosition){watchFrom(entryPosition.line,entryPosition.cursor);onEntryConsumed();}},[entryPosition]);
  useEffect(()=>{
    if(s.done||peek!==null)return;
    if(s.mode==="watch"&&playing&&s.cursor<len){const id=setTimeout(()=>advance(s.cursor+1),speed);return()=>clearTimeout(id);}
    if((s.mode==="guided"||s.mode==="recall")&&s.cursor%2===1&&s.cursor<len){
      const id=setTimeout(()=>{setFeedback("");setSuccess("");advance(s.cursor+1);},750);return()=>clearTimeout(id);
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
    setSuccess(next.note.startsWith("見送り成功") ? next.note : "");
    setFeedback("");advance(cur.cursor+1);
  };
  const seek=(n:number)=>{
    const clamped=Math.max(0,Math.min(len,n));setPlaying(false);setForkFocus(undefined);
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
  const closeFork=s.mode==="watch"?(mapForks.find(n=>n.id===forkFocus&&n.routes.includes(s.line))??nearestFork(s.line,display)):undefined;
  const nextMode=s.mode==="watch"?"guided":s.mode==="guided"?"recall":s.mode==="recall"?"branches":"practice";
  return <section className={`dojo boginStudy ${breakthroughEffect.active ? "boginCelebration" : ""} ${["watch","guided","recall"].includes(s.mode)?"boginPlaying":""}`}>
    <header className="boginTop"><button className="dojoBtn" onClick={onBack}>← 道場</button><div><small>第一章　棒銀の里</small><strong>銀と飛車で攻める</strong></div><button className="dojoBtn" onClick={()=>enter("overview")}>全体像</button></header>
    {s.mode!=="overview"&&<nav className="boginStages" aria-label="棒銀の学習段階">{stages.map(([label,mode],i)=><button key={mode} aria-current={navIndex===i?"step":undefined} onClick={()=>{if(s.mode!==mode){if(mode==="watch")watchFrom(s.line,0);else if(mode==="guided"||mode==="recall")enter(mode,s.line);else enter(mode);}}}><span>{lessonsDone[i]?"✓":i+1}</span>{label}</button>)}</nav>}
    {onMapResume&&["overview","branches","practice"].includes(s.mode)&&<button className="dojoBtn primary" onClick={onMapResume}>{mapResumeLabel}</button>}
    {onResume&&["overview","branches","practice"].includes(s.mode)&&<button className="dojoBtn" onClick={onResume}>{resumeLabel}</button>}
    {storageError&&<p role="alert" className="dojoMuted">端末に保存できません。画面を開いている間は続けられます。</p>}
    {s.mode==="overview"?<>
      <div className="boginHero dojoCard"><div><span className="dojoEyebrow">相掛かり棒銀・入門</span><h1>棒銀で敵陣を突破せよ</h1><p>飛車だけでなく銀を前へ送り、2筋に攻めを集中する。相手の守りと反撃も見ながら攻めよう。</p></div><img src={assets.ginShinobiPortrait} alt="師匠しのび丸"/></div>
      <div className="boginMapHeroActions">
        <button className="dojoBtn primary" onClick={()=>watchFrom("breakthrough",0)}>初手からお手本を見る</button>
      </div>
      <BoginMapOverview onWatch={watchFrom} onMap={()=>enter("branches")}/>
      <div className="dojoCard boginTimeline" role="region" aria-label="入門の3題">
        {beginnerBoginTopics.map(({id,label})=>(
          <button className="dojoBtn" key={id} onClick={()=>enter("recall",id)}>
            <div><strong>{label}</strong><small>{boginLine(id).summary}</small></div>
          </button>
        ))}
      </div>
      <details className="dojoCard boginMore">
        <summary>もっと練習する</summary>
        <div className="boginTimeline">
          <button className="dojoBtn" onClick={()=>enter("branches")}>追加の変化を指す</button>
          <button className="dojoBtn" onClick={()=>enter("practice")}>道場主との実戦稽古</button>
          <button className="dojoBtn" onClick={onReview}>復習ノートへ</button>
        </div>
      </details>
      <div className="dojoCard"><BoginDrillLinks chapter={chapter} onDrill={onDrill}/></div>
    </>:s.mode==="branches"?<>
      <div className="dojoCard"><h1>相手の変化で作戦を変える</h1><p>共通の駒組みから、相手の応手が変わる局面をたどろう。</p></div>
      <BoginRouteMap progress={recall} chapter={chapter} onWatch={watchFrom} onPractice={id=>enter("recall",id)} onDrill={onDrill} completed={p.branches}/>
      <button className="dojoBtn primary" onClick={()=>enter("practice")}>実戦へ進む</button>
    </>:s.mode==="practice"?<>
      <div className="dojoCard"><h1>道場主に挑戦</h1><p>見本から離れて、自分で相手の応手を判断する。勝敗より攻めと受けの判断を振り返ろう。</p><h2>開始局面</h2><div className="boginOptions">{BOGIN_STARTS.map(x=><button key={x.id} aria-pressed={start===x.id} className="dojoBtn" onClick={()=>setStart(x.id)}>{x.label}</button>)}</div><TrainingBoard state={replayUsi(boginMoves(BOGIN_STARTS.find(x=>x.id===start)!.line,BOGIN_STARTS.find(x=>x.id===start)!.cursor))} disabled onMove={()=>{}}/><h2>難易度</h2><div className="dojoSwitch">{(["intro","easy","normal"] as const).map((d,i)=><button key={d} className={d===difficulty?"active":""} onClick={()=>setDifficulty(d)}>{["入門","やさしい","標準"][i]}</button>)}</div><p className="dojoMuted">入門は練習CPU。やさしい・標準はやねうら王、利用できなければ練習CPU。</p><button className="dojoBtn primary" onClick={()=>onGuide(start,false,difficulty)}>5手の実戦稽古を始める</button><button className="dojoBtn" onClick={()=>onGuide(start,true,difficulty)}>終局まで指導対局</button></div>
    </>:<>
      <div className="boginPlayerHeader"><div><strong>{modeLabel[s.mode]}</strong><small>{line.title}</small></div><span className="boginCounter">{display}/{len}手</span></div>
      <div className="boginPhases" aria-label="作戦の段階">{["準備","銀の進出","仕掛け","突破","受け・再判断"].filter(x=>line.plies.some(p=>p.phase===x)).map(x=><span key={x} className={phase===x?"current":""}>{x}</span>)}</div>
      <div className="boginPlayerLayout">
        <div className="boginBoardArea">
          <div className="boginCoach" role="status"><img src={assets.ginShinobiPortrait} alt=""/><div><strong>{peek!==null?"棋譜を見直し中":s.done?"手順を完了！":practice&&s.cursor%2===1?"後手の応手":practice?"先手の番":display===0?"初期局面":describeMove(replayUsi(boginMoves(s.line,display-1)),parseUsiMove(previous!.usi))}</strong><p>{success&&peek===null?success:s.done&&peek===null?line.takeaway:practice&&peek===null&&s.cursor%2===0?next?.goal:previous?.note??"飛車と銀が協力する流れを見てみよう。"}</p></div></div>
          {breakthroughEffect.active && <span className="moveCelebrationLabel" role="status">棒銀で突破</span>}
          <TrainingBoard state={state} animateMove disabled={!practice||peek!==null||s.done||s.cursor%2===1} onMove={answer} guideMove={guide??(s.mode==="watch"&&previous?parseUsiMove(previous.usi):undefined)} focusSquares={s.mode==="watch"&&display>=13&&display<=21&&line.id==="breakthrough"?[{x:7,y:display>=19?2:3}]:[]}/>
          {s.mode==="watch"?<div className="boginTransport" role="group" aria-label="棋譜再生"><button onClick={()=>seek(0)} aria-label="最初へ">|◀</button><button onClick={()=>seek(display-1)} disabled={display===0} aria-label="一手戻る">◀</button><button className="play" onClick={()=>{if(s.done)save({...s,cursor:0,done:false});setPlaying(!playing);}} aria-label={playing?"一時停止":"自動再生"}>{playing?"Ⅱ":"▶"}</button><button onClick={()=>seek(display+1)} disabled={display===len} aria-label="一手進む">▶</button><button onClick={()=>seek(len)} aria-label="最後へ">▶|</button></div>:
          <div className="boginTransport practiceControls"><button onClick={()=>seek(display-1)} disabled={display===0}>一手戻る</button><button onClick={()=>setPeek(null)} disabled={peek===null}>稽古に戻る</button><button onClick={()=>seek(Math.min(s.cursor,display+1))} disabled={display>=s.cursor}>一手進む</button></div>}
          {s.mode==="watch"&&<div className="boginScrub"><input type="range" aria-label="棋譜位置" min={0} max={len} value={display} onChange={e=>seek(Number(e.target.value))}/><button className="dojoBtn" onClick={()=>setSpeed(speed===1000?1800:1000)}>{speed===1000?"標準速度":"ゆっくり"}</button></div>}
          {practice&&peek===null&&!s.done&&s.cursor%2===0&&<div className="boginPractice"><button className="dojoBtn" disabled={s.hint>=3} onClick={()=>save({...s,hint:s.hint+1})}>ヒント {s.hint}/3</button>{s.mode==="guided"&&guide&&<p>見本：{describeMove(state,guide)}（矢印の手）</p>}{s.hint>0&&task&&<p className="dojoHint">{taskHint(task,s.hint)}</p>}{feedback&&<p role="alert" className="dojoFeedback tryAgain">{feedback}</p>}</div>}
        </div>
        <div className="boginNotes">
          {closeFork&&<BoginForkCompare fork={closeFork} line={s.line} display={display} onWatch={(id,cursor)=>{watchFrom(id,cursor);setForkFocus(closeFork.id);}}/>}
          {s.mode==="watch"&&<details className="dojoCard"><summary>このルートの分岐点</summary><div className="boginDrillList">{mapForks.filter(n=>n.routes.includes(s.line)).map(n=><button key={n.id} className="dojoBtn" onClick={()=>watchFrom(s.line,n.depth)}>{n.depth+1}手目の分岐 · {n.children.length}通り</button>)}</div></details>}
          {previous&&<div className="dojoCard"><h2>この一手の意味</h2><p>{previous.note}</p></div>}
          {s.mode==="watch"&&s.line!=="breakthrough"&&<div className="dojoCard boginMapActions">
            <h2>このルートを指して覚える</h2><p>分岐の稽古開始局面（{line.fork}手目）から、自分で先手を指します。</p>
            <button className="dojoBtn primary" onClick={()=>enter("guided",s.line)}>分岐から師匠と指す</button>
            <button className="dojoBtn" onClick={()=>enter("recall",s.line)}>分岐から自力で指す</button>
          </div>}
          {s.done&&<div className="dojoCard"><h2>{line.id==="breakthrough"?"見本のゴールへ到達":"変化を確認できた"}</h2><p>{line.takeaway}</p><button className="dojoBtn primary" onClick={()=>enter(line.id==="breakthrough"?nextMode:"branches")}>{line.id==="breakthrough"?modeLabel[nextMode]:"他の変化を見る"}</button></div>}
          <details className="dojoCard boginNotation"><summary>棋譜と作戦地図</summary><p className="dojoMuted">{practice?"学習済みの手だけ確認できます。":"指し手をタップして、その局面へ。"}</p><div className="boginMoves">{line.plies.slice(0,practice?s.cursor:len).map((m,i)=><button key={i} className={display===i+1?"current":""} onClick={()=>seek(i+1)}>{i+1} {i%2?"△":"▲"}{describeMove(replayUsi(boginMoves(s.line,i)),parseUsiMove(m.usi))}</button>)}</div></details>
          {s.line==="breakthrough"&&s.mode==="watch"&&<div className="boginMilestones">{boginMilestones.map(m=><button key={m.title} className="dojoBtn" onClick={()=>seek(m.cursor)}>{m.title}へ</button>)}</div>}
          {(s.mode==="watch"||s.done)&&<div className="dojoCard boginMapActions">
            <h2>この局面から実戦</h2>
            <p>先手番の局面から開始。初回の称号・対局記録は変わりません。{onMapResume&&" 新しい実戦を始めると前回のマップ実戦を置き換えます。"}</p>
            <label>難易度 <select aria-label="マップ実戦の難易度" value={mapDifficulty} onChange={e=>setMapDifficulty(e.target.value as typeof mapDifficulty)}><option value="intro">入門</option><option value="easy">やさしい</option><option value="normal">標準</option></select></label>
            {mapDifficulty!=="intro"&&<label>道場主の棋風 <select aria-label="マップ実戦の棋風" value={mapProfile} onChange={e=>setMapProfile(e.target.value as BoginProfile)}>{Object.entries(boginProfiles).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>}
            <button className="dojoBtn primary" disabled={display%2!==0} onClick={()=>onMapGuide({line:s.line,cursor:display},false,mapDifficulty,mapDifficulty==="intro"?undefined:mapProfile)}>この局面から5手稽古</button>
            <button className="dojoBtn" disabled={display%2!==0} onClick={()=>onMapGuide({line:s.line,cursor:display},true,mapDifficulty,mapDifficulty==="intro"?undefined:mapProfile)}>この局面から終局まで</button>
            {display%2!==0&&<small>先手番になるまで一手進めるか戻ってください。</small>}
            {onMapResume&&<button className="dojoBtn" onClick={onMapResume}>{mapResumeLabel}</button>}
          </div>}
          <div className="dojoCard"><RouteCoverage id={s.line} progress={recall}/><BoginDrillLinks chapter={chapter} onDrill={onDrill} line={s.line}/></div>
          <button className="dojoBtn" onClick={()=>enter("branches")}>本筋・変化を比べる</button>
        </div>
      </div>
    </>}
  </section>;
}
