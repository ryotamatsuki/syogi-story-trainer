# 第一章「棒銀の里」RC2.1の証拠

2027年1月1日 JST。ここにある数値は開発中に取得したもの。ログの時刻はUTC、時間は特記しない限りms。個人別の試遊票、非公開のA/B問題と解答、査読者の作業記録はこの場所に置かない。

[QA報告](../../QA_REPORT.md) ・ [判定表](../../QUALITY_SCORE.md) ・ [配布と候補更新](../../RELEASE_NOTES.md) ・ [PR #2](https://github.com/ryotamatsuki/syogi-story-trainer/pull/2)

## 版と環境

|対象|識別|内容|
|---|---|---|
|公開版|[27d2e85](https://github.com/ryotamatsuki/syogi-story-trainer/tree/27d2e852d37e946dd34ce739948cc1c09f54d5ea)|[サイトの初回記録](published-entry.jsonl)、[旧ログ再集計](baseline-r3.json)、[比較ビルド](control-manifest.json)|
|測定条件の固定|[3db5cab](https://github.com/ryotamatsuki/syogi-story-trainer/commit/3db5cab)|[登録条件](../../RC2_PREREGISTRATION.md)、[棋風](profiles-fixed.json)、[対局](matches-fixed.json)、[指導](coach-fixed.json)|
|対戦本測定|[530dcc0](https://github.com/ryotamatsuki/syogi-story-trainer/commit/530dcc02cec6f6add31f41ac6884ff94cfb6cfe0)|[ソース照合](engine/source-lock.json)、[棋風の環境](engine/profiles-test-env.json)、[対局の環境](engine/matches-env.json)。候補で履歴再生済み。|
|試遊候補|[4c13cab](https://github.com/ryotamatsuki/syogi-story-trainer/tree/4c13cab13c135de84974e9147a49b948fafa4eaf)|[固定CI](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216)、[成果物25ファイルの照合とCI画面の確認](ci-artifacts.json)、[ローカルビルド](browser/build-manifest.json)。本体SHA-256 `f37798534f1fcd94cbb91fbfa27c8d82478ca2c61b917f37685403eaa6dde68c`。|

開発用はWindows NT 10.0.26300、Core i7-8550U、Edge 159.0.4402.78、Node 22.17.0、Python 3.12。WebKitはWindows版26.4。CIはUbuntu 24.04上のChromium。詳細な方法と分母は [QA報告](../../QA_REPORT.md) の各表を参照。

## 比較画像と実際の経路

|幅|地図|突破|試験|見送り|実戦|感想戦|修了|
|---|---|---|---|---|---|---|---|
|公開390|[地図](published-390-map.jpg)|—|—|—|[実戦](published-390-trial.jpg)|[感想戦](published-390-review.jpg)|[修了](published-390-ending.jpg)|
|候補375|[地図](browser/after-375-map.jpg)|[突破](browser/after-375-breakthrough.jpg)|[試験](browser/after-375-exam.jpg)|[見送り](browser/after-375-exam-wait.jpg)|[実戦](browser/after-375-trial.jpg)|[感想戦](browser/after-375-review.jpg)|[修了](browser/after-375-ending.jpg)|
|候補390|[地図](browser/after-390-map.jpg)|[突破](browser/after-390-breakthrough.jpg)|[試験](browser/after-390-exam.jpg)|[見送り](browser/after-390-exam-wait.jpg)|[実戦](browser/after-390-trial.jpg)|[感想戦](browser/after-390-review.jpg)|[修了](browser/after-390-ending.jpg)|
|候補430|[地図](browser/after-430-map.jpg)|[突破](browser/after-430-breakthrough.jpg)|[試験](browser/after-430-exam.jpg)|[見送り](browser/after-430-exam-wait.jpg)|[実戦](browser/after-430-trial.jpg)|[感想戦](browser/after-430-review.jpg)|[修了](browser/after-430-ending.jpg)|
|候補768|[地図](browser/after-768-map.jpg)|[突破](browser/after-768-breakthrough.jpg)|[試験](browser/after-768-exam.jpg)|[見送り](browser/after-768-exam-wait.jpg)|[実戦](browser/after-768-trial.jpg)|[感想戦](browser/after-768-review.jpg)|[修了](browser/after-768-ending.jpg)|
|候補1440|[地図](browser/after-1440-map.jpg)|[突破](browser/after-1440-breakthrough.jpg)|[試験](browser/after-1440-exam.jpg)|[見送り](browser/after-1440-exam-wait.jpg)|[実戦](browser/after-1440-trial.jpg)|[感想戦](browser/after-1440-review.jpg)|[修了](browser/after-1440-ending.jpg)|

- [12スイートの結果](browser/smokes.json)、[最初の一手と累積操作](../../GAMEPLAY_REVIEW.md)、[実戦技能](browser/trial-skills-430.jpg)、[関連稽古からの復帰](browser/review-resumed-390.jpg)、[再戦](browser/retry-390.jpg)、[端末幅・拡大](browser/layout-samples.json)。
- [駒打ち](browser/pc-drop.jpg) → [成り](browser/pc-promotion.jpg) → [自然終局](browser/pc-natural-end.jpg)。[中断復帰](browser/pc-continued.jpg)、[投了後](browser/pc-resignation-review.jpg)、[31手の棋譜](browser/pc-natural-game.json)。
- 公開版と候補の比較は [1440](timing/timing-1440.json) と [390](timing/timing-390.json) 各80行。配布用ZIPは [Edge](browser/distribution-edge-1440.json) と [WebKit](browser/distribution-webkit-390.json) 各60値。[起動遅延・失敗・復旧](browser/operator.json) は別枠。

## 対戦・教材・判定

- [棋風と難度の定義・再現](../../OPPONENT_BENCHMARK.md)。[40局面](engine/profiles-test.jsonl)、[144局](engine/matches.jsonl)、[長考](engine/stress.jsonl)、[2手限定の確認](engine/pair.jsonl)、[追加検査集計](engine/sensitivity-summary.json)。調整16題や探索条件の変更前の結果は合算しない。
- [棋譜](teaching/bogin-records.json)、[全合法手](teaching/legal-summary.json)、[教材38題](teaching/bogin-chapter-ledger.json)、[旧原案](teaching/bogin-bank-audit.json)、[非公開問題の集計](teaching/bogin-forms-manifest.json)、[類似性](teaching/judgments-all.json)、[盤図確認](teaching/diagram-check.json)、[指導分類](teaching/coach-results.json)、[盤上の主張の検証](teaching/bogin-observations.json)。
- [査読](review-summary.json)、[実機](device-summary.json)、[参加者](playtest-summary.json)、[総合](acceptance.json) は未記入時の参照値。後日の独立判定をこのファイルに混ぜない。
- [旧候補](previous/ci-artifacts.json)、[初回の調整](engine/before-interval/tune-first/tune-v1-env.json)、[探索間隔変更前](engine/before-interval/matches-summary.json) は経緯を残すための資料で、現行候補の受入値から除外する。
