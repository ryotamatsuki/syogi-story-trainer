import { useEffect, useMemo, useState } from "react";
import { assets } from "../data/assets";
import { BoginStart } from "../domain/bogin";
import { MapPosition, mapDrills } from "../domain/boginMap";
import "./boginMap.css";
import { answerDrill, ChapterProgress, chapterDrills, chapterResults, chapterScenes, drillFocus, emptyDrill, newChapterReplay, replayComplete, showReply, strategies, vulnerableMove } from "../domain/boginChapter";
import { replayUsi } from "../domain/dojo";
import { applyMove, describeMove, GameState, Move, moveToUsi, parseUsiMove } from "../domain/shogi";
import { TrainingBoard } from "./TrainingBoard";
import { BoginProfile, boginProfiles } from "../engine/boginOpponent";
import "./boginChapter.css";

const scenes = [
  "ポン太「港へ渡る前に、里の巻物を借りたいんだ。しのび丸に、攻めどきを教わろう」",
  "「飛車はまっすぐ、銀は斜めから。同じ地点を狙える場所へ銀を運ぼう」",
  "「今なら利きがそろっている。歩を交換し、飛車を敵陣へ届けよう」",
  "しのび丸「さっきと同じ攻めが来ると思って、受けを用意した。盤のどこが変わった？」",
  "しのび丸「待つのも作戦だ。飛車の道が開く時を見極めよう」",
  "旅人は盤を並べた。しのび丸は口を閉じ、あなたが盤面を読むのを待っている。"
];

let audio: AudioContext | undefined;
let lastCue: {kind:string;at:number}|undefined;
let wind: {source: AudioBufferSourceNode; gain: GainNode} | undefined;
function audioContext() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume().catch(() => {});
  return audio;
}
function sound(volume: number, kind: "move" | "capture" | "promote" | "success" | "breakthrough" | "select" | "trial" | "ending") {
  if (!volume) return;
  try {
    const context = audioContext();
    if (!context) return;
    const now=performance.now();
    if(lastCue?.kind===kind&&now-lastCue.at<65)return;
    lastCue={kind,at:now};
    const length = kind === "ending" ? .42 : kind === "trial" ? .32 : kind === "breakthrough" ? .28 : kind === "success" || kind === "promote" ? .16 : .07;
    const samples = context.createBuffer(1,Math.ceil(context.sampleRate*length),context.sampleRate);
    const data = samples.getChannelData(0);
    let previous = 0;
    for (let i=0;i<data.length;i++) {
      previous = previous*.65 + (Math.random()*2-1)*.35;
      data[i] = previous * Math.exp(-7*i/data.length) * (kind === "breakthrough" ? 1 + .5*Math.sin(i/900) : 1);
    }
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = samples;
    filter.type = "bandpass";
    filter.frequency.value = {move:850,capture:440,promote:1900,success:2500,breakthrough:1700,select:1300,trial:330,ending:1050}[kind];
    gain.gain.value = volume*.47;
    source.connect(filter).connect(gain).connect(context.destination);
    source.start();
  } catch { /* Audio is optional. */ }
}

function villageWind(volume: number) {
  if (!volume) {
    wind?.source.stop();
    wind = undefined;
    return;
  }
  try {
    const context = audioContext();
    if (!context) return;
    if (wind) {
      wind.gain.gain.value = volume*.16;
      return;
    }
    const buffer = context.createBuffer(1,context.sampleRate*4,context.sampleRate);
    const data = buffer.getChannelData(0);
    let previous = 0;
    for (let i=0;i<data.length;i++) {
      previous = previous*.996 + (Math.random()*2-1)*.02;
      data[i] = previous*Math.sin(Math.PI*i/data.length)**2;
    }
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    gain.gain.value = volume*.16;
    source.connect(gain).connect(context.destination);
    source.start();
    wind = {source,gain};
  } catch { /* Audio is optional. */ }
}

type Props = {
  progress: ChapterProgress;
  update: (patch: Partial<ChapterProgress>) => void;
  onBack: () => void;
  onLibrary: () => void;
  onReviewNote: () => void;
  dueReviews: number;
  onGuide: (start: BoginStart, full: boolean, difficulty: "intro"|"easy"|"normal", profile: BoginProfile, replayId?: string) => void;
  onResume?: () => void;
  resumeLabel?: string;
  onReplayResume?: () => void;
  onFreeResume?: () => void;
  freeResumeLabel?: string;
  replayResumeLabel?: string;
  onNextChapter: () => void;
  notice: string;
  linkedDrill?: string;
  onReturnToMap: () => void;
  onMapPosition:(position:MapPosition)=>void;
  onMapResume?:()=>void;
  mapResumeLabel?:string;
};

export function BoginChapter({progress,update,onBack,onLibrary,onReviewNote,dueReviews,onGuide,onResume,resumeLabel,onReplayResume,replayResumeLabel,onFreeResume,freeResumeLabel,onNextChapter,notice,linkedDrill,onReturnToMap,onMapPosition,onMapResume,mapResumeLabel}: Props) {
  const linkedIndex=linkedDrill?chapterDrills.findIndex(d=>d.id===linkedDrill):-1;
  const linked=linkedIndex>=0;
  const [screen,setScreen] = useState<"map"|"drill"|"trial"|"ending">(linked?"drill":"map");
  const [trialStart,setTrialStart] = useState<BoginStart>("before");
  const [branch,setBranch] = useState<GameState>();
  const [feedback,setFeedback] = useState("");
  const [replyShown,setReplyShown] = useState(false);
  const [rehearsal,setRehearsal] = useState<typeof emptyDrill|undefined>(()=>linked?{...emptyDrill}:undefined);
  const [difficulty,setDifficulty] = useState<"intro"|"easy"|"normal">("intro");
  const [profile,setProfile] = useState<BoginProfile>("attack");
  const [rehearsalCursor,setRehearsalCursor] = useState<number|undefined>(()=>linked?linkedIndex:undefined);
  const [fullReplay,setFullReplay] = useState(false);
  const [freeReplay,setFreeReplay] = useState(false);
  const replay = fullReplay ? progress.replay : undefined;
  const results = chapterResults(progress);
  const cursor = rehearsalCursor ?? replay?.cursor ?? progress.cursor;
  const drill = chapterDrills[cursor];
  const record = rehearsal ?? (replay ? replay.drills[drill?.id] : progress.drills[drill?.id]) ?? emptyDrill;
  const state = useMemo(() => drill && replayUsi(drill.moves),[drill]);
  const played = state && record.solved ? showReply(state,record.solved,replyShown ? drill.reply : undefined) : state;
  const guide = drill && !record.solved && (drill.id === "silver" || record.hint === 3) ? parseUsiMove(drill.answers[0]) : undefined;
  const firstUnsolved = chapterDrills.findIndex(d => !progress.drills[d.id]?.solved);
  const revisit = (item:typeof chapterDrills[number]) => {
    open("drill");
    setFullReplay(false);
    setRehearsalCursor(chapterDrills.indexOf(item));
    setRehearsal({...emptyDrill});
  };
  const saveRecord = (next: typeof record) => {
    if (rehearsal) {
      setRehearsal(next);
      if(next.solved&&!rehearsal.solved&&(!linked||progress.drills[drill.id]?.solved)) update({drillReplays:{...progress.drillReplays,[drill.id]:{
        count:(progress.drillReplays?.[drill.id]?.count??0)+1,last:next
      }}});
    } else if(replay) update({replay:{...replay,drills:{...replay.drills,[drill.id]:next}}});
    else update({drills:{...progress.drills,[drill.id]:next}});
  };
  useEffect(() => () => villageWind(0),[]);

  function open(next: typeof screen, cursor?: number) {
    setBranch(undefined);
    setFeedback("");
    setReplyShown(false);
    setRehearsal(undefined);
    setRehearsalCursor(undefined);
    if (next==="map"||next==="ending") {setFullReplay(false);setFreeReplay(false);}
    if (cursor !== undefined) {
      if(replay) update({replay:{...replay,cursor}});
      else update({cursor});
    }
    sound(progress.volume,next==="trial"?"trial":next==="ending"?"ending":"select");
    villageWind(next === "map" || next === "trial" ? progress.ambience : 0);
    setScreen(next);
    window.scrollTo(0,0);
  }

  function move(candidate: Move) {
    if (!state) return;
    const next = answerDrill(drill,record,candidate);
    if (next === record) return;
    saveRecord(next);
    const threat = !next.solved && vulnerableMove(state,candidate);
    const example=drill.counterexample?.move===moveToUsi(candidate)?drill.counterexample:undefined;
    if (example) {
      setBranch(showReply(state,example.move,example.reply));
      setFeedback(example.explanation);
    } else if (threat) {
      const after = applyMove(state,candidate);
      setBranch(applyMove(after,threat));
      setFeedback(`この手だと、相手には ${describeMove(after,threat)} で動かした大駒を取る応手があります。`);
    } else if (!next.solved) {
      setFeedback(`合法手です。今回の課題は「${drill.goal}」 ${drill.hints[0]}`);
    } else {
      setFeedback("");
    }
    const capture = Boolean(state.board[candidate.to.y][candidate.to.x]);
    sound(progress.volume,next.solved && drill.id === "dragon" ? "breakthrough" : candidate.promote ? "promote" : capture ? "capture" : next.solved ? "success" : "move");
  }

  function nextDrill() {
    if (linked) {onReturnToMap();return;}
    if (rehearsal) {open(results.complete?"ending":"map");return;}
    const next = cursor+1;
    open(next < chapterDrills.length ? "drill" : "trial",next);
  }

  function startReplay() {
    const id=globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+"-"+Math.random().toString(36).slice(2);
    update({replay:newChapterReplay(id)});
    open("drill");
    setFullReplay(true);
  }
  function resumeReplay() {
    const saved=progress.replay;
    if(!saved||replayComplete(saved)) return;
    const next=chapterDrills.findIndex(d=>!saved.drills[d.id]?.solved);
    if(next<0&&onReplayResume) {onReplayResume();return;}
    update({replay:{...saved,cursor:next<0?chapterDrills.length:next}});
    open(next<0?"trial":"drill");
    setFullReplay(true);
  }
  const replayMenu = results.solved.length>0 && <section className="dojoCard silverReplay" aria-label="遊び直す">
    <h2>好きな稽古を遊び直す</h2>
    <p>初回の記録・称号を残したまま、解答前の盤面から再挑戦できます。</p>
    <div className="silverReplayGrid">{chapterDrills.filter(d=>progress.drills[d.id]?.solved).map(item=>{
      const previous=progress.drillReplays?.[item.id];
      return <button className="dojoBtn" key={item.id} onClick={()=>revisit(item)}>
        <span>{item.name}</span><small>{previous?`再挑戦 ${previous.count}回 · 前回${previous.last.firstIndependent?"独力":"達成"}`:"再挑戦"}</small>
      </button>;
    })}</div>
    {results.complete&&<div className="silverReplayRun">
      <h3>第一章を最初から遊び直す</h3>
      <p>13題・道場主戦・感想戦をもう一度。修了回数：{progress.replayClears??0}回</p>
      {progress.replay&&!replayComplete(progress.replay)
        ? <button className="dojoBtn primary" onClick={resumeReplay}>章の再攻略を再開 ({chapterDrills.filter(d=>progress.replay?.drills[d.id]?.solved).length}/13題)</button>
        : <button className="dojoBtn primary" onClick={startReplay}>章の再攻略を始める</button>}
      {progress.replay&&!replayComplete(progress.replay)&&<button className="dojoBtn" onClick={()=>{
        if(window.confirm("今回の再攻略だけを最初からやり直しますか？ 初回の記録・称号は変わりません。")) startReplay();
      }}>再攻略を最初からやり直す</button>}
      {progress.replay&&replayComplete(progress.replay)&&onReplayResume&&<button className="dojoBtn" onClick={onReplayResume}>前回の再攻略の感想戦</button>}
      <button className="dojoBtn" onClick={()=>{open("trial");setFreeReplay(true);}}>道場主と自由に再戦する</button>
      {onFreeResume&&<button className="dojoBtn" onClick={onFreeResume}>{freeResumeLabel}</button>}
    </div>}
  </section>;
  return <section className={`dojo boginStudy silverChapter ${screen === "drill" ? "boginPlaying" : ""} ${progress.reducedMotion ? "silverReduced" : ""}`}>
    <header className="boginTop"><button className="dojoBtn" onClick={linked?onReturnToMap:screen === "map" ? onBack : () => open("map")}>{linked?"← 定跡マップ":screen === "map" ? "← 道場" : "← 章の地図"}</button>
      <div><small>第一章</small><strong>棒銀の里</strong></div><span>{replay?`再攻略 ${chapterDrills.filter(d=>replay.drills[d.id]?.solved).length}/13`:results.percent+"%"}</span></header>
    {notice && <p role="alert">{notice}</p>}
    {screen === "map" && <>
      <div className="silverHero" style={{backgroundImage:`linear-gradient(90deg,#122c2a 5%,#122c2ac7 42%,#122c2a20),url(${assets.boginBackground})`}}>
        <div><p>第一章</p><h1>棒銀の里</h1><p>飛車と銀をそろえ、攻める時を見極める。</p>
          <button className="dojoBtn primary" onClick={() => results.complete ? open("ending") : firstUnsolved < 0 ? open("trial") : open("drill",firstUnsolved)}>
            {results.complete ? "修了記録を見る" : results.solved.length ? "修行の続きを指す" : "里の門へ"}
          </button></div>
        <img src={assets.ginShinobiPortrait} alt="師匠しのび丸"/>
      </div>
      <section className="dojoCard boginMapEntry"><h2>定跡を一つの流れで学ぶ</h2>
        <small>共通の駒組み → 9ルートの分岐 → 関連課題 → 実戦</small>
        <button className="dojoBtn primary" onClick={onLibrary}>見本棋譜・定跡稽古へ</button>
        {onMapResume&&<button className="dojoBtn" onClick={onMapResume}>{mapResumeLabel}</button>}
      </section>
      {results.complete&&!progress.drills["exam-wait"]?.solved&&<button className="dojoBtn" onClick={()=>open("drill",firstUnsolved)}>追加の応用試験へ</button>}
      {results.solved.length === 0 && <div className="silverChoices">
        <button className="dojoBtn" onClick={() => {update({skipStory:true});open("drill",0);}}>会話を飛ばして盤へ</button>
        <button className="dojoBtn" onClick={onLibrary}>見本から始める</button>
      </div>}
      {onResume && <button className="dojoBtn" onClick={onResume}>{resumeLabel}</button>}
      <nav className="silverMap" aria-label="章の進行地図">
        {chapterScenes.map((label,scene) => {
          const index = chapterDrills.findIndex(d => d.scene === scene);
          const available = scene === 7 ? results.complete : scene === 6 ? results.complete || firstUnsolved < 0 : firstUnsolved < 0 || chapterDrills[firstUnsolved].scene >= scene;
          const done = scene === 7 ? results.complete : scene === 6 ? progress.practice : chapterDrills.filter(d=>d.scene===scene).every(d=>progress.drills[d.id]?.solved);
          return <button className="dojoBtn" key={label} disabled={!available} onClick={() => {
            if(scene===7) open("ending");
            else if(scene===6) open("trial");
            else {
              const unsolved=chapterDrills.findIndex(d=>d.scene===scene&&!progress.drills[d.id]?.solved);
              if(unsolved>=0) open("drill",unsolved);
              else if(index>=0) revisit(chapterDrills[index]);
            }
          }}>
            <span>{done ? "✓" : scene+1}</span>{label}
          </button>;
        })}
      </nav>
      {replayMenu}
      <details className="dojoCard"><summary>音量と演出</summary><label>効果音 <input type="range" min="0" max="1" step=".05" value={progress.volume} onChange={event=>{
        const volume = Number(event.target.value); update({volume}); sound(volume,"select");
      }}/></label><button className="dojoBtn" onClick={() => {update({volume:0,ambience:0});villageWind(0);}}>消音</button>
        <label>里の環境音 <input type="range" min="0" max="1" step=".05" value={progress.ambience} onChange={event=>{
          const ambience=Number(event.target.value); update({ambience}); villageWind(ambience);
        }}/></label>
        <label><input type="checkbox" checked={progress.reducedMotion} onChange={event=>update({reducedMotion:event.target.checked})}/> 動きを減らす</label>
        <label><input type="checkbox" checked={progress.skipStory} onChange={event=>update({skipStory:event.target.checked})}/> 会話を飛ばす</label>
      </details>
      {results.solved.length>0&&<button className="dojoBtn" onClick={onReviewNote}>復習ノートへ{dueReviews>0?` · ${dueReviews}題`:""}</button>}
    </>}
    {screen === "drill" && drill && played && <>
      <div className="silverLessonHeading"><small>{chapterScenes[drill.scene]} · {cursor+1}/{chapterDrills.length}{linked&&!progress.drills[drill.id]?.solved?" · 定跡から予習":rehearsal?" · 個別再挑戦":replay?" · 章の再攻略":""}</small><h1>{drill.name}</h1><p>{drill.goal}</p></div>
      {linked&&<p className="dojoMuted">定跡からの稽古です。{progress.drills[drill.id]?.solved?"初回の記録は維持し、再挑戦回数を記録します。":"予習として指します。初回のクリア・称号・進行は変わりません。"}</p>}
      {!progress.skipStory&&<div className="silverCoach"><img alt="" src={drill.scene === 0 ? (record.solved?assets.fuPontaHappy:assets.fuPontaPortrait) : record.solved?assets.ginShinobiHappy:feedback?assets.ginShinobiThinking:assets.ginShinobiPortrait}/><div><p>{record.solved
        ? drill.id==="dragon"?"ポン太「龍ができた！ でも向こうの飛車も動きそうだね」":"しのび丸「その判断、覚えておこう。次は相手も変えてくる」"
        : feedback?"しのび丸「一度盤を戻そう。相手の次の手を見つければ、やり直せる」":scenes[drill.scene]}</p></div></div>}
      {drill.strategy && !record.solved && <div className="silverChoices" aria-label="作戦">{strategies.map(choice=><button key={choice} className="dojoBtn" aria-pressed={record.strategy === choice} onClick={() => {
        if (choice === drill.strategy) {saveRecord({...record,strategy:choice});setFeedback("");}
        else {saveRecord({...record,strategy:undefined,attempted:true,mistakes:record.mistakes+1});setFeedback(`この局面では先に確認したいことがある。 ${drill.hints[0]}`);}
        setBranch(undefined);
        sound(progress.volume,"select");
      }}>{choice}</button>)}</div>}
      <div className="boginPlayerLayout">
        <div className={`boginBoardArea ${record.solved && drill.id === "dragon" ? "silverBreakthrough" : ""}`}>
          <TrainingBoard state={branch ?? played} animateMove={!progress.reducedMotion} disabled={Boolean(branch || record.solved || (drill.strategy && !record.strategy))} onMove={move} guideMove={guide} focusSquares={!record.solved && record.hint >= 2 ? [drillFocus(drill)] : []}/>
        </div>
        <div className="dojoCard silverActions">
          {feedback && <p role="status" className="dojoFeedback tryAgain">{feedback}</p>}
          {branch && <button className="dojoBtn" onClick={() => setBranch(undefined)}>元の局面へ戻る</button>}
          {record.solved ? <>
            <p role="status" className="dojoFeedback solved"><strong>{drill.id === "dragon" ? "突破！ 龍が敵陣へ" : "課題達成"}</strong> {drill.lessonByAnswer?.[record.solved]??drill.lesson}</p>
            {drill.reply && <button className="dojoBtn" onClick={() => {setReplyShown(!replyShown);sound(progress.volume,"move");}}>{replyShown ? "自分の手に戻す" : "相手の応手を見る"}</button>}
            <button className="dojoBtn primary" onClick={nextDrill}>{linked?"定跡マップへ戻る":rehearsal?(results.complete?"修了記録へ戻る":"章の地図へ戻る"):"次へ進む"}</button>
            {rehearsal&&<button className="dojoBtn" onClick={()=>revisit(drill)}>同じ稽古をもう一度</button>}
          </> : <>
            <button className="dojoBtn" disabled={record.hint === 3} onClick={() => saveRecord({...record,hint:record.hint+1,maxHint:Math.max(record.maxHint,record.hint+1),attempted:true})}>ヒント {record.hint}/3</button>
            {record.hint > 0 && <p className="dojoHint" role="status">{record.hint === 3 && state ? describeMove(state,parseUsiMove(drill.answers[0])) : drill.hints[record.hint-1]}</p>}
          </>}
        </div>
      </div>
      {!linked&&mapDrills.find(x=>x.id===drill.id)&&<button className="dojoBtn" onClick={()=>onMapPosition(mapDrills.find(x=>x.id===drill.id)!)}>{mapDrills.find(x=>x.id===drill.id)!.exact?"この課題の定跡を見る":"関連する定跡を見る（別の応用局面）"}</button>}
    </>}
    {screen === "trial" && <div className="dojoCard silverTrial">
      <img src={assets.ginShinobiThinking} alt="盤を前にした道場主しのび丸"/>
      <div><h1>道場主との一局</h1><p>「今度は私が相手だ。途中で作戦を変えてもいい。指した手は、あとで一緒に見直そう」</p>
        <label>開始局面 <select value={trialStart} onChange={e=>setTrialStart(e.target.value as BoginStart)}><option value="before">仕掛けの直前</option><option value="counter">8筋を受けた後</option><option value="block">飛車を遮られた局面</option>{freeReplay&&<><option value="bishop">角で受けられた局面</option><option value="after">突破後の中盤</option><option value="initial">初期局面</option></>}</select></label>
        <label>難易度 <select value={difficulty} onChange={e=>setDifficulty(e.target.value as typeof difficulty)}><option value="intro">入門（練習CPU）</option><option value="easy">やさしい</option><option value="normal">標準</option></select></label>
        {(difficulty==="easy"||((replay||freeReplay)&&difficulty==="normal"))&&<label>道場主の棋風 <select value={profile} onChange={e=>setProfile(e.target.value as BoginProfile)}>
          {Object.entries(boginProfiles).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></label>}
        {(difficulty==="easy"||((replay||freeReplay)&&difficulty==="normal"))&&<p className="silverProfileNote">{{
          attack:"しのび丸「さあ、仕掛けの前に私の反撃も見てごらん」",
          defense:"しのび丸「受けを固めたら、別の道を探せるかな？」",
          balanced:"しのび丸「攻めも受けも、いまの盤から決めよう」"
        }[profile]}</p>}
        {freeReplay&&difficulty==="intro"&&<p className="silverProfileNote">棋風は「やさしい」「標準」で選択できます。入門は練習CPUです。</p>}{freeReplay&&difficulty!=="intro"&&<p className="silverProfileNote">探索候補の中から棋風に合う安全な手を選び、条件に合う候補がなければ最善手を指します。</p>}
        {(replay||freeReplay)&&<p className="silverInstruction">遊び直しの対局です。元の棋譜・称号・学習評価は変わりません。</p>}
        <p className="silverPrivacy">自分で5手指したら、感想戦で別の一手を試そう。{replay||freeReplay?"今回は技能・称号の判定には加えません。":""}</p>
        <button className="dojoBtn primary" onClick={() => {sound(progress.volume,"select");onGuide(trialStart,false,difficulty,profile,replay?.id??(freeReplay?"free":undefined));}}>5手の実戦稽古を始める</button>
        <button className="dojoBtn" onClick={() => onGuide("initial",true,difficulty,profile,replay?.id??(freeReplay?"free":undefined))}>初期局面から通常対局</button>
        {replay ? onReplayResume&&<button className="dojoBtn" onClick={onReplayResume}>{replayResumeLabel}</button> : freeReplay ? onFreeResume&&<button className="dojoBtn" onClick={onFreeResume}>{freeResumeLabel}</button> : onResume && <button className="dojoBtn" onClick={onResume}>{resumeLabel}</button>}
      </div>
    </div>}
    {screen === "ending" && <div className="dojoCard silverEnding">
      <img src={assets.badgeBogin} alt="棒銀の里の修了章"/>
      <h1>銀の試練を修了</h1>
      <p>{results.review.some(task=>task.strategy==="待つ")
        ?"しのび丸「巻物は君に預けよう。次は、仕掛けを見送った局面を一つ指し直してみよう」"
        :"しのび丸「巻物を持って港へ。次は飛車が違う筋に動く。今日と同じ守りで足りるかな？」"}</p>
      {replayMenu}
      <ul className="silverSkills" aria-label="技能別の初回結果">
        {([["飛車と銀の連携",["take","open"]],["仕掛けの判断",["push","exam-attack"]],["反撃への対応",["counter","exam-defend"]],["攻めの見送り",["block","exam-wait"]]] as const)
          .map(([label,ids])=><li key={label}><span>{label}</span><strong>{ids.filter(id=>progress.drills[id]?.firstIndependent).length}/{ids.length} 初回独力</strong></li>)}
      </ul>
      <dl><dt>称号</dt><dd>{results.title ?? "未取得"}</dd><dt>基本の初回独力</dt><dd>{results.basicIndependent}/{results.basicTotal}</dd><dt>全課題の初回独力</dt><dd>{results.independent.length}/{chapterDrills.length-1}</dd>
        <dt>ヒントを使った課題</dt><dd>{Object.values(progress.drills).filter(r=>r.maxHint>0).length}問</dd>
        <dt>確認した戦術</dt><dd>銀と飛車の連携、歩の交換、角の守りと8筋への対応</dd>
        <dt>実戦稽古・感想戦</dt><dd>{progress.practice && progress.review ? "実施済み" : "続きあり"}</dd></dl>
      <details><summary>称号の取得条件</summary><p>銅は基本修行と実戦稽古の修了。銀は基本5題の初回独力正答率80%以上。称号は道場内の稽古の記録です。</p></details>
      {results.review.length > 0 && <div className="silverChoices">{results.review.map(d=><button className="dojoBtn" key={d.id} onClick={() => {
        revisit(d);
      }}>{d.name}を復習</button>)}</div>}
      <button className="dojoBtn primary" onClick={onNextChapter}>次章「四間飛車の港」へ</button>
    </div>}
  </section>;
}
