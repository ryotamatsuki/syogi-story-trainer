import { useEffect, useMemo, useRef, useState } from "react";
import { assets } from "../data/assets";
import { TrainingBoard } from "./TrainingBoard";
import { BoginPanel } from "./BoginPanel";
import { BoginChapter } from "./BoginChapter";
import { ChapterProgress, chapterKey, chapterResults, replayComplete, restoreChapter } from "../domain/boginChapter";
import { BoginReview } from "./BoginReview";
import { BoginStart, BOGIN_STARTS, boginStart, boginMoves, boginLine } from "../domain/bogin";
import { MapPosition, validMapStart } from "../domain/boginMap";
import {
  Course, CourseId, PathKind, Task, DojoProgress, courses, tasks, modelTasks, pathTasks, courseEnd, replayUsi,
  pathDone, chapterDone, dueTasks, dailyTasks, dateKey, markDaily, loadDojo, saveDojo,
  recordAnswer, taskHint, legalAnswer, capturePersonalReview, candidateFeatures
} from "../domain/dojo";
import { PROGRESS_EVENT, readJson, writeJson } from "../domain/progress";
import { applyMove, describeMove, GameState, isInCheck, Move, moveToUsi, toSfen, generateLegalMoves } from "../domain/shogi";
import { chooseFallbackMove, EngineSettings, findEasyEngineMove, requestBestMove } from "../engine/engineClient";
import { getBrowserEngineStatus } from "../engine/browserEngine";
import { BoginProfile, boginProfiles, chooseBoginReply } from "../engine/boginOpponent";

const BOGIN_LAST_KEY = "syogi-story-trainer.bogin-last-game-v1";
const BOGIN_TRIAL_KEY = "syogi-story-trainer.bogin-chapter-trial-v1";
const BOGIN_FREE_REPLAY_KEY = "syogi-story-trainer.bogin-free-trial-v1";
const BOGIN_REPLAY_KEY = "syogi-story-trainer.bogin-replay-trial-v1";
const BOGIN_MAP_GUIDE_KEY = "syogi-story-trainer.bogin-map-guide-v1";
const SESSION_KEY = "syogi-story-trainer.dojo-session-v1";
type Quiz = {
  type:"quiz"; ids:string[]; index:number; title:string; hint:number; wrong:boolean;
  solved?:string; feedback:string; dailyKey?:string; complete?:boolean; fromBoginReview?:boolean;
};
type Guide = {
  type:"guide"; courseId:CourseId; kind:PathKind; moves:string[]; startLength:number;
  difficulty:"intro"|"easy"|"normal"; humanTurns:number; hintText:string; response:string; target?:number|null; outcome?:string; modelStart?:BoginStart; chapterTrial?:boolean; replayId?:string; mapStart?:MapPosition; mapReviewed?:boolean;
  complete?:boolean; profile?:BoginProfile;
};
type Identify={type:"identify";courseId:CourseId;selected?:CourseId;wrong:boolean;complete?:boolean};
type Session=Quiz|Guide|Identify;
function loadSession(key=SESSION_KEY):Session|null{
  try{
    const s=readJson<Session|null>(key,null);
    if(s?.type==="quiz"&&Array.isArray(s.ids)&&s.ids.length&&s.index>=0&&s.index<s.ids.length&&s.ids.every(id=>findTask(id)))return s;
    if(s?.type==="identify"&&courses.some(c=>c.id===s.courseId))return s;
    if(s?.type==="guide"&&s.mapStart!==undefined){
      if(key!==BOGIN_MAP_GUIDE_KEY||!validMapStart(s.mapStart)||s.courseId!=="bogin"||s.chapterTrial||s.replayId||s.modelStart||s.startLength!==s.mapStart.cursor||!Array.isArray(s.moves)||s.moves.slice(0,s.startLength).join(" ")!==boginMoves(s.mapStart.line,s.mapStart.cursor).join(" "))return null;
      let state=replayUsi([]);
      for(const usi of s.moves){const move=legalAnswer(state,usi);if(!move)return null;state=applyMove(state,move);}
      return s;
    }
    if(key===BOGIN_MAP_GUIDE_KEY)return null;
    if(s?.type==="guide"&&courses.some(c=>c.id===s.courseId)&&["basic","branch"].includes(s.kind)&&Array.isArray(s.moves)&&s.moves.slice(0,s.startLength).join(" ")===(s.modelStart&&BOGIN_STARTS.some(x=>x.id===s.modelStart)?boginStart(s.modelStart):courseEnd(courses.find(c=>c.id===s.courseId)!,s.kind)).join(" ")){
      if(s.replayId!==undefined && (typeof s.replayId!=="string" || !s.replayId || !s.chapterTrial || !s.modelStart)) return null;
      replayUsi(s.moves);return s;
    }
  }catch{}
  return null;
}
function findTask(id:string,p=loadDojo()):Task|undefined{return tasks.find(t=>t.id===id)??p.personal.find(t=>t.id===id);}
function qualifiesForPractice(guide:Guide) {
  return guide.humanTurns>=5 || (guide.humanTurns>0 && (Boolean(replayUsi(guide.moves).result) || guide.outcome==="やねうら王が投了しました。"));
}

export function DojoPanel({engineSettings,reviewOnly=false,onLegacyLesson,onOpenStory,onHasami,openBogin=false,onReturnToStory}:{
  engineSettings:EngineSettings;reviewOnly?:boolean;onLegacyLesson:()=>void;onOpenStory:()=>void;onHasami?:()=>void;openBogin?:boolean;onReturnToStory?:()=>void;
}){
  const [p,setP]=useState(loadDojo);
  const [session,setSession]=useState<Session|null>(null);
  const [saved,setSaved]=useState(loadSession);
  const [notice,setNotice]=useState("");
  const [boginActive,setBoginActive]=useState(()=>!reviewOnly&&(openBogin||new URLSearchParams(window.location.search).get("course")==="bogin"));
  const [boginReview,setBoginReview]=useState(false);
  const [boginLibrary,setBoginLibrary]=useState(()=>new URLSearchParams(window.location.search).get("view")==="model");
  const [linkedDrill,setLinkedDrill]=useState<string>();
  const [entryPosition,setEntryPosition]=useState<MapPosition>();
  const [mapGuide,setMapGuide]=useState(()=>{
    const previous=loadSession(BOGIN_MAP_GUIDE_KEY);
    return previous?.type==="guide"&&previous.mapStart?previous:null;
  });
  const [chapter,setChapter]=useState(()=>restoreChapter(readJson(chapterKey,null)));
  const chapterRef=useRef(chapter);
  function updateChapter(patch:Partial<ChapterProgress>){
    const next={...chapterRef.current,...patch};
    chapterRef.current=next;
    setChapter(next);
    writeJson(chapterKey,next); // App owns the single pending-save warning.
  }
  const [lastBogin,setLastBogin]=useState(()=>{
    const previous=loadSession(BOGIN_LAST_KEY);
    return previous?.type==="guide"&&previous.modelStart&&previous.complete?previous:null;
  });
  const [chapterGuide,setChapterGuide]=useState(()=>{
    const previous=loadSession(BOGIN_TRIAL_KEY);
    return previous?.type==="guide"&&previous.chapterTrial?previous:null;
  });
  const [replayGuide,setReplayGuide]=useState(()=>{
    const previous=loadSession(BOGIN_REPLAY_KEY);
    return previous?.type==="guide"&&previous.replayId?previous:null;
  });
  const [freeGuide,setFreeGuide]=useState(()=>{
    const previous=loadSession(BOGIN_FREE_REPLAY_KEY);
    return previous?.type==="guide"&&previous.replayId==="free"?previous:null;
  });
  const [difficulty,setDifficulty]=useState<Guide["difficulty"]>("easy");
  const [openCourse,setOpenCourse]=useState<CourseId|null>(null);
  const [section,setSection]=useState<"home"|"review">(reviewOnly?"review":"home");
  useEffect(()=>{const sync=()=>setP(loadDojo());window.addEventListener(PROGRESS_EVENT,sync);window.addEventListener("storage",sync);return()=>{window.removeEventListener(PROGRESS_EVENT,sync);window.removeEventListener("storage",sync);};},[]);
  const persist=(next:Session|null)=>{
    setSession(next);
    if(next?.type==="guide"&&next.mapStart){
      setMapGuide(next);writeJson(BOGIN_MAP_GUIDE_KEY,next);return;
    }
    if(next?.type==="guide"&&next.replayId){
      if(next.replayId==="free")setFreeGuide(next);
      else setReplayGuide(next);
      writeJson(next.replayId==="free"?BOGIN_FREE_REPLAY_KEY:BOGIN_REPLAY_KEY,next);
      return;
    }
    setSaved(next);
    const chapterTrial=next?.type==="guide"&&next.chapterTrial;
    if(chapterTrial)setChapterGuide(next);
    try{
      if(chapterTrial)writeJson(BOGIN_TRIAL_KEY,next);
      writeJson(SESSION_KEY,next);
    }catch{setNotice("端末に保存できませんでした。この画面を開いている間は続けられます。");}
  };
  const progress=(fn:(old:DojoProgress)=>DojoProgress)=>{
    const next=fn(loadDojo());try{saveDojo(next);}catch{setNotice("端末に進捗を保存できませんでした。");}setP(next);
  };
  const startQuiz=(list:Task[],title:string,dailyKey?:string,fromBoginReview=false)=>{
    if(!list.length)return;setNotice("");persist({type:"quiz",ids:list.map(t=>t.id),index:0,title,hint:0,wrong:false,feedback:"",dailyKey,fromBoginReview});
    window.scrollTo(0,0);
  };
  const startGuide=(c:Course,kind:PathKind,full=false)=>{
    const moves=courseEnd(c,kind);
    persist({type:"guide",courseId:c.id,kind,moves,startLength:moves.length,difficulty,target:full?null:5,humanTurns:0,hintText:"",response:"基本局面から、ここで学んだ作戦を実戦で使ってみよう。"});
    window.scrollTo(0,0);
  };
  const startBoginGuide=(start:BoginStart,full:boolean,diff:Guide["difficulty"],chapterTrial=false,profile?:BoginProfile,replayId?:string)=>{
    const moves=boginStart(start);setBoginReview(false);
    persist({type:"guide",courseId:"bogin",kind:"basic",modelStart:start,chapterTrial,replayId,profile,moves,startLength:moves.length,difficulty:diff,target:full?null:5,humanTurns:0,hintText:"",response:"ここから相手の応手を見て、自分で判断しよう。"});
    window.scrollTo(0,0);
  };
  const startMapGuide=(position:MapPosition,full:boolean,diff:Guide["difficulty"],profile?:BoginProfile)=>{
    if(!validMapStart(position))return;
    const moves=boginMoves(position.line,position.cursor);
    setBoginActive(true);setBoginLibrary(true);setBoginReview(false);
    persist({type:"guide",courseId:"bogin",kind:"basic",mapStart:position,profile,moves,startLength:moves.length,difficulty:diff,target:full?null:5,humanTurns:0,hintText:"",response:"定跡の続きから、相手の応手を自分で判断しよう。"});
    window.scrollTo(0,0);
  };
  const resumeMapGuide=mapGuide?()=>{
    setBoginActive(true);setBoginLibrary(true);persist(mapGuide);setBoginReview(Boolean(mapGuide.complete));window.scrollTo(0,0);
  }:undefined;
  const mapResumeLabel=mapGuide?.complete?"前回のマップ実戦の感想戦":"マップ実戦を再開";
  const openReviewNote=()=>{setBoginReview(false);setBoginActive(false);setSession(null);setSection("review");window.scrollTo(0,0);};
  const exit=()=>{setSession(null);if(session?.type==="guide"&&session.mapStart){setBoginActive(true);setBoginLibrary(true);}else if(session?.type==="guide"&&session.modelStart)setBoginActive(!!session.replayId);window.scrollTo(0,0);};
  const clear=()=>{if(session?.type==="guide"&&(session.replayId||session.mapStart)){if(session.mapStart)setBoginLibrary(true);setBoginActive(true);setBoginReview(false);setSession(null);window.scrollTo(0,0);}else persist(null);};
  const due=dueTasks(p);
  const day=dateKey();
  const today=dailyTasks(day);
  const dailyCount=today.filter(t=>(p.daily[day]??[]).includes(t.id)).length;
  const chapterStats=chapterResults(chapter);
  const courseComplete=(c:Course)=>chapterDone(p,c)||(c.id==="bogin"&&chapterStats.complete);
  const completeCount=courses.filter(courseComplete).length;
  const recommended=courses.find(c=>!courseComplete(c))??courses[0];
  if(session?.type==="quiz"){
    const task=findTask(session.ids[session.index],p);
    if(!task)return <section className="dojo"><p>保存した問題が見つかりません。</p><button className="dojoBtn" onClick={clear}>学習道場に戻る</button></section>;
    const goBack=session.fromBoginReview&&chapterGuide?.complete?()=>{persist(chapterGuide);setBoginReview(true);window.scrollTo(0,0);}:undefined;
    return <QuizScreen key={task.id+session.index} task={task} session={session} onPause={goBack??exit} onClear={goBack??clear} returnToReview={Boolean(goBack)} notice={notice}
      onHint={()=>persist({...session,hint:Math.min(3,session.hint+1)})}
      onAnswer={(move)=>{
        if(session.solved||session.complete)return;
        const usi=moveToUsi(move),success=task.answers.includes(usi);
        progress(old=>{
          let next=recordAnswer(old,task.id,success,session.hint>0||session.wrong);
          if(success&&session.dailyKey)next=markDaily(next,task.id,session.dailyKey);
          return next;
        });
        persist({...session,wrong:session.wrong||!success,solved:success?usi:undefined,
          feedback:success?task.explanation:task.kind==="personal"?"その手は動かした駒がすぐ取られる可能性があります。別の手を探そう。":"合法手です。ただし今回の練習テーマとは違います。目的をもう一度考えてみよう。"});
      }}
      onNext={()=>{
        if(!session.solved)return;
        if(session.index===session.ids.length-1){persist({...session,complete:true});return;}
        persist({...session,index:session.index+1,solved:undefined,wrong:false,hint:0,feedback:""});
        window.scrollTo(0,0);
      }}/>
  }
  if(session?.type==="identify"){
    const course=courses.find(c=>c.id===session.courseId)!;
    const board=replayUsi(courseEnd(course,"basic"));
    return <section className="dojo dojoSession">
      <div className="dojoSessionHeader"><button className="dojoBtn" onClick={exit}>← 中断</button><strong>戦法当てチャレンジ</strong><span>1問</span></div>
      <div className="dojoPrompt"><img src={assets.fuPontaPortrait} alt="師匠"/><div><h2>この道場で練習したどの目標形かな？</h2><p className="dojoMuted">飛車の位置、玉と金銀、銀の使い方に注目。</p></div></div>
      <TrainingBoard state={board} disabled onMove={()=>{}}/>
      <div className="dojoPathButtons">{courses.map(c=><button key={c.id} className="dojoBtn" disabled={session.complete} onClick={()=>{
        const success=c.id===course.id;progress(old=>recordAnswer(old,"identify:"+course.id,success,session.wrong));
        persist({...session,selected:c.id,wrong:session.wrong||!success,complete:success});
      }}>{c.title}</button>)}</div>
      {session.selected&&<p role="status" className={`dojoFeedback ${session.complete?"solved":"tryAgain"}`}>{session.complete?`正解！${course.objective} ${course.title==="美濃囲い"?"四間飛車と美濃囲いは併用できます。今回は玉の囲いまで作った形を見分けます。":""}`:"もう一度、玉・飛車・銀の位置を観察しよう。"}</p>}
      {session.complete&&<button className="dojoBtn primary" onClick={clear}>学習道場に戻る</button>}
    </section>;
  }
  const returnFromReview=()=>{if(session?.type==="guide"&&session.mapStart)setBoginLibrary(true);setBoginReview(false);setSession(null);setBoginActive(true);window.scrollTo(0,0);};
  if(session?.type==="guide"&&(session.modelStart||session.mapStart)&&session.complete&&boginReview)return <BoginReview moves={session.moves} startLength={session.startLength} engineSettings={engineSettings}
    replayMode={session.mapStart?"定跡マップ実戦":session.replayId==="free"?"自由再戦":session.replayId?"章の再攻略":undefined}
    alreadyReviewed={session.mapStart?(!!session.mapReviewed||session.humanTurns===0):!!session.replayId&&chapter.replay?.id===session.replayId&&chapter.replay.review}
    onBack={returnFromReview} onRetry={()=>session.mapStart?startMapGuide(session.mapStart,session.target===null,session.difficulty,session.profile):startBoginGuide(session.modelStart!,session.target===null,session.difficulty,session.chapterTrial,session.profile,session.replayId)} onReviewNote={openReviewNote}
    onPractice={session.chapterTrial&&!session.replayId?task=>startQuiz([task],"感想戦からの復習",undefined,true):undefined}
    onComplete={session.mapStart?()=>{persist({...session,mapReviewed:true});returnFromReview();}:session.chapterTrial&&qualifiesForPractice(session)?()=>{
      if(session.replayId){
        const current=chapterRef.current.replay;
        if(current?.id===session.replayId){
          const next={...current,practice:true,review:true};
          updateChapter({replay:next,...(!replayComplete(current)&&replayComplete(next)?{replayClears:(chapterRef.current.replayClears??0)+1}:{})});
        }
      }else updateChapter({practice:true,review:true});
      returnFromReview();
    }:undefined}/>;
  if(session?.type==="guide")return <GuideScreen session={session} engineSettings={engineSettings} onUpdate={persist} onPause={exit} onClear={clear} notice={notice} onReview={(session.modelStart||session.mapStart)?()=>{setBoginReview(true);window.scrollTo(0,0);}:undefined}
      onFinish={(next)=>{
        if(session.complete)return;
        if(!next.replayId&&!next.mapStart&&(next.humanTurns>=5||next.outcome!=="自分から投了"))progress(old=>({...old,guides:{...old.guides,[next.courseId]:(old.guides[next.courseId]??0)+1}}));
        const finished={...next,complete:true};
        if(next.modelStart&&!next.replayId){setLastBogin(finished);writeJson(BOGIN_LAST_KEY,finished);}
        if(next.chapterTrial&&qualifiesForPractice(next)){
          if(next.replayId){
            const current=chapterRef.current.replay;
            if(current?.id===next.replayId)updateChapter({replay:{...current,practice:true}});
          }else updateChapter({practice:true});
        }
        persist(finished);
      }}/>;
  const currentReplayGuide=replayGuide&&replayGuide.replayId===chapter.replay?.id?replayGuide:null;
  const resumeReplayGuide=currentReplayGuide?()=>{
    persist(currentReplayGuide);setBoginReview(Boolean(currentReplayGuide.complete));window.scrollTo(0,0);
  }:undefined;
  const latestBogin=saved?.type==="guide"&&saved.modelStart?saved:lastBogin;
  const resumableBogin=boginLibrary?latestBogin:chapterGuide??latestBogin;
  const resumeBogin=resumableBogin?()=>{persist(resumableBogin);setBoginReview(Boolean(resumableBogin.complete));window.scrollTo(0,0);}:undefined;
  const resumeLabel=resumableBogin?.complete?"前回の実戦の感想戦":"前回の実戦を再開";
  if(boginActive&&boginLibrary)return <BoginPanel onBack={()=>{setBoginLibrary(false);window.scrollTo(0,0);}} onGuide={startBoginGuide} onReview={openReviewNote} onResume={resumeBogin} resumeLabel={resumeLabel}
    chapter={chapter} onDrill={id=>{setLinkedDrill(id);setBoginLibrary(false);window.scrollTo(0,0);}} onMapGuide={startMapGuide} onMapResume={resumeMapGuide} mapResumeLabel={mapResumeLabel}
    entryPosition={entryPosition} onEntryConsumed={()=>setEntryPosition(undefined)}/>;
  if(boginActive)return <BoginChapter progress={chapter} update={updateChapter} notice={notice}
    linkedDrill={linkedDrill} onReturnToMap={()=>{setLinkedDrill(undefined);setBoginLibrary(true);window.scrollTo(0,0);}}
    onMapPosition={position=>{setEntryPosition(position);setBoginLibrary(true);window.scrollTo(0,0);}}
    onMapResume={resumeMapGuide} mapResumeLabel={mapResumeLabel}
    onBack={()=>{if(onReturnToStory)onReturnToStory();else setBoginActive(false);window.scrollTo(0,0);}}
    onLibrary={()=>{setLinkedDrill(undefined);setBoginLibrary(true);window.scrollTo(0,0);}}
    onReviewNote={openReviewNote} dueReviews={due.filter(task=>task.id.startsWith("bogin:chapter:")).length}
    onGuide={(start,full,diff,profile,replayId)=>startBoginGuide(start,full,diff,true,profile,replayId)}
    onFreeResume={freeGuide?()=>{persist(freeGuide);setBoginReview(Boolean(freeGuide.complete));window.scrollTo(0,0);}:undefined}
    freeResumeLabel={freeGuide?.complete?"自由再戦の感想戦":"自由再戦を再開"}
    onReplayResume={resumeReplayGuide} replayResumeLabel={currentReplayGuide?.complete?"再攻略の感想戦へ":"再攻略の実戦を再開"}
    onResume={resumeBogin} resumeLabel={resumeLabel}
    onNextChapter={()=>{setBoginActive(false);setOpenCourse("shiken");window.scrollTo(0,0);}}/>;
  return <section className="dojo">
    <header className="dojoHeader dojoScenicHeader" style={{ backgroundImage: `linear-gradient(90deg, #fffaf0 30%, transparent), url(${assets.dojoBackground})` }}>
      <div><h1>{section==="home"?"学習道場":"復習ノート"}</h1><p>{section==="home"?"定跡を覚え、相手の変化に対応し、実戦に生かす。":"忘れかけた手と、実戦で見つけた課題。"}</p></div>
      <img src={assets.fuPontaPortrait} alt="ポン太"/>
    </header>
    {notice&&<p role="status">{notice}</p>}
    {saved?.type==="guide"&&saved.modelStart&&saved.complete&&<div className="dojoCard dojoResume"><div><strong>前回の棒銀稽古</strong><p>感想戦を開いて指し手を振り返る。</p></div><button className="dojoBtn" onClick={()=>{setSession(saved);setBoginReview(true);setBoginActive(true);window.scrollTo(0,0);}}>感想戦</button></div>}
    {saved&&!saved.complete&&<div className="dojoCard dojoResume"><div><strong>前回の続き</strong><p>{saved.type==="quiz"?saved.title:saved.type==="identify"?"戦法当てチャレンジ":`${courses.find(c=>c.id===saved.courseId)?.title}の実戦稽古`}</p></div><button className="dojoBtn primary" onClick={()=>{setSession(saved);if(saved.type==="guide"&&saved.modelStart)setBoginActive(true);window.scrollTo(0,0);}}>続きから</button></div>}
    <div className="dojoSwitch" role="group" aria-label="学習画面">
      <button className={section==="home"?"active":""} onClick={()=>setSection("home")}>冒険・稽古</button>
      <button className={section==="review"?"active":""} onClick={()=>setSection("review")}>復習・記録</button>
    </div>
    {section==="home"?<>
      {onHasami&&<button className="dojoBtn dojoStoryEntry" onClick={onHasami}>こども向け・はさみ将棋で遊ぶ</button>}
      <div className="dojoCard dojoDaily">
        <div><span className="dojoEyebrow">今日の3問</span><h2>{dailyCount===3?"今日の稽古、達成！":"すきま時間に一手ずつ"}</h2><p>約3分 · {dailyCount}/3問</p><progress max={3} value={dailyCount}/></div>
        <button className="dojoBtn primary" onClick={()=>startQuiz(today.filter(t=>!(p.daily[day]??[]).includes(t.id)).length?today.filter(t=>!(p.daily[day]??[]).includes(t.id)):today,"今日の3問",day)}>{dailyCount===3?"もう一度":"挑戦する"}</button>
      </div>
      <button className="dojoBtn dojoStoryEntry" onClick={onOpenStory}>物語を読む・続きから</button>
      <div className="dojoCard dojoDaily"><div><h2>戦法当てチャレンジ</h2><p>約1分 · 盤面から攻め方と囲いを見分ける</p></div><button className="dojoBtn" onClick={()=>{
        const c=courses[Math.floor(Math.random()*courses.length)];persist({type:"identify",courseId:c.id,wrong:false});window.scrollTo(0,0);
      }}>挑戦する</button></div>
      <div className="dojoSectionTitle"><h2>定跡を巡る旅</h2><span>{completeCount} / {courses.length} 章</span></div>
      <p className="dojoMuted">基本・変化・実戦を終えると次の章が開きます。自由稽古ではどの戦法も選べます。</p>
      <div className="dojoCourseGrid">
        {courses.map((c,i)=>{
          const unlocked=courses.slice(0,i).every(courseComplete),done=courseComplete(c);
          const count=pathTasks(c,"basic").filter(t=>(p.recall[t.id]?.independent??0)+(p.recall[t.id]?.assisted??0)>0).length;
          const total=pathTasks(c,"basic").length;
          const modelCount=modelTasks.filter(t=>(p.recall[t.id]?.independent??0)+(p.recall[t.id]?.assisted??0)>0).length;
          return <article key={c.id} className={`dojoCourse ${c.id===recommended.id?"recommended":""}`}>
            <img className="dojoCourseArt" src={i===0?assets.boginBackground:i===1?assets.forestEvent:assets.castleEvent} alt=""/>
            <div className="dojoCourseBody">
              <div className="dojoCourseKicker"><span>第{i+1}章</span><span className="dojoChip" data-unlocked={unlocked}>{done?"達成":unlocked?"挑戦可能":"冒険未解放"}</span></div>
              <h3>{c.chapter}</h3><strong>{c.title}</strong><p>{c.objective}</p>
              <div className="dojoCriteria">{c.id==="bogin"?<span>章の稽古 {chapterStats.percent}% · 見本 {modelCount}/{modelTasks.length}手</span>:<><span>{pathDone(p,c,"basic")?"✓":"○"} 基本 {count}/{total}</span><span>{pathDone(p,c,"branch")?"✓":"○"} 分岐</span></>}<span>{(p.guides[c.id]??0)>0?"✓":"○"} 実戦</span></div>
              <button className="dojoBtn primary" disabled={!unlocked} onClick={()=>{if(c.id==="bogin"){setBoginActive(true);window.scrollTo(0,0);}else setOpenCourse(openCourse===c.id?null:c.id);}}>{c.id==="bogin"?"棒銀を学ぶ":done?"章を振り返る":unlocked?"章を開く":"前の章を修得しよう"}</button>
              {openCourse===c.id&&unlocked&&<p className="dojoScene">{c.scene}</p>}
              <details open={openCourse===c.id&&unlocked?true:undefined} className="dojoFree"><summary>{c.id==="bogin"?"従来の短い稽古・復習":"自由稽古・教材を選ぶ"}</summary>
                <div className="dojoPathButtons"><button className="dojoBtn" onClick={()=>startQuiz(pathTasks(c,"basic"),`${c.title}：基本`)}>基本の型 · {total}手</button>
                  <button className="dojoBtn" onClick={()=>startQuiz(pathTasks(c,"branch"),`${c.title}：変化`)}>変化 · {c.branch.steps.length}手</button>
                  <button className="dojoBtn" onClick={()=>startGuide(c,"basic")}>道場主と実戦 · 5手</button>
                  <button className="dojoBtn" onClick={()=>startGuide(c,"branch")}>変化局面で実戦 · 5手</button><button className="dojoBtn" onClick={()=>startGuide(c,"basic",true)}>指導対局 · 終局まで</button></div>
              </details>
            </div>
          </article>
        })}
      </div>
      <div className="dojoCard">
        <h2>実戦稽古の難易度</h2><div className="dojoSwitch"><button className={difficulty==="intro"?"active":""} onClick={()=>setDifficulty("intro")}>入門</button><button className={difficulty==="easy"?"active":""} onClick={()=>setDifficulty("easy")}>やさしい</button><button className={difficulty==="normal"?"active":""} onClick={()=>setDifficulty("normal")}>標準</button></div>
        <p className="dojoMuted">入門：練習CPU。やさしい：やねうら王の候補手から評価が近い別の手を選ぶことがあります。標準：第一候補。起動不可なら練習CPU。</p>
        <button className="dojoBtn" onClick={onLegacyLesson}>従来の解説教材を開く</button>
      </div>
    </>:<>
      <div className="dojoCard"><div className="dojoSectionTitle"><h2>いま復習したい手</h2><strong>{due.length}問</strong></div><p>ヒントなしで思い出すと次の復習間隔が延びます。ヒント使用・誤答は再挑戦へ。</p>
        <button className="dojoBtn primary" disabled={!due.length} onClick={()=>startQuiz(due.slice(0,8),"間隔復習")}>復習を始める</button>
        {!due.length&&<p className="dojoMuted">現在の予定問題はありません。自由稽古から練習できます。</p>}
      </div>
      <div className="dojoCard"><h2>戦法別の習熟記録</h2><p className="dojoMuted">独力で一度以上正答した課題数。棋力の推定値ではありません。</p>
        {courses.map(c=>{const all=tasks.filter(t=>t.courseId===c.id),ind=all.filter(t=>(p.recall[t.id]?.independent??0)>0).length,ass=all.filter(t=>(p.recall[t.id]?.assisted??0)>0&&!(p.recall[t.id]?.independent)).length;
          return <div className="dojoSkill" key={c.id}><div><strong>{c.title}</strong><span>{ind}/{all.length} 独力 · {ass} ヒント等</span></div><progress max={all.length} value={ind}/><small>実戦稽古 {p.guides[c.id]??0}回</small></div>;})}
      </div>
      <div className="dojoCard"><h2>自分の棋譜から復習</h2><p>直前の手で動かした駒を次の一手で取られた場面を記録します。駒の犠牲や最善手を断定するものではありません。</p>
        {p.personal.length===0?<p className="dojoMuted">まだ問題がありません。通常CPU対局か指導対局をプレイしましょう。</p>:p.personal.map(t=><div key={t.id} className="dojoPersonal"><p>{t.goal}</p><button className="dojoBtn" onClick={()=>startQuiz([t],"自分の棋譜から復習")}>局面に再挑戦</button></div>)}
      </div>
    </>}
    <p className="dojoFoot">基本手順は既存の出典付き教材を再利用し、変化はこの道場の練習用局面です。正解例は唯一の最善手を意味しません。進捗はこの端末内に保存します。</p>
  </section>;
}

function QuizScreen({task,session,onPause,onClear,onHint,onAnswer,onNext,notice,returnToReview}:{
  task:Task;session:Quiz;onPause:()=>void;onClear:()=>void;onHint:()=>void;onAnswer:(m:Move)=>void;onNext:()=>void;notice:string;returnToReview:boolean;
}){
  const state=useMemo(()=>replayUsi([...task.prefix,...(session.solved?[session.solved,...(task.opponent?[task.opponent]:[])]:[])]),[task,session.solved]);
  if(session.complete)return <section className="dojo dojoComplete"><img src={assets.ginShinobiHappy} alt="しのび丸"/><h1>稽古完了！</h1><p>{session.title}を{session.ids.length}問練習しました。</p><p>忘れそうな手は復習ノートに記録しました。</p><button className="dojoBtn primary" onClick={onClear}>{returnToReview?"感想戦に戻る":"学習道場に戻る"}</button></section>;
  return <section className="dojo dojoSession">
    <div className="dojoSessionHeader"><button className="dojoBtn" onClick={onPause}>← 中断</button><strong>{session.title}</strong><span>{session.index+1}/{session.ids.length}</span></div>
    <progress max={session.ids.length} value={session.index+Number(Boolean(session.solved))}/>
    <div className="dojoExercise">
      <div className="dojoPrompt"><img src={task.courseId==="bogin"?assets.ginShinobiPortrait:assets.fuPontaPortrait} alt="師匠"/><div><span className="dojoEyebrow">{task.kind==="branch"?"相手の変化":task.kind==="personal"?"実戦局面":"次の一手"}</span><h2>{task.goal}</h2></div></div>
      {task.kind==="branch"&&!task.id.startsWith("bogin:model:")&&!task.id.startsWith("bogin:chapter:")&&session.index===0&&<p className="dojoContext">{courses.find(c=>c.id===task.courseId)?.branch.context}</p>}
      <TrainingBoard key={toSfen(state)} compact state={state} disabled={Boolean(session.solved)} onMove={onAnswer}/>
      <div className="dojoAction">
        {session.feedback&&<div role="status" className={`dojoFeedback ${session.solved?"solved":"tryAgain"}`}>{session.feedback}</div>}
        {notice&&<p role="status">{notice}</p>}
        {!session.solved?<><button className="dojoBtn" disabled={session.hint>=3} onClick={onHint}>ヒント {session.hint}/3</button>{session.hint>0&&<p className="dojoHint">{taskHint(task,session.hint)}</p>}</>:
          <button className="dojoBtn primary full" onClick={onNext}>{session.index===session.ids.length-1?"稽古を完了":"次の問題"}</button>}
      </div>
    </div>
  </section>
}
function GuideScreen({session,engineSettings,onUpdate,onPause,onClear,onFinish,notice,onReview}:{
  session:Guide;engineSettings:EngineSettings;onUpdate:(s:Guide)=>void;onPause:()=>void;onClear:()=>void;onFinish:(s:Guide)=>void;notice:string;onReview?:()=>void;
}){
  const course=courses.find(c=>c.id===session.courseId)!;
  const state=useMemo(()=>replayUsi(session.moves),[session.moves]);
  const current=useRef(session);current.current=session;
  const callbacks=useRef({onUpdate,onFinish});callbacks.current={onUpdate,onFinish};
  const [hintBusy,setHintBusy]=useState(false);
  const [error,setError]=useState("");
  const [warnMove,setWarnMove]=useState<Move|null>(null);
  const pending=useRef<{key:string;promise:ReturnType<typeof requestBestMove>} | undefined>(undefined);
  const key=session.moves.join(" ");
  const applied=useRef<string|null>(null);
  const alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  function applyReply(move:Move,source:string){
    const cur=current.current;
    if(cur.moves.join(" ")!==key||cur.complete||applied.current===key)return;
    applied.current=key;
    const after=applyMove(state,move);
    if(!cur.replayId&&!cur.mapStart)try{capturePersonalReview(after,"black");}catch{}
    const next={...cur,moves:[...cur.moves,moveToUsi(move)],response:`${source}：${describeMove(state,move)}`,hintText:""};
    if(after.result||(cur.target!==null&&cur.humanTurns>=(cur.target??5)))callbacks.current.onFinish(next);
    else callbacks.current.onUpdate(next);
  }
  useEffect(()=>{
    if(session.complete||state.turn!=="white"||state.result)return;
    let live=true;
    if(session.difficulty==="intro"){
      applyReply(chooseFallbackMove(state,engineSettings),"入門・練習CPU");
      return;
    }
    if(pending.current?.key!==key){
      pending.current={key,promise:requestBestMove(state,{...engineSettings,multiPV:session.difficulty==="easy"||((session.replayId||session.mapStart)&&session.profile)?3:1})};
    }
    pending.current.promise.then(result=>{
      if(!live||current.current.moves.join(" ")!==key)return;
      if(result.source==="usi"&&result.bestmove==="resign"){
        if(applied.current===key)return;
        applied.current=key;
        callbacks.current.onFinish({...current.current,outcome:"やねうら王が投了しました。",response:"やねうら王が投了しました。"});
        return;
      }
      let move=legalAnswer(state,result.bestmove);
      let source=result.source==="usi"?"やねうら王":"練習CPU";
      if(result.source==="usi"&&(session.difficulty==="easy"||((session.replayId||session.mapStart)&&session.profile))){
        const profile=session.profile;
        const alternative=profile?chooseBoginReply(state,result,profile):findEasyEngineMove(state,result);
        if(alternative){move=alternative;source=profile?`やねうら王（${boginProfiles[profile]}）`:"やねうら王（稽古候補）";}
      }
      if(!move){move=chooseFallbackMove(state,engineSettings);source="練習CPU";}
      applyReply(move,source);
    }).catch(()=>{if(live){try{applyReply(chooseFallbackMove(state,engineSettings),"練習CPU");}catch{setError("応手できませんでした。稽古を中断して再開してください。");}}});
    return()=>{live=false;};
  },[key,session.complete]);
  const own=(move:Move,confirmed=false)=>{
    if(state.turn!=="black"||session.complete)return;
    const nextState=applyMove(state,move);
    if(!confirmed&&!nextState.result&&generateLegalMoves(nextState).some(r=>r.to.x===move.to.x&&r.to.y===move.to.y)){
      setWarnMove(move);return;
    }
    setWarnMove(null);
    const next={...session,moves:[...session.moves,moveToUsi(move)],humanTurns:session.humanTurns+1,hintText:"",response:"師匠が応手を考えています。"};
    if(nextState.result)onFinish(next);else onUpdate(next);
  };
  const hint=async()=>{
    if(hintBusy||state.turn!=="black")return;
    if(isInCheck(state,"black")){onUpdate({...session,hintText:"王手されています。まず玉の安全を確保する合法手を探そう。"});return;}
    setHintBusy(true);
    try{
      const ready=getBrowserEngineStatus().phase==="ready"||Boolean(window.__TAURI_INTERNALS__);
      if(ready){
        const result=await requestBestMove(state,{...engineSettings,moveTimeMs:Math.min(500,engineSettings.moveTimeMs),multiPV:3});
        const move=legalAnswer(state,result.bestmove);
        if(alive.current&&current.current.moves.join(" ")===key&&!current.current.complete&&move){
          onUpdate({...current.current,hintText:`${result.source==="usi"?"やねうら王の候補":"練習CPUの候補"}：${describeMove(state,move)}。 ${candidateFeatures(state,move)}`});
        }
      }else{
        const move=chooseFallbackMove(state,engineSettings);
        onUpdate({...session,hintText:`軽量ルールによる候補：${describeMove(state,move)}。 ${candidateFeatures(state,move)} やねうら王は準備中または利用できないため、最善手の判定ではありません。`});
      }
    }catch{if(current.current.moves.join(" ")===key)setError("候補を取得できませんでした。玉の安全と相手の利きを確認しよう。");}
    finally{if(alive.current)setHintBusy(false);}
  };
  if(session.complete)return <section className="dojo dojoComplete"><img src={assets.fuPontaHappy} alt="ポン太"/><h1>{session.outcome==="自分から投了"&&session.humanTurns<5?"実戦稽古を終了":"実戦稽古、達成！"}</h1><p>{session.mapStart?"定跡マップ実戦 · ":session.replayId==="free"?"自由再戦 · ":session.replayId?"章の再攻略 · ":""}{course.title}から自分で{session.humanTurns}手考えました。{session.outcome??state.result??"勝敗ではなく、作戦を実戦で試すことが目的です。"}</p><p>{(session.replayId||session.mapStart)?"初回の棋譜・称号・復習ノートは変更しません。":"駒を取られた場面があれば復習ノートに保存しました。"}</p>{onReview&&<button className="dojoBtn primary" onClick={onReview}>感想戦へ進む</button>}<button className="dojoBtn" onClick={onClear}>{session.mapStart?"定跡マップへ戻る":"学習道場に戻る"}</button></section>;
  return <section className="dojo dojoSession"><div className="dojoSessionHeader"><button className="dojoBtn" onClick={onPause}>← 中断</button><strong>{session.mapStart?boginLine(session.mapStart.line).title+" · 実戦":session.replayId==="free"?"自由再戦":session.replayId?"章の再攻略":course.title+"の実戦"}</strong><span>{session.target===null?`${session.humanTurns}手`:`${session.humanTurns}/5`}</span></div>
    {session.target!==null&&<progress max={5} value={session.humanTurns}/>}
    <div className="dojoExercise"><div className="dojoPrompt"><img src={assets.ginShinobiPortrait} alt="師匠"/><div><span className="dojoEyebrow">{session.difficulty==="intro"?"入門稽古":session.difficulty==="easy"?"やさしい稽古":"標準稽古"}</span><h2>{isInCheck(state,state.turn)?"王手に注意":course.objective}</h2></div></div>
      <TrainingBoard key={toSfen(state)} compact state={state} onMove={m=>own(m)} disabled={state.turn!=="black"||Boolean(warnMove)}/>
      {warnMove&&<div className="dojoFeedback tryAgain" role="alert"><strong>少し考えてみよう</strong><p>この手で動かした駒は、次の一手で相手に取られる可能性があります。駒の交換・犠牲が狙いなら指しても大丈夫。</p><div className="dojoSwitch"><button onClick={()=>setWarnMove(null)}>考え直す</button><button onClick={()=>own(warnMove,true)}>この手を指す</button></div></div>}
      <div className="dojoAction"><p role="status">{session.response}</p>
        {state.turn==="white"?<button className="dojoBtn" onClick={()=>applyReply(chooseFallbackMove(state,engineSettings),"練習CPU（手動切替）")}>待たずに練習CPUで応手</button>:
          <button className="dojoBtn" disabled={hintBusy} onClick={()=>void hint()}>{hintBusy?"候補を確認中…":"師匠に候補を聞く"}</button>}
        {session.hintText&&<p className="dojoHint">{session.hintText}</p>}
        {error&&<p role="status">{error}</p>}
        {session.target===null&&state.turn==="black"&&<div className="dojoSwitch">
          {session.humanTurns>=5&&<button onClick={()=>onFinish({...session,outcome:"途中で稽古を終了しました。"})}>稽古を終える</button>}
          <button onClick={()=>onFinish({...session,outcome:"自分から投了"})}>投了</button>
        </div>}
        <details><summary>棋譜（稽古開始後）</summary><ol>{state.history.slice(session.startLength).map((r,i)=><li key={i}>{r.label}</li>)}</ol></details>
      </div>
    </div>
  </section>;
}
