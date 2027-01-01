import {useEffect,useMemo,useState} from "react";
import {assets} from "../data/assets";
import {readJson,writeJson} from "../domain/progress";
import {chooseHasamiMove,defaultHasami,HasamiMove,HasamiSave,HasamiSettings,hasamiKey,initialHasami,playHasami,practiceHasami,replayHasami,restoreHasami,targets} from "../domain/hasami";
import "./hasami.css";

export function HasamiPanel({onBack}:{onBack:()=>void}){
 const [save,setSave]=useState(()=>restoreHasami(readJson(hasamiKey,defaultHasami)));
 const [selected,setSelected]=useState<number|null>(null);
 const [tutorial,setTutorial]=useState(false);
 const [tutorialState,setTutorialState]=useState(practiceHasami);
 const [setup,setSetup]=useState(false);
 const [settings,setSettings]=useState<HasamiSettings>({variant:save.variant,opponent:save.opponent,difficulty:save.difficulty});
 const [message,setMessage]=useState("");
 const game=useMemo(()=>replayHasami(save)??initialHasami(save.variant),[save]);
 const s=tutorial?tutorialState:game;
 const cpu=!tutorial&&save.opponent==="cpu"&&s.turn===2&&!s.reason;
 const legal=selected===null?[]:targets(s,selected);
 function persist(next:HasamiSave){setSave(next);writeJson(hasamiKey,next);}
 function move(m:HasamiMove){
  const next=playHasami(s,m);if(!next)return;
  setSelected(null);setMessage(next.removed.length?next.removed.length+"まい とれたよ！":"");
  if(tutorial)setTutorialState(next);else persist({...save,moves:[...save.moves,m]});
 }
 useEffect(()=>{
  if(!cpu||setup)return;
  const timer=setTimeout(()=>{
   const m=chooseHasamiMove(game,save.difficulty);
   if(m){setSelected(null);setMessage("");persist({...save,moves:[...save.moves,m]});}
  },game.removed.length?900:450);
  return()=>clearTimeout(timer);
 },[cpu,game,save,setup]);
 function square(index:number){
  if(cpu||s.reason||setup)return;
  if(index===selected){setSelected(null);return;}
  if(s.board[index]===s.turn){setSelected(index);setMessage("");return;}
  if(selected!==null&&legal.includes(index)){move({from:selected,to:index});return;}
  setMessage("ひかっている ますに うごかそう！");
 }
 function undo(){
  setSelected(null);setMessage("");if(tutorial){setTutorialState(practiceHasami());return;}
  const count=save.opponent==="cpu"&&game.turn===1?2:1;
  persist({...save,moves:save.moves.slice(0,Math.max(0,save.moves.length-count))});
 }
 function begin(){persist({...settings,moves:[]});setSetup(false);setTutorial(false);setSelected(null);setMessage("");}
 const result=s.reason==="draw"?"ひきわけ！":s.winner===1?"歩（ふ）の かち！":s.winner===2?"と の かち！":"";
 const pending=!tutorial&&s.lead>0&&Math.abs(s.captured[0]-s.captured[1])>=s.lead&&!s.reason;
 return <main className="hasamiMain">
  <header className="hasamiHeader"><button className="dojoBtn" onClick={onBack}>← もどる</button><h1>はさみしょうぎ</h1><button className="dojoBtn" onClick={()=>{setSettings(save);setSetup(true);}}>あたらしく</button></header>
  <section className="hasamiCard hasamiIntro">
   <img src={assets.fuPontaHappy} alt=""/>
   <div><strong>{tutorial?"はさんで とってみよう！":save.variant==="mini"?"ミニ 5×5":"9×9 はさみしょうぎ"}</strong><p>{tutorial?"下の歩を「と」の右となりへ うごかそう。":save.variant==="mini"?"2まい とったら かち！": "5まい とるか、取り返されずに3まい差で かち！"}</p></div>
   <button className="dojoBtn" onClick={()=>{setTutorial(!tutorial);setTutorialState(practiceHasami());setSelected(null);setMessage("");}}>{tutorial?"たいきょくへ":"まず れんしゅう"}</button>
  </section>
  <div className="hasamiLayout">
   <section className="hasamiGame">
    <div className="hasamiScore" aria-label="とった駒の数"><div className={s.turn===1&&!s.reason?"turn":""}><span className="hasamiToken one">歩</span><span>ふ<br/><strong>{s.captured[0]} / {s.target} まい</strong></span></div><div className={s.turn===2&&!s.reason?"turn":""}><span className="hasamiToken two">と</span><span>{!tutorial&&save.opponent==="cpu"?"ポン太":"と"}<br/><strong>{s.captured[1]} / {s.target} まい</strong></span></div></div>
    <div className={"hasamiStatus"+(s.reason?" finished":"")} role="status" aria-live="polite">{result|| (cpu?"ポン太が かんがえているよ…":s.turn===1?"歩（ふ）の ばん！":"と の ばん！")}{pending&&<small>3まい差！ つぎの手で 取り返せるかな？</small>}</div>
    <div className="hasamiBoard" style={{gridTemplateColumns:"repeat("+s.size+",minmax(0,1fr))"}} role="group" aria-label="はさみ将棋の盤">
    {s.board.map((cell,index)=><button key={index} type="button" data-cell={index} aria-label={(Math.floor(index/s.size)+1)+"段 "+(index%s.size+1)+"列 "+(cell===1?"歩":cell===2?"と":"空き")+(legal.includes(index)?" 移動できる":"")} aria-pressed={selected===index} aria-disabled={cpu||Boolean(s.reason)||setup} className={["hasamiSquare",selected===index?"selected":"",legal.includes(index)?"target":"",s.last?.to===index?"last":"",s.removed.includes(index)?"taken":""].join(" ")} onClick={()=>square(index)}>
     {cell!==0?<span className={"hasamiToken "+(cell===1?"one":"two")}>{cell===1?"歩":"と"}</span>:legal.includes(index)?<span className="hasamiDot"/>:s.removed.includes(index)?<span className="hasamiSpark">✦</span>:null}
    </button>)}
    </div>
    <p className="hasamiMessage" aria-live="polite">{message|| (s.reason?"もういちど あそぼう！":selected===null?"じぶんの こまを タッチ！":"ひかる ますを タッチ！")}</p>
    <div className="hasamiActions"><button className="dojoBtn" disabled={!tutorial&&!save.moves.length} onClick={undo}>↶ まった</button><button className="dojoBtn" onClick={()=>{setSettings(save);setSetup(true);}}>あいて・ルール</button></div>
    {s.reason&&<button className="hasamiPrimary" onClick={()=>{if(tutorial){setTutorial(false);setSelected(null);setMessage("");}else {persist({...save,moves:[]});setSelected(null);setMessage("");}}}>{tutorial?"たいきょくで あそぶ":"もういちど！"}</button>}
   </section>
   <section className="hasamiCard hasamiRules">
    <h2>あそびかた</h2>
    <div className="hasamiRule"><span className="hasamiExample">↑ ← 歩 → ↓</span><p>たて・よこに すきなだけ。こまは とびこせないよ。</p></div>
    <div className="hasamiRule"><span className="hasamiExample"><b>歩</b><i>と</i><b>歩</b></span><p>あいてを たて・よこに はさんだら とれる！</p></div>
    <div className="hasamiRule"><span className="hasamiExample">▦</span><p>はしの こまを すきまなく かこんでも とれるよ。</p></div>
    <details><summary>おとなの方へ・くわしいルール</summary><p>標準は9×9、歩・と各9枚。縦横の連続した相手駒を挟むか、盤端で逃げ道なく囲むと取れます。斜め、飛び越え、直接取る、取った駒の再使用は不可。自ら挟まれる場所へ移動しても取られません。先に5枚を取るか、自分の手番に3枚差が残れば勝ちです。</p><p>ミニは独自の簡易版（5×5、各5枚、先に2枚取れば勝ち）。進行不能は負け、同一局面・手番4回または120手連続で捕獲なしは引き分けとするアプリ独自ルールです。</p><a href="https://www.shogi.or.jp/knowledge/hasami_shogi/" target="_blank" rel="noreferrer">日本将棋連盟のルール</a></details>
   </section>
  </div>
  {setup&&<div className="hasamiOverlay"><section className="hasamiSetup" role="dialog" aria-modal="true" aria-label="たいきょくのせってい">
   <h2>どうやって あそぶ？</h2>
   <fieldset><legend>おおきさ</legend><div className="hasamiOptions"><button aria-pressed={settings.variant==="mini"} onClick={()=>setSettings({...settings,variant:"mini"})}>ミニ 5×5<small>2まいで かち</small></button><button aria-pressed={settings.variant==="standard"} onClick={()=>setSettings({...settings,variant:"standard"})}>ふつう 9×9<small>5まい・3まい差</small></button></div></fieldset>
   <fieldset><legend>あいて</legend><div className="hasamiOptions"><button aria-pressed={settings.opponent==="cpu"} onClick={()=>setSettings({...settings,opponent:"cpu"})}>ポン太と</button><button aria-pressed={settings.opponent==="human"} onClick={()=>setSettings({...settings,opponent:"human"})}>ふたりで</button></div></fieldset>
   {settings.opponent==="cpu"&&<fieldset><legend>つよさ</legend><div className="hasamiOptions"><button aria-pressed={settings.difficulty==="gentle"} onClick={()=>setSettings({...settings,difficulty:"gentle"})}>やさしい</button><button aria-pressed={settings.difficulty==="normal"} onClick={()=>setSettings({...settings,difficulty:"normal"})}>ふつう</button></div></fieldset>}
   {save.moves.length>0&&<p>はじめると、いまのはさみしょうぎだけ やりなおすよ。</p>}
   <button className="hasamiPrimary" onClick={begin}>はじめる！</button><button className="dojoBtn" onClick={()=>setSetup(false)}>もどる</button>
  </section></div>}
 </main>;
}
