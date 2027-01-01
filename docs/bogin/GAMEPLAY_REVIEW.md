# 棒銀の里　最初の一手から指し直しまで

2027-01-01 JST。公開版 [27d2e85](https://github.com/ryotamatsuki/syogi-story-trainer/commit/27d2e852d37e946dd34ce739948cc1c09f54d5ea) と [RC2.1 4c13cab](https://github.com/ryotamatsuki/syogi-story-trainer/commit/4c13cab13c135de84974e9147a49b948fafa4eaf)。Windows 10.0.26300、Edge 159.0.4402.78、Playwright、390px。経過時間はページの移動開始から。初期保存なし、両入口を個別に起動。操作数はクリック単位で、自動応手や画面切り替えを含めない。

|経路|手順・観察|記録|
|---|---|---|
|公開サイト|「里の門へ」と「会話を飛ばして盤へ」。各1回、初成功が2,239 / 878ms。ネットワークや順序が異なるので速度差の判定には使わない。|[通常](evidence/rc2/timing/flow-published-first.json)・[省略](evidence/rc2/timing/flow-published-experienced.json)|
|公開SHAの同条件ビルド|旧入口は新しい経験別分岐の比較用。最短操作数に差はない。|[通常](evidence/rc2/timing/flow-base-first.json)・[省略](evidence/rc2/timing/flow-base-experienced.json)|
|候補|「駒の動きから」「対局経験あり」。説明とヒントは任意。両方とも盤をすぐ触れる。|[初級](evidence/rc2/timing/flow-candidate-first.json)・[経験あり](evidence/rc2/timing/flow-candidate-experienced.json)|

初回盤1操作 → 初成功3 → 実戦開始52 → 短い実戦の終了62 → 感想戦63 → 別の手66 → 再挑戦67 → 最初の応手69。両版で同じ。全13題を進めるため、実戦前に各題の着手と次への操作が積み重なる。盤に至る強制会話や起動待ちによる停止は観測しなかった。説明を読んだときの迷い、手数による離脱、ヒントを使う場面は人による[観察票](PLAYTEST_RECORD.csv)で測る。[計時の反復と比較条件](QA_REPORT.md) は別記。

## 候補で追試したこと

- 攻める・受ける・待つの判断を稽古で使い、実戦の着手に沿った台詞と目標を読む。感想戦から該当の一題に進み、[元の棋譜と結果](evidence/rc2/browser/review-resumed-390.jpg) を復元し、[同テーマで再戦](evidence/rc2/browser/retry-390.jpg) する。分岐の手を本譜へ書き込まない。解析が失敗しても経路を残す。
- [修了画面](evidence/rc2/browser/after-390-ending.jpg) で初回独力と技能別の課題を分ける。次に試す一題、後日の復習、四間飛車の港への進路を確認。中断や再読み込みで前の実戦を消さない。後日復習は時計を進めた自動試験であり、自発再訪の実測件数は0人。
- 棒銀以外では基本・攻略・結果・感想戦・再挑戦の経路を点検。[四間飛車](evidence/rc2/browser/other-course-shiken.jpg)・[美濃囲い](evidence/rc2/browser/other-course-mino.jpg)・[矢倉](evidence/rc2/browser/other-course-yagura.jpg) の確認記録を保存した。対象は経路の不具合と既存画面の動きOFF。

[通しログ](evidence/rc2/browser/bogin-journey.txt) / [認定・旧保存](evidence/rc2/browser/bogin-levels.txt) / [起動遅延・失敗](evidence/rc2/browser/bogin-availability.txt) / [別端末で確認すること](DEVICE_TEST_CHECKLIST.md)

## 過去の章開発記録（PR #1 以前）

基準版 e7c6a46 を Windows Edge の新規保存で開始し、全13題、道場主戦、指し直し、修了、次章まで操作した。これは開発者の内部QA。外部参加者の評価は未取得。

| 重大度 | 改修前の問題 | 今回の対応 |
|---|---|---|
| P0 | 通しプレイ、実戦復帰、章修了に進行不能を再現せず | 同じ経路と回帰テストを維持 |
| P1 | 感想戦の助言が着手と関係なく、復習する題を自分で探す必要がある | 8筋の応手、同じ升での取り返し、それ以外で見る点を分け、理由付きの関連稽古へ移動。終了後は元の感想戦へ戻る |
| P2 | 成功・誤答・再挑戦でキャラクターの表情と台詞がほぼ同じ | ポン太の目的を巻物と次の港につなぎ、成功や詰まりに応じた台詞と表情を表示 |
| P2 | 棋風を選ぶ意味が対局前に伝わらない | 同じ選択画面でしのび丸が攻め・受け・総合の着眼点を一言伝える |
| P2 | 修了時の講評が一律で、次に直す点が見えにくい | 技能別の初回独力と、見送りの復習または四間飛車の港への短い講評を表示 |
| P3 | ボス登場と章修了が通常決定音と同じ。横向きで盤が縦方向に大きい | 非音楽の合成音を場面別に変更。短い横画面で章内の盤の幅を制限 |

音の長さと発火場所はコードで点検した。試聴、実機スリープ、動的ブラウザバーと弱回線の実機確認は未実施。[実機チェック](DEVICE_TEST_CHECKLIST.md)

Edgeのタッチコンテキストで844×390の横画面から歩を動かし、390×844へ戻して次の稽古へ進んだ。横画面の盤幅は234 CSS px。実機の回転やセーフエリアの結果には含めない。

競合調査に基づく採用原則は、将トレとChess.comの「対局後に次の学習を見せる」、Lichessの「局面と操作を主役にする」、Duolingo Chessの「短く段階的なフィードバック」。将棋ウォーズの演出例とぴよ将棋の段階支援は、盤を隠さない達成表示と任意のヒントに反映した。今回の比較は既存調査を使用し、Lichess以外の作品の新規実機試遊は行っていない。[競合調査](COMPETITOR_RESEARCH.md)
