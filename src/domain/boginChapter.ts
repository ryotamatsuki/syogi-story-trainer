import { boginMoves } from "./bogin";
import { Mastery, rankStatus, restoreMastery } from "./boginMastery";
import { applyMove, GameState, generateLegalMoves, getPiece, Move, moveToUsi, parseUsiMove, usiToSquare } from "./shogi";

export const chapterKey = "syogi-story-trainer.bogin-chapter-v1";
export const strategies = ["攻める", "受ける", "待つ"] as const;
type Strategy = typeof strategies[number];
type Drill = {
  id: string;
  name: string;
  scene: number;
  moves: string[];
  goal: string;
  answers: readonly string[];
  hints: [string, string];
  lesson: string;
  lessonByAnswer?: Record<string,string>;
  strategy?: Strategy;
  reply?: string;
  counterexample?: { move: string; reply: string; explanation: string };
};

export const examPrompt = "盤面を見て、今の方針と最初の一手を選ぼう。";

export const chapterScenes = ["里の門", "飛車と銀", "銀の突破", "相手の応手", "攻めか待ちか", "応用試験", "道場主", "修了"] as const;
const at = boginMoves;
export const chapterDrills: Drill[] = [
  {id:"gate",name:"里の門をたたく",scene:0,moves:[],goal:"飛車の前の歩を一つ進めよう。",answers:["2g2f"],hints:["飛車と同じ筋を探そう。","右から2列目の歩だ。"],reply:"8c8d",lesson:"飛車先の歩が進むと、後ろの飛車が使えるマスが増える。"},
  {id:"silver",name:"飛車と銀の連携",scene:1,moves:at("breakthrough",12),goal:"手本の矢印を見て、銀を2四に利かせよう。",answers:["2f1e"],hints:["2四へ斜めに利く位置を探そう。","2六の銀を使おう。"],reply:"6a5b",lesson:"1五の銀が2四に利く。歩を交換すれば、飛車も2筋を通せる。"},
  {id:"push",name:"歩をぶつける",scene:2,moves:at("breakthrough",14),goal:"飛車と銀の利きを使い、2筋で歩の交換を始めよう。",answers:["2e2d"],hints:["銀が斜めに利く場所を見よう。","飛車先の2五の歩を使おう。"],reply:"2c2d",lesson:"相手が歩を取ると銀で取り返せる。"},
  {id:"take",name:"前線へ出る",scene:2,moves:at("breakthrough",16),goal:"飛車を後ろに残し、前線の歩を取ろう。",answers:["1e2d"],hints:["後ろから支える駒を残そう。","1五の銀が2四へ進める。"],reply:"P*2c",lesson:"飛車に支えられた銀が2三を狙う。"},
  {id:"open",name:"飛車の道を開く",scene:2,moves:at("breakthrough",18),goal:"銀で歩を取り、飛車が進める道を開こう。",answers:["2d2c+","2d2c"],hints:["銀の前にある歩に注目。","2三の歩を銀で取ろう。"],reply:"3b2c",lesson:"成・不成どちらでも、この応手なら飛車の通り道が開く。"},
  {id:"dragon",name:"敵陣へ突破",scene:2,moves:at("breakthrough",20),goal:"金を取り、飛車を龍に成ろう。",answers:["2h2c+"],hints:["2筋には銀が開けた通り道がある。","相手の金がいる2三へ。"],reply:"8e8f",lesson:"銀と金の交換から龍を作れた。後手の8筋の仕掛けは残っている。"},
  {id:"bishop",name:"角の守りが増えた",scene:3,moves:at("bishop",12),goal:"2四の守りを確認し、角を使う準備をしよう。",answers:["7g7f"],strategy:"待つ",hints:["2四を守る角を探そう。","7七の歩を動かすと自分の角道が開く。"],reply:"3c8h+",lesson:"2四には3三の角が利く。角交換になれば相手の角打ちにも備えよう。"},
  {id:"counter",name:"8筋の反撃",scene:3,moves:at("counter",14),goal:"相手が先にぶつけた歩に対応しよう。",answers:["8g8f"],strategy:"受ける",hints:["2筋と8筋のどちらが先に動いた？","8七の歩が8六の歩を取れる。"],reply:"8b8f",lesson:"相手が飛車で取り返したら、8七に持ち歩を打つ受けがある。"},
  {id:"block",name:"飛車の通り道",scene:4,moves:at("block",18),goal:"2三より手前に目を向け、飛車の利きを取り戻そう。",answers:["2h2f"],strategy:"待つ",hints:["2八の飛車と2四の銀の間を見よう。","2六の垂れ歩を取り除こう。"],reply:"8e8f",lesson:"銀の形が同じでも飛車が遮られれば攻めの条件は変わる。"},
  {id:"clear",name:"同じ銀、開いた道",scene:4,moves:at("breakthrough",18),goal:"今度は飛車の前が空いている。2三にいる歩へ対処しよう。",answers:["2d2c+","2d2c"],strategy:"攻める",hints:["前の局面と2六を比べよう。","2四の銀で2三の歩を取れる。"],reply:"3b2c",lesson:"2六が空いているので、銀を交換すれば飛車を通せる。"},
  {id:"exam-defend",name:"旅人の盤・一",scene:5,moves:[...at("counter",14),"8g8f","8b8f","P*8g","8f8d","9g9f","8d8g+"],goal:examPrompt,answers:["7h8g"],reply:"2b3c",strategy:"受ける",hints:["敵陣より先に、自陣に入った大駒を見よう。","7八の金が8七を守る。"],lesson:"金で侵入した龍を取れる。2筋を攻める前に、相手の即時の脅威を確認できた。"},
  {id:"exam-attack",name:"旅人の盤・二",scene:5,moves:[...at("block",18),"2h2f","9c9d","2d1c+","3b2c"],goal:examPrompt,answers:["2f2c+","2f2c","1c2c"],reply:"8e8f",strategy:"攻める",hints:["銀がいた2四は今どうなっている？","2三に利く1三の成銀と、2六の飛車を見よう。"],lesson:"銀が1三に移って飛車の道が開いた。成銀が横から支える2三で金を取れた。飛車が成れば斜め一升にも利く。",
    lessonByAnswer:{"1c2c":"成銀で金を取り、飛車が後ろから成銀を支えた。同じ地点に二枚が利いていたから、取る駒を選べた。"}},
  {id:"exam-wait",name:"旅人の盤・三",scene:5,moves:[...at("hold",22),"5i6h","3a2b"],goal:examPrompt,answers:["4i5h","4i5i"],strategy:"待つ",hints:["銀の進出先と、玉のそばの金を比べよう。","3四の歩が狙う3五を避け、6八の玉に4九の金を近づけよう。"],reply:"5a4b",lesson:"銀を急いで前に出さず、金を玉の隣に寄せる。相手も玉を寄せたところで、次の仕掛けを見直せる。",
    lessonByAnswer:{"4i5i":"5九の金は斜め前の6八に利く。玉の後ろから支え、銀の前進は見送れた。"},
    counterexample:{move:"3f3e",reply:"3d3e",explanation:"3五の銀を3四の歩で取られる。銀の行き先にある相手の利きを確認しよう。"}}
];

export type DrillRecord = {
  hint: number;
  maxHint: number;
  mistakes: number;
  attempted: boolean;
  strategy?: Strategy;
  solved?: string;
  solvedAt?: number;
  firstIndependent?: boolean;
};
export type ChapterReplay = {
  id: string;
  cursor: number;
  drills: Record<string, DrillRecord>;
  practice: boolean;
  review: boolean;
};
export type DrillReplay = { count: number; last: DrillRecord };
export const newChapterReplay = (id: string): ChapterReplay => ({id,cursor:0,drills:{},practice:false,review:false});
export const replayComplete = (replay: ChapterReplay) => chapterDrills.every(d=>replay.drills[d.id]?.solved) && replay.practice && replay.review;
export type ChapterProgress = {
  replay?: ChapterReplay;
  drillReplays?: Record<string, DrillReplay>;
  replayClears?: number;
  mastery?: Mastery;
  entry?: "first" | "experienced";
  version?: 2;
  legacyComplete?: boolean;
  cursor: number;
  drills: Record<string, DrillRecord>;
  practice: boolean;
  review: boolean;
  volume: number;
  ambience: number;
  reducedMotion: boolean;
  skipStory: boolean;
};
export const emptyDrill: DrillRecord = {hint:0,maxHint:0,mistakes:0,attempted:false};
export const emptyChapter: ChapterProgress = {cursor:0,drills:{},practice:false,review:false,volume:0,ambience:0,reducedMotion:false,skipStory:false};

function restoreCursor(cursor?: number) { return Number.isInteger(cursor) ? Math.max(0,Math.min(chapterDrills.length,cursor!)) : 0; }
function restoreDrills(raw?: Record<string, DrillRecord | undefined>): Record<string, DrillRecord> {
  const drills: Record<string, DrillRecord> = {};
  for (const drill of chapterDrills) {
    const item = raw?.[drill.id];
    if (!item || typeof item !== "object") continue;
    const solved = item.solved && drill.answers.includes(item.solved) ? item.solved : undefined;
    const hint = Number.isInteger(item.hint) ? Math.max(0, Math.min(3, item.hint)) : 0;
    drills[drill.id] = {
      hint,
      maxHint: Number.isInteger(item.maxHint) ? Math.max(hint, Math.min(3, item.maxHint)) : hint,
      mistakes: Number.isSafeInteger(item.mistakes) && item.mistakes > 0 ? item.mistakes : 0,
      attempted: item.attempted === true,
      strategy: item.strategy === drill.strategy ? item.strategy : undefined,
      solved,
      ...(solved && Number.isSafeInteger(item.solvedAt) && item.solvedAt! > 0 ? {solvedAt:item.solvedAt} : {}),
      firstIndependent: Boolean(solved && drill.id !== "silver" && item.firstIndependent === true && !item.maxHint && !hint && !item.mistakes)
    };
  }
  return drills;
}

export function restoreChapter(raw: unknown): ChapterProgress {
  if (!raw || typeof raw !== "object") return emptyChapter;
  const saved = raw as Partial<ChapterProgress>;
  const drills = restoreDrills(saved.drills);
  const replay = saved.replay;
  const drillReplays: Record<string, DrillReplay> = {};
  for (const drill of chapterDrills) {
    const item = saved.drillReplays?.[drill.id];
    const last = restoreDrills({[drill.id]:item?.last})[drill.id];
    if (item && Number.isSafeInteger(item.count) && item.count>0 && last?.solved) drillReplays[drill.id]={count:item.count,last};
  }
  return {
    ...(replay && typeof replay.id==="string" && replay.id.length>0 ? {replay:{id:replay.id,cursor:restoreCursor(replay.cursor),drills:restoreDrills(replay.drills),practice:replay.practice===true,review:replay.review===true}} : {}),
    ...(Object.keys(drillReplays).length ? {drillReplays} : {}),
    ...(Number.isSafeInteger(saved.replayClears) && saved.replayClears!>0 ? {replayClears:saved.replayClears} : {}),
    ...(saved.entry==="first"||saved.entry==="experienced"?{entry:saved.entry}:{}),
    ...(saved.mastery?{mastery:restoreMastery(saved.mastery)}:{}),
    ...(saved.version===2?{version:2 as const}:{}),
    ...((saved.legacyComplete===true || (saved.version!==2 && !drills["exam-wait"]?.solved)) &&
      saved.practice===true && saved.review===true && chapterDrills.every(d=>d.id==="exam-wait"||drills[d.id]?.solved)
      ? {legacyComplete:true} : {}),
    cursor: restoreCursor(saved.cursor),
    drills,
    practice: saved.practice === true,
    review: saved.review === true,
    volume: typeof saved.volume === "number" && Number.isFinite(saved.volume) ? Math.min(1,Math.max(0,saved.volume)) : 0,
    ambience: typeof saved.ambience === "number" && Number.isFinite(saved.ambience) ? Math.min(1,Math.max(0,saved.ambience)) : 0,
    reducedMotion: saved.reducedMotion === true,
    skipStory: saved.skipStory === true
  };
}

export function chapterResults(progress: ChapterProgress) {
  const solved = chapterDrills.filter(d => progress.drills[d.id]?.solved);
  // "clear" intentionally repeats the "open" board for comparison. Preserve
  // its historic record without counting the same decision twice.
  const assessed = chapterDrills.filter(d=>d.id!=="silver"&&d.id!=="clear");
  const independent = assessed.filter(d => progress.drills[d.id]?.solved && progress.drills[d.id].firstIndependent);
  const basic = chapterDrills.filter(d => d.scene <= 2 && d.id !== "silver");
  const basicIndependent = independent.filter(d => basic.includes(d)).length;
  // The original twelve drills still establish completion for existing saves.
  const complete = chapterDrills.every(d=>(d.id==="exam-wait"&&progress.legacyComplete)||progress.drills[d.id]?.solved) && progress.practice && progress.review;
  const basicFinished=basic.every(d=>progress.drills[d.id]?.solved);
  const baseTitle = basicFinished && basic.length>=5 && basicIndependent / basic.length >= .8 ? "銀" :
    progress.practice && chapterDrills.filter(d=>d.scene<=2).every(d=>progress.drills[d.id]?.solved) ? "銅" : null;
  return {
    solved, independent, assessed, review: assessed.filter(d => !progress.drills[d.id]?.firstIndependent),
    percent: complete ? 100 : Math.floor(100 * (solved.length + Number(progress.practice) + Number(progress.review)) / (chapterDrills.length + 2)),
    complete, basicIndependent, basicTotal:basic.length,
    title: complete && progress.mastery ? rankStatus(progress.mastery,baseTitle).title : baseTitle
  };
}

export function answerDrill(drill: Drill, previous: DrillRecord, move: Move, now=Date.now()): DrillRecord {
  if (previous.solved || (drill.strategy && previous.strategy !== drill.strategy)) return previous;
  const usi = moveToUsi(move);
  if (!drill.answers.includes(usi)) return {...previous,attempted:true,mistakes:previous.mistakes+1};
  return {...previous,attempted:true,solved:usi,solvedAt:now,firstIndependent:!previous.attempted && !previous.mistakes && !previous.maxHint && previous.hint === 0 && drill.id !== "silver"};
}

export function showReply(state: GameState, usi: string, reply?: string): GameState {
  const after = applyMove(state,parseUsiMove(usi));
  return reply ? applyMove(after,parseUsiMove(reply)) : after;
}

export function vulnerableMove(state: GameState, move: Move) {
  const after = applyMove(state,move);
  const piece = getPiece(after.board,move.to);
  if (!piece || !["R","B"].includes(piece.kind)) return undefined;
  return generateLegalMoves(after).find(reply => reply.from && reply.to.x === move.to.x && reply.to.y === move.to.y);
}

export function drillFocus(drill: Drill) {
  return usiToSquare(drill.answers[0].slice(2,4));
}
