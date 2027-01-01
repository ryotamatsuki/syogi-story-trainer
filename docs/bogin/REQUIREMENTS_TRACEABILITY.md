# 第一章「棒銀の里」要件と証拠

2027-01-01 JST。判定基準は [GAME_QUALITY_80_ROADMAP.md §6](../../GAME_QUALITY_80_ROADMAP.md)。公開版 [27d2e85](https://github.com/ryotamatsuki/syogi-story-trainer/commit/27d2e852d37e946dd34ce739948cc1c09f54d5ea) から [RC2.1](https://github.com/ryotamatsuki/syogi-story-trainer/commit/4c13cab13c135de84974e9147a49b948fafa4eaf) への対応を記す。後続の資料コミットは [PR #2](https://github.com/ryotamatsuki/syogi-story-trainer/pull/2) で管理。独立証拠の未取得項目は [採点表](QUALITY_SCORE.md) のまま保留とする。

## 開発段階と受入項目

|段階・依頼|対応項目・ゲート|実装や調査|再現できる証拠|残る確認|
|---|---|---|---|---|
|G0 基準・手配 §0,1|A〜H、全HG|main、[Pages](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53009664009)、PR #1、作業差分を確認。比較用に同じSHAのビルドを確保|[着手計画](RC2_PLAN.md)、[公開版操作](GAMEPLAY_REVIEW.md)、[旧ログ再集計](evidence/rc2/baseline-r3.json)、[既存の競合調査](COMPETITOR_RESEARCH.md)|人の対照操作と実機は未実施。既存の競合調査の範囲を超える新規実機比較なし|
|G1 初回 §2|A、B、HG3・5・7|[章の入口](../../src/components/BoginChapter.tsx)、[地図・任意会話](../../src/components/BoginPanel.tsx)、3段ヒント、技能と次の一題|[入口別記録](GAMEPLAY_REVIEW.md)、[公開版との速度比較](QA_REPORT.md)、[起動中の稽古](evidence/rc2/browser/availability.json)|初見での説明理解、初成功、次の発見|
|G2 教材 §4|B、D、HG1・2|[章](../../src/domain/boginChapter.ts)、[判断25題](../../src/data/bogin-challenges.json)、[台帳生成](../../scripts/audit-bogin-assessment.mjs)。同局面の反復は初回分母から除外|[出題・根拠・応手・別解](EXAM_REVIEW.md)、[公開台帳](evidence/rc2/teaching/bogin-chapter-ledger.json)、[非公開課題の設計](ASSESSMENT_BANK.md)|初見性、別解、難度、誘導の独立審査|
|G3 棋風と難度 §3|C、HG1・3・7|[探索と特徴](../../src/engine/boginOpponent.ts)、[難度](../../src/engine/boginDifficulty.ts)、[エンジン](../../src/engine/engineClient.ts)。同一深さと評価尺度、100cp上限、安全な標準復帰|[事前登録](RC2_PREREGISTRATION.md)、[最終40局面、144局と追加検査](OPPONENT_BENCHMARK.md)、[再生](../../scripts/replay-bogin-rc.mjs)|第三者の特徴判定、体感差・初級者との適合|
|G4 成長 §2,4|B、E、HG3・4・6|[認定条件](../../src/domain/boginMastery.ts)、[評価画面](../../src/components/BoginChallenges.tsx)、[保存](../../src/domain/progress.ts)。銀は基本5題、金は別5題と技能、皆伝は別10題と2局の技能・翌日以降の別10題。独力80%。上位題の独立承認を保留|[称号と移行](../../scripts/test-bogin-mastery.mjs)、[旧セーブ・25題・実USI技能](evidence/rc2/browser/bogin-levels.txt)、[稽古履歴](evidence/rc2/browser/ledger-390.jpg)|技能・認定の妥当性、別日に自発的に復帰できるか|
|G5 感想戦 §2,4|B、D、HG2・3・4|[着手の説明](../../src/domain/boginCoach.ts)、[短時間の解析](../../src/engine/engineReview.ts)、[関連稽古と本譜](../../src/components/BoginReview.tsx)、[他章](../../src/components/DojoPanel.tsx)|[固定36例](evidence/rc2/teaching/coach-results.json)、[盤上事実4,350件](evidence/rc2/teaching/bogin-observations.json)、[章・復帰](evidence/rc2/browser/bogin-journey.txt)|有段者の独立分類、実際の理由説明と自力再戦|
|G6 操作・実機 §5|A、F、HG5・6|[章の表示](../../src/components/boginChapter.css)、[持駒](../../src/components/PieceStand.tsx)、[設定](../../src/components/SettingsPanel.tsx)、動きOFF、失敗・再試行中の進行|[5幅の通し回帰と計時](QA_REPORT.md)、[拡大・横向き](evidence/rc2/browser/layout-samples.json)、[配布時の故障試験](evidence/rc2/browser/operator.json)|[3環境の実機](DEVICE_TEST_CHECKLIST.md) で自然終局・投了・再開・通常回線・音と動き・P0/P1ゼロ|
|G7 保全・配布 §5,6|D、H、HG1・4・6|[ルール](../../src/domain/shogi.ts)、[棋譜入出力](../../src/domain/gameFormats.ts)、[利用条件](../../LICENSE_NOTICES.md)、[CI](../../.github/workflows/bogin-checks.yml)|[全合法手と境界](evidence/rc2/teaching/legal-summary.json)、[棋譜24例](evidence/rc2/teaching/bogin-records.json)、[固定候補CI](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216)、[配布物](evidence/rc2/ci-artifacts.json)、[変更履歴](RELEASE_NOTES.md)|再現と配布・保存範囲の独立確認。マージ・本番公開は別途の判断|
|G7 受入 §1,6|A〜H、HG1〜7|[試遊設計](PLAYTEST_PROTOCOL.md)、[査読](INDEPENDENT_REVIEW_CHECKLIST.md)、[運営](FACILITATOR_START.md)、[集計](../../scripts/check-bogin-acceptance.py)|[査読](evidence/rc2/review-summary.json)・[試遊](evidence/rc2/playtest-summary.json)・[実機](evidence/rc2/device-summary.json) の空票と [統合結果](evidence/rc2/acceptance.json)|第三者の採点、全ゲートの根拠、初見12人以上・初級8人以上、別日再訪7日間|

## 記録の対応

- 査読者は独立回答を先に残し、台帳との照合後に114件と類似候補36組を判定する。原案・査読対象・当日提示・採点鍵を分ける。非公開題、採点鍵、記入した原票、個人情報はGitに保存しない。
- 進行役は [観察票](PLAYTEST_RECORD.csv)、[理由採点票](PLAYTEST_REASONS.csv)、実機担当は [機種票](DEVICE_RECORD.csv) と [計時票](DEVICE_TIMINGS.csv) を使う。[指摘票](ISSUE_RECORD.csv) には対象SHA・根拠・再試験を記録する。
- 独立判定者は [判定票](INDEPENDENT_DECISION.csv) でA〜H、HG1〜7を判断する。判定不能と不合格を区別する。変更時は [候補更新時の扱い](RELEASE_NOTES.md) に従う。小規模な受入結果を一般化しない。
