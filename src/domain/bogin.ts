// Original instructional examples, not a professional game or forced best line.
// Every ply is independently checked against the application's legal generator.
export type BoginLineId = "breakthrough" | "bishop" | "counter" | "block";
export type BoginPhase = "準備" | "銀の進出" | "仕掛け" | "突破" | "受け・再判断";
export interface BoginPly { usi:string; note:string; goal:string; phase:BoginPhase; }
export interface BoginLine { id:BoginLineId; title:string; fork:number; summary:string; takeaway:string; plies:BoginPly[]; }
const ply=(usi:string,phase:BoginPhase,note:string,goal=""):BoginPly=>({usi,phase,note,goal});
const common=[
  ply("2g2f","準備","2筋の歩を伸ばし、飛車が働く道を準備する。","飛車先の歩を進めよう。"),
  ply("8c8d","準備","後手も飛車先を伸ばす。相手にも攻めがある。"),
  ply("2f2e","準備","2筋に攻めを集中する。","飛車先をさらに伸ばそう。"),
  ply("8d8e","準備","後手も8筋を伸ばす。"),
  ply("6i7h","準備","7八金で8筋周辺を補強する。攻撃だけに集中しない。","相手の飛車先に備えよう。"),
  ply("4a3b","準備","後手も金で2三を守る。"),
  ply("3i3h","銀の進出","右銀を3八へ。飛車だけでは足りない攻めの利きを増やす。","右銀を活用する準備をしよう。"),
  ply("7a7b","銀の進出","後手は左からの反撃に備える。"),
  ply("3h2g","銀の進出","銀を飛車先へ移す。","銀を飛車先へ寄せよう。"),
  ply("3c3d","銀の進出","後手の角道が開く。2筋の受けが間に合うか確認する。"),
  ply("2g2f","銀の進出","右銀を前進。次は1五から2四への利きを作りたい。","銀をもう一歩進めよう。")
];
const breakthrough: BoginLine={id:"breakthrough",title:"基本：銀と飛車で突破",fork:0,summary:"受けが遅れた相手に、銀を前線へ出して2筋を突破する見本。",takeaway:"銀を使って道を開け、飛車を成り込む。相手が正しく受ければ同じ攻めは通らない。",plies:[
  ...common,
  ply("5a4b","銀の進出","この例では後手が玉を移し、3三角による受けを見送った。"),
  ply("2f1e","銀の進出","1五銀が2四を斜めに狙う。歩を交換したら銀で取れる。","2四を銀で狙える位置へ進もう。"),
  ply("6a5b","仕掛け","後手は金を寄せた。2四の受けを優先しなかった練習例。"),
  ply("2e2d","仕掛け","飛車先の歩をぶつける。銀と飛車が2四に利いている。","攻撃地点に利きが集まった。歩をぶつけよう。"),
  ply("2c2d","仕掛け","後手が歩を取る。銀で取り返すと前線に出られる。"),
  ply("1e2d","仕掛け","銀で歩を取る。銀が2三を攻め、飛車が後ろから支える。","前線の歩を攻め駒で取ろう。"),
  ply("P*2c","突破","後手の2三歩打。この受けは例の局面では突破を許す。"),
  ply("2d2c+","突破","銀を成り込む。不成でもこの筋は成立するが、この見本では成る。金に取られても飛車の道が開く。","銀を使って飛車の道を開けよう。"),
  ply("3b2c","突破","後手の金が成銀を取る。飛車で金を取り返せる。"),
  ply("2h2c+","突破","飛車が金を取り龍になる。銀と金を交換し、敵陣に龍ができた。","開いた飛車の道を使って突破しよう。"),
  ply("8e8f","突破","後手が8筋を仕掛ける。龍ができても自陣の反撃には対応が必要。")
]};
const bishop:BoginLine={id:"bishop",title:"変化：角で受けられたら",fork:12,summary:"後手が3三角で2四を守る。無理に仕掛けず、角交換後の別の中盤へ移る例。",takeaway:"角が2四に利いていると本筋の仕掛けは別の結果になる。盤面を見て作戦を見直そう。",plies:[
  ...common,ply("2b3c","受け・再判断","後手の角が2四にも利く。基本成功例とは守りが違う。"),
  ply("7g7f","受け・再判断","角道を開ける別の方針。ここでは角交換を許す選択を試す。","攻めを急がず、角の働きも準備しよう。"),
  ply("3c8h+","受け・再判断","後手が角を交換する。この応手は練習例で、唯一の応手ではない。"),
  ply("7i8h","受け・再判断","左銀で馬を取り返す。持駒の角があるので打ち込みにも注意。","取られた角を取り返そう。"),
  ply("3a2b","受け・再判断","後手が銀を2二に寄せる。角を持ち合った別の中盤へ。")
]};
const counter:BoginLine={id:"counter",title:"変化：相手が先に反撃",fork:14,summary:"1五銀まで進んだところで後手が8筋の歩をぶつける。攻めと受けの優先順位を考える。",takeaway:"自分の攻めだけを見ない。8筋を受けてから2筋の作戦を再判断する。",plies:[
  ...common,...breakthrough.plies.slice(11,13),
  ply("8e8f","受け・再判断","後手は金を寄せず、8筋で先に仕掛けた。"),
  ply("8g8f","受け・再判断","相手の歩を取る。攻めの予定をいったん止める。","8筋の仕掛けに応じよう。"),
  ply("8b8f","受け・再判断","後手の飛車が8六へ。"),
  ply("P*8g","受け・再判断","8七に持ち歩を打って飛車の侵入を止める。","持ち歩を使って自陣を守ろう。"),
  ply("8f8b","受け・再判断","後手は飛車を戻す。2筋の攻めを再評価できる局面。")
]};
const block:BoginLine={id:"block",title:"変化：歩で飛車を止められたら",fork:18,summary:"2四銀に対して2三歩でなく2六歩。飛車と銀の連携が遮られる。",takeaway:"同じ2四銀の形でも、2六歩で飛車の利きが遮られる。攻めの前に遮断と相手の反撃を確認する。",plies:[
  ...breakthrough.plies.slice(0,17),
  ply("P*2f","受け・再判断","後手が2六に歩を打つ。飛車の通り道を遮る、成功例とは異なる受け。"),
  ply("2h2f","受け・再判断","飛車で遮断の歩を取る。ここでは連携を回復する手を試す。","飛車の道を遮る歩を除こう。"),
  ply("8e8f","受け・再判断","後手が8筋を仕掛ける。自陣も見よう。"),
  ply("8g8f","受け・再判断","8筋の歩を取り、反撃に対応する。","相手の攻めを受けよう。"),
  ply("2b4d","受け・再判断","後手の4四角が2六の飛車に利く。"),
  ply("2f2h","受け・再判断","飛車を引き、角の利きから逃れる。無理に突破を求めない。","角に狙われた飛車を安全な位置へ戻そう。"),
  ply("8b8f","受け・再判断","後手の飛車が8六へ。引き続き自陣を守る判断が必要。")
]};
export const boginLines: BoginLine[]=[breakthrough,bishop,counter,block];
export const boginLine=(id:BoginLineId)=>boginLines.find(l=>l.id===id)!;
export const boginMoves=(id:BoginLineId,cursor?:number)=>boginLine(id).plies.slice(0,cursor??boginLine(id).plies.length).map(p=>p.usi);
export const boginTaskId=(id:BoginLineId,cursor:number)=>"bogin:model:"+id+":"+cursor;
export const boginMilestones=[{title:"準備",cursor:6},{title:"銀の進出",cursor:14},{title:"仕掛け",cursor:18},{title:"突破",cursor:21}];
export const BOGIN_STARTS=[{id:"before" as const,label:"仕掛け直前（おすすめ）",line:"breakthrough" as const,cursor:14},{id:"after" as const,label:"突破後の中盤",line:"breakthrough" as const,cursor:22},{id:"bishop" as const,label:"角で受けられた局面",line:"bishop" as const,cursor:12},{id:"counter" as const,label:"相手の反撃を受けた後",line:"counter" as const,cursor:18},{id:"block" as const,label:"飛車を歩で止められた局面",line:"block" as const,cursor:18}];
export type BoginStart=typeof BOGIN_STARTS[number]["id"];
export const boginStart=(id:BoginStart)=>{const s=BOGIN_STARTS.find(x=>x.id===id)!;return boginMoves(s.line,s.cursor);};
