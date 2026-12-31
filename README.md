# 将棋ストーリー道場

`yokenteigi.md` の「14. 段階的開発計画」に沿って作る、Tauri + React + TypeScript ベースの将棋学習アプリです。

## ゲーム品質向上ロードマップ

- [ゲーム品質80点達成ロードマップ（G0–G7）](GAME_QUALITY_80_ROADMAP.md) — 競合調査、第一章「棒銀の里」の先行完成、教材・ゲーム体験・演出・操作性の改善、検証と独立査読の受入基準をまとめた開発計画。80点は達成目標であり、現時点の実測評価ではありません。

## ビジュアル刷新

[木漏れ日の道場 開発ロードマップ](VISUAL_REFRESH_ROADMAP.md) に、スマホの通常対局・感想戦を優先する実装順、画面ごとの完了条件、画像素材と検証方法をまとめています。

## 実装済みの縦切り

- Phase 0: Vite/React/Tauri構成、基本画面遷移、設定画面、アセットディレクトリ
- Phase 1: 9x9盤面、駒台、合法手生成、成り、駒打ち、二歩、王手放置の防止、棋譜JSON保存
- Phase 2: Tauri/Rust側のUSIエンジン実接続、`usi` / `isready` / `position` / `go` / `bestmove`、`score` / `pv` パース
- Phase 3: CPU対戦モード、思考中表示、待った、投了
- Phase 4: 人対人対局、テンプレート式レビュー、好手/もったいない手抽出、評価値推移
- Phase 5: キャラクター/レッスン/アセットメタデータ、棒銀レッスンMVP
- Phase 6: 検討モード、候補手比較、変化手順、棋譜JSON/SFEN/KIF/CSA読み込み
- Phase 7: ストーリー章、バッジ、進行保存、詰将棋専用モード、反復教材
- Phase 8: 日本語製品名、ライセンス表示、署名スクリプト、更新マニフェスト、配布方針

## 開発

```powershell
npm install
npm run dev
```

Rustツールチェーンがある環境では、Tauriアプリとして起動できます。

```powershell
npm run tauri dev
```

## 確認コマンド

```powershell
npm.cmd run build
node scripts\smoke-story-tsume.mjs
node scripts\rasterize-assets.mjs
cd src-tauri
cargo check
```

## やねうら王の設定

MVPではエンジンを同梱しません。設定画面でローカルのUSI対応 `.exe` を指定します。

今回のローカル想定配置:

```text
C:/Users/Owner/Desktop/workspace_new/proj_4_syogi/yaneuraou-V900-git-win64-all
```

注意:

1. エンジン実行ファイルと同じ階層に `eval` フォルダを置きます。
2. NNUE系では `eval/nn.bin` を配置します。
3. 設定画面では `.exe`、作業ディレクトリ、評価関数フォルダを指定します。
4. 接続テストは `usi`、`isready`、`position startpos`、`go movetime 300`、`bestmove`、`score/pv` パースまで確認します。
5. CPU対戦はTauri起動時に選択中のエンジンから `bestmove` を受け取り、失敗時だけ練習CPUへフォールバックします。
6. やねうら王本体、評価関数、定跡DBはGit管理対象外です。

## Phase 8 配布準備

- 開発起動: `start-tauri.bat`
- Windowsインストーラ作成: `build-windows.bat`
- 生成先: `src-tauri/target/release/bundle`
- ライセンス表示: `LICENSE_NOTICES.md`
- リリース確認: `RELEASE_CHECKLIST.md`
- 署名スクリプト: `scripts/sign-windows.ps1`
- 更新マニフェスト: `release/latest.json`
- 配布設定: `release-config.json`
- やねうら王本体と評価ファイルはインストーラに同梱せず、初回設定ウィザードから利用者が指定します。

## ブラウザ版

[GitHub Pages で遊ぶ](https://ryotamatsuki.github.io/syogi-story-trainer/)

ブラウザの CPU 対戦・検討では、Web Worker 内のやねうら王 Wasm（単一スレッド版）が思考します。ページを開くと盤面を先に操作でき、Web Worker が Wasm と評価データを並列に読み込んで USI の準備を完了します。盤面上部に読み込み・初期化・準備完了の状態を表示し、先に指した場合は準備完了後に応手します。起動・探索に失敗した場合は練習 CPU で対局を続けられます。「再試行」または設定画面の接続テストで再起動できます。

GitHub Pages 用のビルドでは評価ファイルを可逆 gzip 圧縮して配信します（元のファイルも保持し、非対応ブラウザでは従来形式を使用）。Wasm や評価データの内容・探索時間は変更していません。

[やねうら王 Wasm の対応ソースとライセンス](public/yaneuraou/SOURCE.md)

[通常対局の棋力ベンチマークと棋譜](docs/validation/browser-strength-benchmark.md)

### ブラウザ起動の再現・回帰テスト

```sh
npm ci
npx playwright install chromium
npm run build:pages
# dist を /syogi-story-trainer/ にマウントした静的サーバーを起動する
APP_URL=http://127.0.0.1:4173/syogi-story-trainer/ node scripts/smoke-browser-engine.mjs
RUNS=3 node scripts/benchmark-browser-engine.mjs
```

ベンチマークは各試行で新しいブラウザーコンテキストを作り、キャッシュを無効にして、盤面表示、初手反映、USI準備完了、初回応手、エンジン関連レスポンスのボディ転送量を記録します。

## スマホファースト学習道場

[学習道場を開く](https://ryotamatsuki.github.io/syogi-story-trainer/?mode=learn)（通常対局は従来のURLから）。
駒の動きを知っている初級者向けに、相掛かり棒銀・四間飛車・美濃囲い・矢倉を収録。基本と異なる相手応手の練習、盤面タップによる一手問題、段階ヒント、やねうら王または練習CPUとの5手の実戦稽古・終局までの指導対局、章解放、日替わり3問、戦法当て、間隔復習・実戦棋譜からの個別課題を提供します。端末内に進捗を保存し、途中から再開できます。

- [詳細開発ロードマップ（P0〜P6）](MOBILE_LEARNING_ROADMAP.md)
- 基本の型は [既存教材の出典](LESSON_SOURCES.md) を参照。練習分岐は独自に構成した合法局面であり、プロの最善定跡の証明ではありません。
- 習熟度は学習課題の独力正答数と復習時期であり、棋力・レーティングではありません。
- 実戦からの個別問題は、本人が動かした駒を次の手で取られた局面を対象に、その直後に取られない代替手を練習します。駒の犠牲・交換が悪いという判定ではありません。

### 検証

```sh
node scripts/test-dojo-domain.mjs
npm run build:pages
# dist を /syogi-story-trainer/ にマウントした静的サーバーを起動する
APP_URL=http://127.0.0.1:4173/syogi-story-trainer/ node scripts/smoke-dojo.mjs
APP_URL=http://127.0.0.1:4173/syogi-story-trainer/ node scripts/smoke-browser-engine.mjs
```

### 棒銀モデル教材（連続型）
[公開版の棒銀教材](https://ryotamatsuki.github.io/syogi-story-trainer/?mode=learn&course=bogin) では、基本の形・角の守り・8筋の反撃から学べます。章の改善ブランチでは、里の地図から短い稽古、作戦選択、応用試験、実戦、感想戦を順にプレイできます。「見本棋譜・定跡稽古へ」から連続棋譜を開けます。22手の突破は後手の受けが遅れた場合の練習例です。

[詳細ロードマップと検証方法（P0–P6）](BOGIN_MODEL_ROADMAP.md)

[第一章の商用品質化・受入基準（G0–G7）](GAME_QUALITY_80_ROADMAP.md) — 棒銀の章を先行して完成させる品質改善計画（既存教材を保全し、独立査読と試遊で検証する）。

### 棒銀の里の開発資料

- [競合研究](docs/bogin/COMPETITOR_RESEARCH.md) · [現行版の監査と改善前画像](docs/bogin/BASELINE_AUDIT.md)
- [ゲーム設計](docs/bogin/GAME_DESIGN.md) · [教材設計](docs/bogin/LEARNING_DESIGN.md) · [物語](docs/bogin/SCENARIO.md) · [美術・演出](docs/bogin/ART_DIRECTION.md)
- [実装計画](docs/bogin/IMPLEMENTATION_PLAN.md) · [要件対応表](docs/bogin/REQUIREMENTS_TRACEABILITY.md)
- [QA結果と画面証拠](docs/bogin/QA_REPORT.md) · [品質評価と独立査読項目](docs/bogin/QUALITY_SCORE.md) · [リリースノート](docs/bogin/RELEASE_NOTES.md)
- [独立試遊と教材査読の手順](docs/bogin/PLAYTEST_PROTOCOL.md)
- [応用試験の査読台帳](docs/bogin/EXAM_REVIEW.md)
- [通し試遊の改善記録](docs/bogin/GAMEPLAY_REVIEW.md) · [対戦ベンチマーク](docs/bogin/OPPONENT_BENCHMARK.md) · [評価問題](docs/bogin/ASSESSMENT_BANK.md)
