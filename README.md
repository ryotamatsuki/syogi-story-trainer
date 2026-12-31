# 将棋ストーリー道場

`yokenteigi.md` の「14. 段階的開発計画」に沿って作る、Tauri + React + TypeScript ベースの将棋学習アプリです。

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

ブラウザの CPU 対戦・検討では、Web Worker 内のやねうら王 Wasm（単一スレッド版）が思考します。初回利用時にエンジンと評価データを読み込みます。起動できない環境では練習 CPU で対局を続けられます。

[やねうら王 Wasm の対応ソースとライセンス](public/yaneuraou/SOURCE.md)
