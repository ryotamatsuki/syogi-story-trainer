import lessons from "../data/lessons.json";
import { ChapterProgress, chapterDrills, chapterKey, restoreChapter } from "./boginChapter";
import { beginnerBoginTopics, boginLines, boginTaskId } from "./bogin";
import {
  applyMove, describeMove, GameState, generateLegalMoves, initialState,
  Move, moveToUsi, parseUsiMove, toSfen, Color, pieceText, getPiece, squareLabel, isInCheck, otherColor
} from "./shogi";
import { readJson, writeJson } from "./progress";

export type CourseId = "bogin" | "shiken" | "mino" | "yagura";
export type PathKind = "basic" | "branch";
export interface DojoStep {
  goal: string;
  answer: string;
  opponent: string;
  explanation: string;
  hint: string;
}
export interface DojoPath {
  kind: PathKind;
  name: string;
  start: string[];
  steps: DojoStep[];
  context: string;
}
export interface Course {
  id: CourseId;
  title: string;
  chapter: string;
  objective: string;
  scene: string;
  lessonId: string;
  basic: DojoPath;
  branch: DojoPath;
}
const step = (answer: string, opponent: string, goal: string, explanation: string, hint: string): DojoStep =>
  ({ answer, opponent, goal, explanation, hint });
const goals: Record<string,string[]> = {
  bogin_intro: ["飛車先の攻めを準備しよう。","飛車先にさらに圧力をかけよう。","相手の飛車先の歩交換に備えよう。","右銀を攻めに参加させる準備をしよう。","銀を飛車先の近くへ進めよう。","銀をもう一歩前へ進めよう。"],
  shiken_bisha_intro: ["角の道を開けよう。","角交換を避けて駒組みをしよう。","飛車を四間飛車の位置へ動かそう。","相手の飛車先の交換を牽制しよう。","角を支える銀を配置しよう。"],
  mino_castle_intro: ["角の道を開けよう。","角交換を避けて駒組みをしよう。","飛車を四間飛車の位置へ動かそう。","相手の飛車先の交換を牽制しよう。","角を支える銀を配置しよう。","飛車と反対側へ玉を移し始めよう。","玉を右辺へ寄せよう。","美濃囲いの玉の位置に入ろう。","玉の横を銀で支えよう。","左金を玉の近くへ寄せよう。","玉の逃げ道になる端の空間を作ろう。"],
  yagura_intro: ["角の道を開けよう。","左銀を囲いに参加させよう。","角交換を避けよう。","中央を厚くして右銀を使う準備をしよう。","右銀を中央へ使える形にしよう。","右金を玉の近くへ集めよう。","左金で角頭を支えよう。","玉を金銀の近くへ寄せよう。"]
};
const basic = (lessonId: string): DojoPath => {
  const lesson = lessons.find(l => l.id === lessonId)!;
  // The existing beginner material contains both sides, not only the player's
  // first moves. These are learning lines, not a claim of unique optimal play.
  return {
    kind: "basic", name: "基本の型", start: [], context: lesson.parentNote,
    steps: lesson.steps.map((s,i) => step(
      s.answer, s.opponent, goals[lessonId]?.[i] ?? s.question, `${s.explain} ${s.opponentExplain}`,
      hintForMove(s.answer)
    ))
  };
};
function hintForMove(usi: string): string {
  const from = parseUsiMove(usi).from;
  return from ? "動かす駒の位置と、その駒が働く方向を確認しよう。" : "持ち駒を使う場所を考えよう。";
}
const prefix = (path: DojoPath, count: number) => [...path.start, ...path.steps.slice(0, count).flatMap(s => [s.answer,s.opponent])];
const bogin = basic("bogin_intro");
const shiken = basic("shiken_bisha_intro");
const mino = basic("mino_castle_intro");
const yagura = basic("yagura_intro");

export const courses: Course[] = [
  { id: "bogin", title: "相掛かり棒銀", chapter: "棒銀の里", objective: "飛車先を伸ばし、歩と銀を同じ筋で働かせる。",
    scene: "しのび丸と2筋を攻める稽古。急ぐだけではなく相手の攻めにも目を向けよう。", lessonId: "bogin_intro",
    basic: bogin, branch: { kind: "branch", name: "相手が角道を開けたら", start: ["2g2f","3c3d"],
      context: "後手は8四歩ではなく3四歩。相掛かりの型に固執せず、角と飛車の働き・相手の8筋の攻めを確認する別の練習局面です。",
      steps: [
        step("7g7f","8c8d","角の働きも準備しよう。","7六歩で自分の角道も開けた。後手は8四歩。","角の前の歩を見る。"),
        step("2f2e","8d8e","飛車先を一歩伸ばそう。","2五歩で2筋を攻める方針を保つ。後手も8五歩。","2筋の歩はすでに一つ進んでいる。"),
        step("8h7g","4a3b","相手の飛車先を受ける形を作ろう。","7七角は8六歩からの歩交換を牽制する。後手は3二金。","次に8六歩と来たとき角がどう働くか考える。")
      ] } },
  { id: "shiken", title: "四間飛車", chapter: "四間飛車の港", objective: "飛車を6筋へ振り、角・銀で8筋を守る。",
    scene: "ポン太と飛車を振る稽古。相手の飛車先の速さで駒組みの順番を変えよう。", lessonId: "shiken_bisha_intro",
    basic: shiken, branch: { kind: "branch", name: "後手が飛車先を急いだら", start: ["7g7f","8c8d","6g6f","8d8e"],
      context: "後手が8五歩を先に指した練習局面。飛車を振る前に8筋の受けを考える。",
      steps: [
        step("8h7g","3c3d","先に8筋の受けを作ろう。","7七角で8六歩による歩交換を牽制。後手が角道を開けた。","飛車先を受ける角を探す。"),
        step("2h6h","7a6b","飛車を振って作戦を続けよう。","6八飛で四間飛車の形。後手は6二銀。","6筋への横移動を考える。"),
        step("7i7h","5c5d","角を支える駒を置こう。","7八銀で7七角を支える。後手は中央の歩を進めた。","左銀を活用する。")
      ] } },
  { id: "mino", title: "美濃囲い", chapter: "美濃の城", objective: "飛車と反対側へ玉を寄せ、金銀で守る。",
    scene: "ポン太と城を築く稽古。端の動きにも目を向けよう。", lessonId: "mino_castle_intro",
    basic: { ...mino, start: prefix(mino,5), steps: mino.steps.slice(5), context: "四間飛車の基本形から玉を囲う六手を練習します。" },
    branch: { kind: "branch", name: "後手が端歩を突いたら", start: [...prefix(mino,5),"5i4h","1c1d"],
      context: "後手が玉側の端歩を早く突いた局面。ここでは端歩を受けてから囲いを続ける練習。端歩のタイミングは実戦状況による。",
      steps: [
        step("1g1f","5a4b","玉の行く側の端歩を受けよう。","1六歩で端の空間を確保した。後手は玉を寄せた。","1筋の歩に注目。"),
        step("4h3h","4b3b","玉を飛車と反対側へ。","3八玉で右側の囲いへ寄った。","玉を一つ右に。"),
        step("3h2h","6a5b","美濃囲いの玉の位置へ入ろう。","2八玉。次は銀・金を配置しよう。","玉の隣の空きマスを確認。"),
        step("3i3h","6b5c","玉の横を銀で守ろう。","3八銀で玉の横に守り駒が入った。","右銀を上げる。"),
        step("6i5h","7c7d","金銀三枚で守りを整えよう。","5八金左で美濃囲いの基本形。","左金を玉に近づけよう。")
      ] } },
  { id: "yagura", title: "矢倉", chapter: "矢倉の城門", objective: "金銀を集めて、玉の周りに守りの土台を作る。",
    scene: "城門で金銀の配置を学ぶ。相手の角道によって駒組みの順を変えよう。", lessonId: "yagura_intro",
    basic: yagura, branch: { kind: "branch", name: "後手が先に角道を開けたら", start: ["7g7f","3c3d"],
      context: "後手が8四歩ではなく3四歩。先に角道を止めて持久戦を目指す練習分岐。",
      steps: [
        step("6g6f","8c8d","角交換を避ける準備をしよう。","6六歩で角道を閉じ、落ち着いた駒組みへ。","角の斜めの道に入る歩を探す。"),
        step("7i6h","7a6b","左銀を守りに参加させよう。","6八銀で7七銀への準備を作った。","左銀の前に空きマスがある。"),
        ...yagura.steps.slice(3)
      ] } }
];

export interface Task {
  id: string;
  courseId: CourseId | "personal";
  kind: PathKind | "personal";
  title: string;
  prefix: string[];
  answers: string[];
  goal: string;
  hint: string;
  explanation: string;
  opponent?: string;
  actual?: string;
  actualReply?: string;
}
export function replayUsi(moves: string[]): GameState {
  return moves.reduce((state, usi) => {
    const move=parseUsiMove(usi);
    if (state.result || moveToUsi(move)!==usi) throw new Error("終局後または不正な指し手です。");
    return applyMove(state,move);
  }, initialState());
}
export function pathTasks(course: Course, kind: PathKind): Task[] {
  const path = course[kind];
  return path.steps.map((s, index) => ({
    id: `${course.id}:${kind}:${index}`, courseId: course.id, kind, title: course.title,
    prefix: prefix(path,index), answers: [s.answer], goal: s.goal, hint: s.hint,
    explanation: s.explanation, opponent: s.opponent
  }));
}
export const modelTasks: Task[] = boginLines.flatMap(line=>line.plies.flatMap((ply,i)=>{
  if(i%2!==0||i<line.fork)return [];
  const opponent=line.plies[i+1];
  return [{id:boginTaskId(line.id,i),courseId:"bogin",kind:line.id==="breakthrough"?"basic":"branch",title:line.title,
    prefix:line.plies.slice(0,i).map(p=>p.usi),answers:[ply.usi],goal:ply.goal,
    explanation:ply.note+(opponent?" "+opponent.note:""),hint:hintForMove(ply.usi),opponent:opponent?.usi} satisfies Task];
}));
export const chapterReviewTasks: Task[] = chapterDrills.filter(drill => drill.scene < 5 && drill.id !== "silver" && drill.id !== "clear")
  .map(drill=>({id:`bogin:chapter:${drill.id}`,courseId:"bogin",kind:drill.scene<3?"basic":"branch",
    title:drill.name,prefix:drill.moves,answers:[...drill.answers],goal:drill.goal,
    hint:drill.hints[0],explanation:drill.lesson,opponent:drill.reply}));
export const tasks = [...courses.flatMap(course => [...pathTasks(course,"basic"), ...pathTasks(course,"branch")]),...modelTasks,...chapterReviewTasks];
export function courseEnd(course: Course, kind: PathKind): string[] {
  return prefix(course[kind], course[kind].steps.length);
}
export function legalAnswer(state: GameState, usi: string) {
  return generateLegalMoves(state).find(m => moveToUsi(m) === usi);
}
export function taskHint(task: Task, level: number): string {
  const position = replayUsi(task.prefix);
  if (level <= 1) return task.hint;
  const move = parseUsiMove(task.answers[0]);
  if (level === 2) {
    const piece = move.from && getPiece(position.board,move.from);
    return piece ? `${squareLabel(move.from!)}の${pieceText(piece)}を見よう。` : "持ち駒と空きマスを確認しよう。";
  }
  return `この課題の例：${describeMove(position,move)}。`;
}

export const DOJO_KEY = "syogi-story-trainer.dojo-v1";
export interface Recall { attempts: number; independent: number; assisted: number; mistakes: number; streak: number; due: number; }
export interface DojoProgress {
  version: 1;
  recall: Record<string, Recall>;
  guides: Partial<Record<CourseId, number>>;
  creditedGames?: string[];
  personal: Task[];
  daily: Record<string,string[]>;
}
export const emptyProgress = (): DojoProgress => ({ version: 1, recall:{}, guides:{}, personal:[], daily:{} });
export function creditGame(p:DojoProgress,course:CourseId,id:string):DojoProgress {
  const credits=Array.isArray(p.creditedGames)?p.creditedGames:[];
  if(credits.includes(id))return p;
  return {...p,creditedGames:[id,...credits].slice(0,100),guides:{...p.guides,[course]:(p.guides[course]??0)+1}};
}
export function restoreDojo(p: DojoProgress|null): DojoProgress {
  const restored=emptyProgress();
  if (p?.version!==1) return restored;
  const count=(n:unknown)=>typeof n==="number" && Number.isSafeInteger(n) && n>=0;
  restored.recall=Object.fromEntries(Object.entries(p.recall??{}).filter(([,r])=>r &&
    [r.attempts,r.independent,r.assisted,r.mistakes,r.streak,r.due].every(count)));
  for (const {id} of courses) if(count(p.guides?.[id])) restored.guides[id]=p.guides[id];
  restored.daily=Object.fromEntries(Object.entries(p.daily??{}).filter(([,ids])=>
    Array.isArray(ids)&&ids.every(id=>typeof id==="string")));
  if(Array.isArray(p.creditedGames))restored.creditedGames=p.creditedGames.filter(id=>typeof id==="string").slice(0,100);
  if(Array.isArray(p.personal))restored.personal=p.personal.filter(t=>t?.kind==="personal" &&
    [t.id,t.title,t.goal,t.hint,t.explanation].every(value=>typeof value==="string") &&
    Array.isArray(t.prefix) && Array.isArray(t.answers) && t.answers.length &&
    [...t.prefix,...t.answers].every(usi=>typeof usi==="string" && /^(?:[PLNSGBR]\*[1-9][a-i]|[1-9][a-i][1-9][a-i]\+?)$/.test(usi)));
  return restored;
}
export function loadDojo(): DojoProgress {
  const existing=restoreDojo(readJson<DojoProgress|null>(DOJO_KEY,null));
  // The notebook only reads drill results. Replaying every certified game
  // while advancing a single task would block the UI on mobile.
  const drills=readJson<Partial<ChapterProgress>|null>(chapterKey,null)?.drills;
  return enrollChapterReviews(existing,restoreChapter({drills}));
}
export function saveDojo(progress: DojoProgress) { writeJson(DOJO_KEY,progress); }
const day = 86400000;
export function recordAnswer(progress: DojoProgress, id: string, success: boolean, assisted: boolean, now = Date.now()): DojoProgress {
  const old = progress.recall[id] ?? { attempts:0, independent:0, assisted:0, mistakes:0, streak:0,due:0 };
  const independent = success && !assisted;
  const streak = independent ? old.streak + 1 : 0;
  const interval = [1,3,7,14][Math.min(Math.max(0,streak-1),3)];
  const item: Recall = { attempts: old.attempts+1, independent:old.independent+Number(independent),
    assisted:old.assisted+Number(success && assisted), mistakes:old.mistakes+Number(!success), streak,
    due: independent ? now+interval*day : now };
  return { ...progress, recall:{...progress.recall,[id]:item} };
}
export function enrollChapterReviews(progress: DojoProgress, chapter: ChapterProgress): DojoProgress {
  let next=progress;
  for (const task of chapterReviewTasks) {
    const drill=chapter.drills[task.id.slice("bogin:chapter:".length)];
    if (!drill?.solved || next.recall[task.id]) continue;
    next=recordAnswer(next,task.id,true,!drill.firstIndependent,drill.solvedAt??0);
  }
  return next;
}
export function pathDone(progress: DojoProgress, course: Course, kind:PathKind) {
  return pathTasks(course,kind).every(t => {const r=progress.recall[t.id];return Boolean(r && r.independent+r.assisted>0);});
}
export function chapterDone(p:DojoProgress, c:Course) {
  const old=pathDone(p,c,"basic") && pathDone(p,c,"branch");
  const answered = (task: Task) => (p.recall[task.id]?.independent ?? 0) + (p.recall[task.id]?.assisted ?? 0) > 0;
  const legacyIds = ["breakthrough", "bishop", "counter", "block"];
  const passedTopic = (id: string) => modelTasks.filter(task => task.id.startsWith(`bogin:model:${id}:`)).every(answered);
  const model = c.id === "bogin" &&
    (beginnerBoginTopics.every(topic => passedTopic(topic.id)) || legacyIds.every(passedTopic));
  return (old||model) && (p.guides[c.id] ?? 0)>0;
}
export function courseUnlocked(p:DojoProgress,index:number) { return courses.slice(0,index).every(c=>chapterDone(p,c)); }
export function dueTasks(p:DojoProgress, now=Date.now()) {
  return [...tasks,...p.personal].filter(t=>p.recall[t.id]?.due !== undefined && p.recall[t.id].due <= now)
    .sort((a,b)=>p.recall[a.id].due-p.recall[b.id].due);
}
export function dateKey(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
}
export function dailyTasks(key = dateKey()): Task[] {
  const hash = [...key].reduce((a,b)=>((a*31+b.charCodeAt(0))>>>0),0);
  // Three distinct chapters, at different points in each path.
  return Array.from({length:3},(_,i)=>{
    const course = courses[(hash+i)%courses.length];
    const list = course.id==="bogin"?modelTasks:pathTasks(course, ((hash>>>i)&1) ? "branch":"basic");
    return list[(hash+i*7)%list.length];
  });
}
export function markDaily(p:DojoProgress,id:string,key=dateKey()): DojoProgress {
  const today=p.daily[key]??[];
  return {...p,daily:{...p.daily,[key]:[...new Set([...today,id])]}};
}
// Factual, local review: the very next opponent move captured the piece
// just moved. Recommend examples that avoid that immediate capture, not an
// unsupported claim of optimality. For imported or handicap games skip if
// the standard-start replay cannot reconstruct the position.
export function personalTask(state:GameState,human:Color):Task|undefined {
  const records=state.history;
  if(records.length<2) return;
  const own=records[records.length-2], reply=records[records.length-1];
  if(own.color!==human || reply.color===human || !reply.captured ||
    own.move.to.x!==reply.move.to.x || own.move.to.y!==reply.move.to.y) return;
  try {
    const moves=records.map(r=>r.usi);
    if(toSfen(replayUsi(moves))!==toSfen(state)) return;
    const before= replayUsi(moves.slice(0,-2));
    const safe=generateLegalMoves(before).filter(m=>{
      if(moveToUsi(m)===own.usi) return false;
      const after=applyMove(before,m);
      return !generateLegalMoves(after).some(r=>r.to.x===m.to.x && r.to.y===m.to.y);
    });
    // Prefer useful moves: captures, promotions, then central moves.
    safe.sort((a,b)=>movePreference(before,b)-movePreference(before,a));
    if(!safe.length)return;
    const id="personal:"+moves.slice(0,-2).join(".")+":"+own.usi+":"+reply.usi;
    return { id,courseId:"personal",kind:"personal",title:"実戦からの復習",prefix:moves.slice(0,-2),answers:safe.map(moveToUsi),
      goal:`実戦の${own.label}の直後に${reply.label}で駒を取られました。動かす駒が次の一手で取られない手を探そう。`,
      hint:"動かした先に相手の駒の利きがあるか、駒を動かす前に見てみよう。",
      explanation:"この手なら動かした駒は相手の直後の合法手では取られません。ただし局面全体の最善や駒の犠牲の是非を判定したものではありません。",
      actual:own.usi,actualReply:reply.usi };
  } catch {return;}
}
function movePreference(state:GameState,m:Move) {
  return Number(Boolean(getPiece(state.board,m.to)))*100 + Number(Boolean(m.promote))*50 + 8-Math.abs(m.to.x-4)-Math.abs(m.to.y-4);
}
export function addPersonal(p:DojoProgress,task:Task):DojoProgress {
  if(p.personal.some(t=>t.id===task.id))return p;
  return {...p,personal:[task,...p.personal].slice(0,30)};
}
export function capturePersonalReview(state:GameState,human:Color) {
  const task=personalTask(state,human);if(!task)return;
  const p=loadDojo(),next=addPersonal(p,task);if(next!==p)saveDojo(next);
}

// Explain observable properties of a candidate, without claiming to know
// the engine's internal reasoning.
export function candidateFeatures(state:GameState, move:Move):string {
  const after=applyMove(state,move), target=getPiece(state.board,move.to);
  const piece=move.from?getPiece(state.board,move.from):null;
  const parts:string[]=[];
  if(target)parts.push(`${pieceText(target)}を取る手`);
  if(move.promote)parts.push("駒を成る手");
  if(isInCheck(after,otherColor(state.turn)))parts.push("王手になる手");
  if(piece?.kind==="K")parts.push("玉の位置を変える手");
  if(piece?.promoted)parts.push(`${pieceText(piece)}の利きを変える手`);
  else if(piece?.kind==="R")parts.push("飛車の利きを変える手");
  else if(piece?.kind==="S")parts.push("銀の利きを変える手");
  if(move.drop)parts.push("持ち駒を盤上に使う手");
  if(!parts.length)parts.push("駒の配置を変える手");
  const risk=!after.result&&generateLegalMoves(after).some(r=>r.to.x===move.to.x&&r.to.y===move.to.y);
  return `局面上の特徴：${parts.join("、")}。 ${risk?"動かした駒を相手が直後に取れるため、交換・犠牲の狙いも考えよう。":"動かした駒は相手の直後の合法手では取られない。ほかの駒の安全も確認しよう。"}`;
}
