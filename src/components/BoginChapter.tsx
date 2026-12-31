import { useEffect, useMemo, useState } from "react";
import { assets } from "../data/assets";
import { BoginStart } from "../domain/bogin";
import { answerDrill, ChapterProgress, chapterDrills, chapterResults, chapterScenes, drillFocus, emptyDrill, showReply, strategies, vulnerableMove } from "../domain/boginChapter";
import { replayUsi } from "../domain/dojo";
import { applyMove, describeMove, GameState, Move, moveToUsi, parseUsiMove } from "../domain/shogi";
import { TrainingBoard } from "./TrainingBoard";
import { BoginProfile, boginProfiles } from "../engine/boginOpponent";
import "./boginChapter.css";

const scenes = [
  "ポン太「里の巻物に、攻めを止める合図があるんだって。しのび丸に会って確かめよう」",
  "「飛車はまっすぐ、銀は斜めから。同じ地点を狙える場所へ銀を運ぼう」",
  "「今なら利きがそろっている。歩を交換し、飛車を敵陣へ届けよう」",
  "「次は私が受けよう。角や飛車が動くと、あなたの作戦も変わる」",
  "「銀の位置は同じだね。飛車までの道を比べてみよう」",
  "旅人は盤を並べた。しのび丸は口を閉じ、あなたが盤面を読むのを待っている。"
];

let audio: AudioContext | undefined;
let wind: {source: AudioBufferSourceNode; gain: GainNode} | undefined;
function audioContext() {
  if (!window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume().catch(() => {});
  return audio;
}
function sound(volume: number, kind: "move" | "capture" | "promote" | "success" | "breakthrough" | "select") {
  if (!volume) return;
  try {
    const context = audioContext();
    if (!context) return;
    const length = kind === "breakthrough" ? .28 : kind === "success" || kind === "promote" ? .16 : .07;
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
    filter.frequency.value = {move:850,capture:440,promote:1900,success:2500,breakthrough:1700,select:1300}[kind];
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
  onGuide: (start: BoginStart, full: boolean, difficulty: "intro"|"easy"|"normal", profile: BoginProfile) => void;
  onResume?: () => void;
  resumeLabel?: string;
  onNextChapter: () => void;
  notice: string;
};

export function BoginChapter({progress,update,onBack,onLibrary,onReviewNote,dueReviews,onGuide,onResume,resumeLabel,onNextChapter,notice}: Props) {
  const [screen,setScreen] = useState<"map"|"drill"|"trial"|"ending">("map");
  const [trialStart,setTrialStart] = useState<BoginStart>("before");
  const [branch,setBranch] = useState<GameState>();
  const [feedback,setFeedback] = useState("");
  const [replyShown,setReplyShown] = useState(false);
  const [rehearsal,setRehearsal] = useState<typeof emptyDrill>();
  const [difficulty,setDifficulty] = useState<"intro"|"easy"|"normal">("intro");
  const [profile,setProfile] = useState<BoginProfile>("attack");
  const results = chapterResults(progress);
  const drill = chapterDrills[progress.cursor];
  const record = rehearsal ?? progress.drills[drill?.id] ?? emptyDrill;
  const state = useMemo(() => drill && replayUsi(drill.moves),[drill]);
  const played = state && record.solved ? showReply(state,record.solved,replyShown ? drill.reply : undefined) : state;
  const guide = drill && !record.solved && (drill.id === "silver" || record.hint === 3) ? parseUsiMove(drill.answers[0]) : undefined;
  const firstUnsolved = chapterDrills.findIndex(d => !progress.drills[d.id]?.solved);
  const saveRecord = (next: typeof record) => {
    if (rehearsal) setRehearsal(next);
    else update({drills:{...progress.drills,[drill.id]:next}});
  };
  useEffect(() => () => villageWind(0),[]);

  function open(next: typeof screen, cursor?: number) {
    setBranch(undefined);
    setFeedback("");
    setReplyShown(false);
    setRehearsal(undefined);
    if (cursor !== undefined) update({cursor});
    sound(progress.volume,"select");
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
    if (rehearsal) {open("ending");return;}
    const next = progress.cursor+1;
    open(next < chapterDrills.length ? "drill" : "trial",next);
  }

  return <section className={`dojo boginStudy silverChapter ${screen === "drill" ? "boginPlaying" : ""} ${progress.reducedMotion ? "silverReduced" : ""}`}>
    <header className="boginTop"><button className="dojoBtn" onClick={screen === "map" ? onBack : () => open("map")}>{screen === "map" ? "← 道場" : "← 章の地図"}</button>
      <div><small>第一章</small><strong>棒銀の里</strong></div><span>{results.percent}%</span></header>
    {notice && <p role="alert">{notice}</p>}
    {screen === "map" && <>
      <div className="silverHero" style={{backgroundImage:`linear-gradient(90deg,#122c2a 5%,#122c2ac7 42%,#122c2a20),url(${assets.boginBackground})`}}>
        <div><p>第一章</p><h1>棒銀の里</h1><p>飛車と銀をそろえ、攻める時を見極める。</p>
          <button className="dojoBtn primary" onClick={() => results.complete ? open("ending") : firstUnsolved < 0 ? open("trial") : open("drill",firstUnsolved)}>
            {results.complete ? "修了記録を見る" : results.solved.length ? "修行の続きを指す" : "里の門へ"}
          </button></div>
        <img src={assets.ginShinobiPortrait} alt="師匠しのび丸"/>
      </div>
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
          return <button className="dojoBtn" key={label} disabled={!available} onClick={() => open(scene === 7 ? "ending" : scene === 6 ? "trial" : "drill",index < 0 ? undefined : index)}>
            <span>{done ? "✓" : scene+1}</span>{label}
          </button>;
        })}
      </nav>
      <details className="dojoCard"><summary>音量と演出</summary><label>効果音 <input type="range" min="0" max="1" step=".05" value={progress.volume} onChange={event=>{
        const volume = Number(event.target.value); update({volume}); sound(volume,"select");
      }}/></label><button className="dojoBtn" onClick={() => {update({volume:0,ambience:0});villageWind(0);}}>消音</button>
        <label>里の環境音 <input type="range" min="0" max="1" step=".05" value={progress.ambience} onChange={event=>{
          const ambience=Number(event.target.value); update({ambience}); villageWind(ambience);
        }}/></label>
        <label><input type="checkbox" checked={progress.reducedMotion} onChange={event=>update({reducedMotion:event.target.checked})}/> 動きを減らす</label>
        <label><input type="checkbox" checked={progress.skipStory} onChange={event=>update({skipStory:event.target.checked})}/> 会話を飛ばす</label>
      </details>
      <button className="dojoBtn" onClick={onLibrary}>見本棋譜・定跡稽古へ</button>
      {results.solved.length>0&&<button className="dojoBtn" onClick={onReviewNote}>復習ノートへ{dueReviews>0?` · ${dueReviews}題`:""}</button>}
    </>}
    {screen === "drill" && drill && played && <>
      <div className="silverLessonHeading"><small>{chapterScenes[drill.scene]} · {progress.cursor+1}/{chapterDrills.length}</small><h1>{drill.name}</h1><p>{drill.goal}</p></div>
      {!progress.skipStory&&<div className="silverCoach"><img alt="" src={drill.scene === 0 ? assets.fuPontaPortrait : assets.ginShinobiPortrait}/><div><p>{scenes[drill.scene]}</p></div></div>}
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
            <p role="status" className="dojoFeedback solved"><strong>{drill.id === "dragon" ? "突破！ 龍が敵陣へ" : "課題達成"}</strong> {drill.lesson}</p>
            {drill.reply && <button className="dojoBtn" onClick={() => {setReplyShown(!replyShown);sound(progress.volume,"move");}}>{replyShown ? "自分の手に戻す" : "相手の応手を見る"}</button>}
            <button className="dojoBtn primary" onClick={nextDrill}>次へ進む</button>
          </> : <>
            <button className="dojoBtn" disabled={record.hint === 3} onClick={() => saveRecord({...record,hint:record.hint+1,maxHint:Math.max(record.maxHint,record.hint+1),attempted:true})}>ヒント {record.hint}/3</button>
            {record.hint > 0 && <p className="dojoHint" role="status">{record.hint === 3 && state ? describeMove(state,parseUsiMove(drill.answers[0])) : drill.hints[record.hint-1]}</p>}
          </>}
        </div>
      </div>
    </>}
    {screen === "trial" && <div className="dojoCard silverTrial">
      <img src={assets.ginShinobiThinking} alt="盤を前にした道場主しのび丸"/>
      <div><h1>道場主との一局</h1><p>「今度は私が相手だ。途中で作戦を変えてもいい。指した手は、あとで一緒に見直そう」</p>
        <label>開始局面 <select value={trialStart} onChange={e=>setTrialStart(e.target.value as BoginStart)}><option value="before">仕掛けの直前</option><option value="counter">8筋を受けた後</option><option value="block">飛車を遮られた局面</option></select></label>
        <label>難易度 <select value={difficulty} onChange={e=>setDifficulty(e.target.value as typeof difficulty)}><option value="intro">入門（練習CPU）</option><option value="easy">やさしい</option><option value="normal">標準</option></select></label>
        {difficulty==="easy"&&<label>道場主の棋風 <select value={profile} onChange={e=>setProfile(e.target.value as BoginProfile)}>
          {Object.entries(boginProfiles).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select></label>}
        <button className="dojoBtn primary" onClick={() => {sound(progress.volume,"select");onGuide(trialStart,false,difficulty,profile);}}>5手の実戦稽古を始める</button>
        <button className="dojoBtn" onClick={() => onGuide("initial",true,difficulty,profile)}>初期局面から通常対局</button>
        {onResume && <button className="dojoBtn" onClick={onResume}>{resumeLabel}</button>}
      </div>
    </div>}
    {screen === "ending" && <div className="dojoCard silverEnding">
      <img src={assets.badgeBogin} alt="棒銀の里の修了章"/>
      <h1>銀の試練を修了</h1>
      <p>「どこに利きをそろえるか、いつ攻めを止めるか。自分で選んだ一手を、次の稽古へ持っていこう」</p>
      <dl><dt>称号</dt><dd>{results.title ?? "未取得"}</dd><dt>基本の初回独力</dt><dd>{results.basicIndependent}/{results.basicTotal}</dd><dt>全課題の初回独力</dt><dd>{results.independent.length}/{chapterDrills.length-1}</dd>
        <dt>ヒントを使った課題</dt><dd>{Object.values(progress.drills).filter(r=>r.maxHint>0).length}問</dd>
        <dt>確認した戦術</dt><dd>銀と飛車の連携、歩の交換、角の守りと8筋への対応</dd>
        <dt>実戦稽古・感想戦</dt><dd>{progress.practice && progress.review ? "実施済み" : "続きあり"}</dd></dl>
      <details><summary>称号の取得条件</summary><p>銅は基本修行と実戦稽古の修了。銀は基本5題の初回独力正答率80%以上。称号は道場内の稽古の記録です。</p></details>
      {results.review.length > 0 && <div className="silverChoices">{results.review.map(d=><button className="dojoBtn" key={d.id} onClick={() => {
        open("drill",chapterDrills.indexOf(d));
        setRehearsal({...emptyDrill,attempted:true});
      }}>{d.name}を復習</button>)}</div>}
      <button className="dojoBtn primary" onClick={onNextChapter}>次章「四間飛車の港」へ</button>
    </div>}
  </section>;
}
