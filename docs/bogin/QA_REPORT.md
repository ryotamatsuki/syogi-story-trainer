# 検証結果

基準版は `62cf211`。改修後は作業ブランチの Pages 成果物。Windows の Edge（Playwright）で、モバイル幅にはタッチコンテキストを使用した。新章12題、作戦選択、成・不成、ヒントを取得した後の保存・復元、5手の稽古、感想戦の分岐、本譜保存、章修了・次章解放を確認した。

## 教材とルール

| 検証 | 結果 |
|---|---|
| `test-bogin-chapter.mjs` | 12題の全導入棋譜、解答・応手、応用題の位置の重複、作戦選択、初回判定、誤答、ヒント、二重計上防止、復元が通過 |
| `audit-bogin-independent.py` | python-shogi 1.1.1 と16局面の合法手653手が完全一致。16局面は12教材と二歩、打ち歩詰め・詰み、強制成り、王手放置の4境界 |
| `test-bogin-domain.mjs` | 既存9棋譜220手、29モデル課題、新旧含む開始6局面、復習・章条件が通過 |
| `test-dojo-domain.mjs` / `validate-learning-data.mjs` | 旧4コース8経路43題、個別復習、教材8件・詰将棋30件のデータ検証が通過 |
| `npm run build:pages` | TypeScript、Pagesの配信パス、Wasm用評価データの圧縮が通過 |

対戦中に生じうる移動と打ちの全ケース、千日手、入玉、持将棋の独立照合は未実施。合法性の一致に加える教材の受入条件は、有段者のレビューと学習者が根拠を説明できること。

## ブラウザ回帰

8本のスモークスクリプトを実行した。章と既存機能を含む8本すべてで最終通過を確認した。通常対局の感想戦の修正後、同スクリプトを実Wasm付きで再実行した。

| スクリプト | 確認範囲 |
|---|---|
| `smoke-bogin-chapter.mjs` | 5幅を通しでプレイ。390pxで誤答・ヒント・成と不成・起動失敗を模擬・再開。別コンテキストで保存拒否を模擬し、継続できることを確認 |
| `smoke-bogin.mjs` | 既存入門3題、任意見本・分岐、巻き戻し、自動再生、通常のやねうら王応手 |
| `smoke-dojo.mjs` | 道場の基本・変化・日替わり・間隔復習、別コース解放、実Wasm応手 |
| `smoke-move-effects.mjs` | 320/390/430pxの突破・詰み・動き設定 |
| `smoke-browser-engine.mjs` | 準備中の着手と実Wasm、起動失敗から継続、評価ファイルのフォールバック。実測サンプルのエンジン準備は約1.13秒、圧縮評価データの転送は5,463,430バイト |
| `smoke-coach-review.mjs` | 通常対局の本譜・分岐、戻る、比較候補が実戦手と同じ場合、スコア欠落、失敗、取り消し・再試行、実やねうら王Wasm |
| `smoke-test.mjs` | 通常対局の先後、検討、棋譜読込、レビュー、解説教材、設定 |
| `smoke-story-tsume.mjs` | 旧ストーリーと教材の往復、詰将棋の局面 |

通常対局の感想戦では、短時間探索で評価値が揃わないと比較の入口を出さないケースが観測された。合法な探索候補と評価値の有無を分離し、候補を盤上で確認できるよう修正した。評価差は両方の確定スコアが得られた場合にだけ表示する。公開版にあった通常対局の設定UIと、回帰試験の古いセレクタの不一致も修正した。

GitHub Actions の初回実行では教材検証と Pages ビルドが通過した。Playwright 1.60.0 が `ubuntu-latest` の Ubuntu 26.04 をサポートしていなかったため、Chromium 検証は Ubuntu 24.04 で実行する設定に変更した。

## 画面証拠

| 幅 | タイトル・地図 | 龍への成り込み | 応用試験 | 道場主 | 感想戦・分岐 | 修了 |
|---:|---|---|---|---|---|---|
| 375px | [地図](evidence/after-375-map.jpg) | [突破](evidence/after-375-breakthrough.jpg) | [試験](evidence/after-375-exam.jpg) | [実戦入口](evidence/after-375-trial.jpg) | [変化](evidence/after-375-review.jpg) | [結果](evidence/after-375-ending.jpg) |
| 390px | [地図](evidence/after-390-map.jpg) | [突破](evidence/after-390-breakthrough.jpg) | [試験](evidence/after-390-exam.jpg) | [実戦入口](evidence/after-390-trial.jpg) | [変化](evidence/after-390-review.jpg) | [結果](evidence/after-390-ending.jpg) |
| 430px | [地図](evidence/after-430-map.jpg) | [突破](evidence/after-430-breakthrough.jpg) | [試験](evidence/after-430-exam.jpg) | [実戦入口](evidence/after-430-trial.jpg) | [変化](evidence/after-430-review.jpg) | [結果](evidence/after-430-ending.jpg) |
| 768px | [地図](evidence/after-768-map.jpg) | [突破](evidence/after-768-breakthrough.jpg) | [試験](evidence/after-768-exam.jpg) | [実戦入口](evidence/after-768-trial.jpg) | [変化](evidence/after-768-review.jpg) | [結果](evidence/after-768-ending.jpg) |
| 1440px | [地図](evidence/after-1440-map.jpg) | [突破](evidence/after-1440-breakthrough.jpg) | [試験](evidence/after-1440-exam.jpg) | [実戦入口](evidence/after-1440-trial.jpg) | [変化](evidence/after-1440-review.jpg) | [結果](evidence/after-1440-ending.jpg) |

いずれの幅も横方向のはみ出しと盤の幅を計測し、章開始から修了までプレイした。画像は全ページなので画面高を超える内容も含む。モバイル幅の比較に使った操作領域は CSS px。iPhone・Androidの実機、スクリーンリーダーの聴取試験、拡大文字での全画面巡回は未実施。[改善前の画像](BASELINE_AUDIT.md)

## 性能の比較

Windows Edge、390 × 844 CSS px、ローカル配信。版ごとに新規コンテキスト10回と、そのコンテキストでの再表示10回を測定した。値は p50 / p90 のミリ秒。章の値には入口のボタンを押して盤の操作が可能になるまでの自動操作を含む。基準版と改修版は入口の内容が異なる。

| 画面 | 条件 | 改善前 | 改善後 |
|---|---|---:|---:|
| 起動から通常対局盤 | 初回 | 298 / 481 | 304 / 507 |
| 起動から通常対局盤 | 再表示 | 112 / 137 | 124 / 147 |
| 章への遷移から最初の稽古盤 | 初回 | 398 / 511 | 349 / 453 |
| 章への遷移から最初の稽古盤 | 再表示 | 280 / 354 | 241 / 302 |

章への遷移時の画像転送は116,570から389,594バイトに増加した。計測時は音を消しており、外部音源の転送は0バイト。EdgeのJavaScriptヒープ概算は初回p90で6から5MiB、再表示p90で10から9MiB。ブラウザ全体・Wasmメモリを含む値とは異なる。実機・ネットワーク制約を含むベンチマークとAI初回応手時間のp50/p90は未計測。

## 再現方法

### 継続開発の追加検証

- 章の既習8題を間隔復習へ追加。応用試験と手本付き課題、同じ局面の対照題は復習ノートから除く。初回成績とは別に復習の日時を管理する。日時のない旧記録は復習可能として扱う。
- 実戦を中断して別の復習を始めても、章の対局は専用の記録から再開できる。ブラウザの再読込を含む経路を章E2Eで確認する。
- 9見本から後手番で重複しない20局面を抽出し、実際のやねうら王Wasmで各500ms、MultiPV 3を探索。同じ探索結果に各棋風を適用した。攻めの特徴を持つ応手は6/20から8/20、守りは4/20から6/20、総合は第一候補と20/20で一致した。攻めと守りの特徴率はともに10ポイント増で、ロードマップの20ポイント増の目標には未達。難度別の連続対局と人間の難度評価は未実施。[探索ログ](evidence/bogin-opponents.jsonl)

棋風比較は Vite 開発サーバーを起動し、別シェルで `node scripts/benchmark-bogin-opponents.mjs` を実行する。棋風変更数と特徴率を出力し、局面・エンジン候補・探索時間・選択手を `reports/bogin-opponents.jsonl` に保存する。

```sh
npm ci
node scripts/test-bogin-chapter.mjs
python -m pip install python-shogi==1.1.1
python scripts/audit-bogin-independent.py
npm run build:pages
npx playwright install chromium
node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --base=/syogi-story-trainer/ --port 4173
```

別のシェルで `APP_URL=http://127.0.0.1:4173/syogi-story-trainer/` を設定し、`node scripts/smoke-bogin-chapter.mjs` を実行する。 `BOGIN_EVIDENCE_DIR` を省略すると `reports/bogin-chapter/` に出力する。 `BROWSER_EXECUTABLE_PATH` を設定するとローカルの Edge 等を指定できる。 `node scripts/benchmark-bogin-entry.mjs` で390pxの同一ブラウザについて cold/warm を各10回計測する。改善前ビルドには `BOGIN_BASELINE=1` を設定する。

独立査読者は [要件対応表](REQUIREMENTS_TRACEABILITY.md) の G2・G5 と、[品質評価](QUALITY_SCORE.md) のハードゲートから確認できる。
