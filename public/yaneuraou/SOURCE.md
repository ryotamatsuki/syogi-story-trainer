# やねうら王 WebAssembly

やねうら王 (YaneuraOu) は GNU GPL v3 で配布されています。全文は [COPYING](COPYING) を参照してください。

- [対応するソース一式とビルド手順](https://github.com/NuthanNumarsh/yaneuraou-wasm-singlethread/tree/ed791a9af1c7402703e6a8090326b09ec5dacedc)
- [対応するソースのアーカイブ](https://github.com/NuthanNumarsh/yaneuraou-wasm-singlethread/archive/ed791a9af1c7402703e6a8090326b09ec5dacedc.tar.gz)
- [本家のやねうら王](https://github.com/yaneurao/YaneuraOu)

このゲームは、上記リビジョンの `wasm-build/mini/` にある JavaScript と Wasm を使用しています。ゲームとの IPC は USI コマンドを Web Worker に渡して行います。ゲーム側の Worker 実装は [ゲームのリポジトリ](https://github.com/ryotamatsuki/syogi-story-trainer/tree/main/public/yaneuraou) にあります。

評価データは つようら王11mini（MIT License）です。`nn.data` と `progress.data` は、配布アーカイブ内の `nn.bin` と `progress.bin` を改名したものです。[評価データの許諾文](EVAL-LICENSE.txt)
