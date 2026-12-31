# 検証結果

今回の開発者試遊は基準 e7c6a46 の新規状態から実施した。[問題と修正](GAMEPLAY_REVIEW.md) · [感想戦の改善前](evidence/r3-before-390-review.jpg) · [改善後](evidence/r3-final-390-review.jpg) · [修了画面の改善前](evidence/r3-before-390-ending.jpg) · [改善後](evidence/r3-final-390-ending.jpg)

章とルールの17局面・688合法手に加え、事前・事後原案20局面・243合法手をpython-shogiで独立照合した。新規E2Eでは感想戦から関連稽古を完了して本譜へ戻る経路と、2三の成銀で金を取る別解を確認する。音量・消音・動き軽減は既存設定を共用。聴取評価、実機、独立査読、外部試遊は未実施。[棋風・難度の生データと結果](OPPONENT_BENCHMARK.md)

基準版は `62cf211`。改修後は作業ブランチの Pages 成果物。Windows の Edge（Playwright）で、モバイル幅にはタッチコンテキストを使用した。章13題、作戦選択、成・不成、ヒントを取得した後の保存・復元、5手の稽古、感想戦の分岐、本譜保存、章修了・次章解放を確認した。

## 教材とルール

| 検証 | 結果 |
|---|---|
| `test-bogin-chapter.mjs` | 13題の全導入棋譜、解答・応手、待つ課題の反例、応用題の位置の重複、作戦選択、初回判定、誤答、ヒント、二重計上防止、旧修了記録の復元が通過 |
| `audit-bogin-independent.py` | python-shogi 1.1.1 と17局面の合法手688手が一致。13教材と二歩、打ち歩詰め・詰み、強制成り、王手放置の4境界 |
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

追加の「待つ」課題の画面。 [375px](evidence/after-375-exam-wait.jpg) · [390px](evidence/after-390-exam-wait.jpg) · [430px](evidence/after-430-exam-wait.jpg) · [768px](evidence/after-768-exam-wait.jpg) · [1440px](evidence/after-1440-exam-wait.jpg)

## 再現方法

### 今回の棋風と難度の結果

過去20局面のログを新しい判定で再点検し、第一候補が上下限付きの局面が6、比較できる別候補がない局面が7あることを確認した。後者などの除外候補の内訳は深さ違い7、候補の上下限9、評価差超過1。これらは候補単位の計数で、局面数とは分母が異なる。

候補選択では、終了間際の上下限値に対し、同じ最終第一候補が出ていた直前の確定深さを参照する。王手・詰み、100の評価差上限を維持し、相手に直ちに取られる無償の大駒移動を除く。攻めの銀の前進は盤の中央以遠、守りの金銀移動は玉に近づくことを数える。この特徴定義は前回と異なるため、前回の増分との直接比較には使わない。

| 実Wasm、各500ms、MultiPV 3 | 攻めの特徴率 | 守りの特徴率 | 選択が変わった局面 |
|---|---:|---:|---:|
| 既存20局面 | 5/20 → 6/20（+5ポイント） | 1/20 → 3/20（+10ポイント） | 攻め1、守り2 |
| 追加12局面 | 1/12 → 1/12（0ポイント） | 0/12 → 0/12（0ポイント） | 攻め0、守り0 |

総合は各集合で第一候補と全件一致。正式目標の20ポイント増には未達。[局面、候補、除外理由、応手時間](evidence/bogin-opponents-r2.jsonl)

難度のパイロットは2開始局面で先後交換、同じ各80ms、レベル別に標準と4件ずつ比較した。入門は4敗。やさしいは4件とも60手上限に達し打ち切った。打ち切りは引分と区別する。これは通常対局の難度差を確定する証拠ではない。目標100–200局、より多い独立開始局面、端末差と人間の難度評価は残る。[難度パイロットの棋譜](evidence/bogin-difficulty-pilot.jsonl)

棋風の比較に難度パイロットも加える場合は、実行前に `BOGIN_DIFFICULTY=1` を環境変数に設定する。ブラウザーと同じ実エンジンを使った時間制探索のため、選択が実行ごとに変わる場合がある。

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
