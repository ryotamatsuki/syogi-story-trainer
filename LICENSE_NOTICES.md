# 将棋ストーリー道場の配布物と利用条件

## ブラウザ版

Pages用ビルドには次のファイルが含まれる。展開したフォルダ内で `THIRD_PARTY_NOTICES.txt` と `yaneuraou/` を一緒に保持する。依存ライブラリの許諾文はビルド時にインストール済みの各パッケージから連結する。

|対象|同梱物と確認先|
|---|---|
|やねうら王の探索部|[上流リビジョンとビルド手順](https://github.com/NuthanNumarsh/yaneuraou-wasm-singlethread/tree/ed791a9af1c7402703e6a8090326b09ec5dacedc)。`wasm-build/mini/yaneuraou.mini.js` と `yaneuraou.mini.wasm` をそのまま使用。[GPL v3 全文](public/yaneuraou/COPYING) と [対応するソース一式への案内](public/yaneuraou/SOURCE.md) を同梱|
|つようら王11mini|[配布者の説明](https://yaneuraou.yaneu.com/2026/10/14/tsuyou-11-mini-micro-released-under-mit-license/) と [同梱の著作権表示・MIT許諾文](public/yaneuraou/EVAL-LICENSE.txt)。`nn.data`、`progress.data` は再命名した評価データ。`.packed` は同じファイルをgzipで可逆圧縮し、ビルドで伸長一致を検査|
|ゲーム側の接続処理|[本作のWorker](public/yaneuraou/engine-worker.js) からUSIで接続。配布対象のSHAでWorker実装を参照する。ブラウザからネイティブ実行ファイルを起動しない|
|React、React DOM、scheduler、js-tokens、loose-envify|MIT。版は [package-lock.json](package-lock.json)、全文はビルド内の `THIRD_PARTY_NOTICES.txt`|
|@tauri-apps/api|Apache-2.0 または MIT の選択肢から、Web配布物にはパッケージの MIT 許諾文を収録|
|イラスト・バッジ|[画像参照表](src/data/assets.ts)、[プロジェクトの生成素材記録](src/data/asset-library.json)、[木漏れ日の原画追加コミット](https://github.com/ryotamatsuki/syogi-story-trainer/commit/075a71b60e566a73e2f7800d122b467acb2e8038)。盤面・駒はコード描画、音は端末内の効果音と環境音。外部BGM・音声・フォントのダウンロードなし|

この一覧は同梱物の照合記録。権利確認者は配布前に、原画と生成記録の対応、素材の利用範囲、ソースの入手可能性、配布形態に応じた表示と許諾条件を確認する。アプリ全体または第三者のファイルの再利用を一括して許諾する文書ではない。

## デスクトップ版

TauriのネイティブUSI設定は使う人が指定する。今回の試遊候補はブラウザ版のみに限定する。外部のWindows実行ファイル、個人の評価フォルダ、ローカル設定、インストーラーは配布しない。ネイティブ版を別途配布するときは [Cargo.lock](src-tauri/Cargo.lock) と実際のバンドルを再確認する。
