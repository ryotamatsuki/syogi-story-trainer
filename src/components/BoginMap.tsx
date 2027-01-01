import { BoginLineId, boginLine, boginMoves } from "../domain/bogin";
import { boginMap, MapNode, mapDrills, drillsOnLine } from "../domain/boginMap";
import { chapterDrills, ChapterProgress } from "../domain/boginChapter";
import { DojoProgress, modelTasks, replayUsi } from "../domain/dojo";
import { describeMove,parseUsiMove } from "../domain/shogi";
import "./boginMap.css";

export function mapMove(line:BoginLineId,index:number) {
  const move=boginLine(line).plies[index];
  return (index%2?"△":"▲")+describeMove(replayUsi(boginMoves(line,index)),parseUsiMove(move.usi));
}
export function BoginMapOverview({onWatch,onMap}:{onWatch:(id:BoginLineId,cursor:number)=>void;onMap:()=>void}) {
  return <section className="dojoCard boginMapOverview" aria-label="定跡の全体像">
    <h2>共通の駒組みから9つの展開へ</h2>
    <button className="dojoBtn" onClick={()=>onWatch(boginMap.line,boginMap.depth)}>1〜{boginMap.depth}手目 · 共通の駒組み</button>
    <div className="boginMapOverviewBranches">{boginMap.children.map(n=><button className="dojoBtn" key={n.id} onClick={()=>onWatch(n.line,n.from+1)}><strong>{mapMove(n.line,n.from)}</strong><small>{n.routes.length}ルートへ · {boginLine(n.line).title} など</small></button>)}</div>
    <button className="dojoBtn primary" onClick={onMap}>定跡分岐マップ（9ルート）</button>
  </section>;
}
export function RouteCoverage({id,progress}:{id:BoginLineId;progress:DojoProgress}) {
  const tasks=modelTasks.filter(t=>t.id.startsWith("bogin:model:"+id+":"));
  const count=tasks.filter(t=>(progress.recall[t.id]?.independent??0)>0).length;
  return <div className="boginCoverage"><span>自力で正答 {count}/{tasks.length}手</span><progress max={tasks.length||1} value={count} aria-label={boginLine(id).title+"の自力正答"}/></div>;
}
type Props={progress:DojoProgress;chapter:ChapterProgress;onWatch:(id:BoginLineId,cursor:number)=>void;onPractice:(id:BoginLineId)=>void;onDrill:(id:string)=>void;completed:BoginLineId[]};
export function BoginRouteMap({progress,chapter,onWatch,onPractice,onDrill,completed}:Props) {
  function node(n:MapNode,root=false) {
    const first=n.from<n.depth?mapMove(n.line,n.from):"初期局面";
    return <li key={n.id} className="boginMapNode" data-depth={n.depth}>
      <div className="boginMapSegment">
        <div><strong>{root?"共通の駒組み":(n.from+1)+"手目 "+first}</strong><small>{n.from===n.depth?n.depth+"手":(n.from+1)+"〜"+n.depth+"手"} · {n.routes.length}ルート</small></div>
        <button className="dojoBtn" onClick={()=>onWatch(n.line,n.depth)} aria-label={n.depth+"手目の局面を見る "+boginLine(n.line).title}>盤を見る</button>
      </div>
      {n.ends.map(id=><article key={id} className="dojoCard boginBranch boginMapEndpoint" data-route={id}>
        <small>{id==="breakthrough"?"基本の成功例":completed.includes(id)?"稽古済み":"変化の見本"}</small><h2>{boginLine(id).title}</h2>
        <p>{boginLine(id).summary}</p><RouteCoverage id={id} progress={progress}/>
        <div className="dojoSwitch"><button onClick={()=>onWatch(id,0)}>手順を見る</button><button onClick={()=>onPractice(id)}>{completed.includes(id)?"もう一度":"分岐を指す"}</button></div>
        <button className="dojoBtn" onClick={()=>onWatch(id,boginLine(id).plies.length)}>終点の局面・実戦へ</button>
        <small>関連課題 {drillsOnLine(id).filter(x=>chapter.drills[x.id]?.solved).length}/{drillsOnLine(id).length}題クリア</small>
      </article>)}
      {n.children.length>1&&<div className="boginMapForkLabel">{n.depth+1}手目で {n.children.length}通りに分岐</div>}
      {n.children.length>0&&<ul className="boginMapChildren">{n.children.map(c=>node(c))}</ul>}
    </li>;
  }
  return <section className="dojoCard boginRouteMap" aria-label="定跡分岐マップ">
    <div className="boginMapIntro"><h2>定跡分岐マップ</h2><p>共通の手順は一度だけ表示。枝を選ぶと、その局面から見直せます。</p><small>9ルート · 教材の例であり、唯一の正解ではありません。</small></div>
    <details className="boginMapIndex"><summary>9ルートから直接選ぶ</summary>
      {boginMap.children.map(n=><div key={n.id}><strong>{mapMove(n.line,n.from)}からの展開</strong><div className="boginDrillList">{n.routes.map(id=><button key={id} className="dojoBtn" onClick={()=>onWatch(id,0)}>{boginLine(id).title}</button>)}</div></div>)}
    </details>
    <ul className="boginMapRoot">{node(boginMap,true)}</ul>
    <BoginDrillLinks chapter={chapter} onDrill={onDrill}/>
  </section>;
}
export function BoginDrillLinks({chapter,onDrill,line}:{chapter:ChapterProgress;onDrill:(id:string)=>void;line?:BoginLineId}) {
  const links=line?drillsOnLine(line):mapDrills;
  return <section className="boginLinkedDrills" aria-label={line?"関連する個別課題":"13課題一覧"}>
    <h2>{line?"関連する個別課題":"13課題の稽古"}</h2>
    <p>クリア済みは再挑戦。未クリアの予習では初回記録を変更しません。</p>
    <div className="boginDrillList">{links.map(link=>{
      const d=chapterDrills.find(x=>x.id===link.id)!;
      const solved=!!chapter.drills[d.id]?.solved;
      return <button key={d.id} className="dojoBtn" onClick={()=>onDrill(d.id)}><span>{d.name}</span><small>{solved?"クリア済み · 再挑戦":"未クリア · 予習"} · {link.exact?link.depth+"手目までの局面":"関連する応用局面（"+link.cursor+"手目まで共通）"}</small></button>;
    })}</div>
  </section>;
}
export function BoginForkCompare({fork,line,display,onWatch}:{fork:MapNode;line:BoginLineId;display:number;onWatch:(id:BoginLineId,cursor:number)=>void}) {
  return <section className="dojoCard boginCompare" aria-label="分岐点の比較">
    <div className="boginCompareHeader"><div><h2>{fork.depth+1}手目の分岐</h2><small>{fork.depth}手目まで同じ局面</small></div>
    <button className="dojoBtn" onClick={()=>onWatch(line,fork.depth)}>分岐前へ戻る</button></div>
    {display!==fork.depth&&<p>同じ局面から違う一手を選び、盤面で比べよう。</p>}
    <div className="boginCompareGrid">{fork.children.map(c=>{
      const id=c.routes.includes(line)?line:c.line;
      const ply=boginLine(id).plies[fork.depth];
      return <button key={c.id} className="dojoBtn" aria-pressed={c.routes.includes(line)&&display>fork.depth} onClick={()=>onWatch(id,fork.depth+1)}><strong>{mapMove(id,fork.depth)}</strong><small>{ply.note}</small><span>{c.routes.length}ルート · この一手を見る</span></button>;
    })}</div>
  </section>;
}
