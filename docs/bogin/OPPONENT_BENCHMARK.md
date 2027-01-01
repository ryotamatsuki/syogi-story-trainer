# 棒銀の里　棋風と難度

**RC2.1での開発側の判定**　攻めは標準より25ポイント、守りは30ポイント高かった。総合は40局面すべてで第一候補を維持。144局の先後交換試験では、やさしいに対して標準が52勝20敗だった。人が違いを感じるか、初級者が無理なく遊べるかは未測定。

## 対象と試験の固定

2027年1月1日 JST。探索実行は [530dcc0](https://github.com/ryotamatsuki/syogi-story-trainer/commit/530dcc02cec6f6add31f41ac6884ff94cfb6cfe0)、試遊候補は [4c13cab13c135de84974e9147a49b948fafa4eaf](https://github.com/ryotamatsuki/syogi-story-trainer/commit/4c13cab13c135de84974e9147a49b948fafa4eaf)。Windows NT 10.0.26300、Core i7-8550U、Edge 159.0.4402.78、Node 22.17.0、python-shogi 1.1.1。[実行時の識別情報](evidence/rc2/engine/profiles-test-env.json) に日時（UTC）、探索バンドル、Worker、Wasm、評価データのSHA-256を保存した。

[事前登録](RC2_PREREGISTRATION.md)・[棋風の固定表](evidence/rc2/profiles-fixed.json)・[対局の固定表](evidence/rc2/matches-fixed.json) は [3db5cab](https://github.com/ryotamatsuki/syogi-story-trainer/commit/3db5cab) から維持。攻め・守り各8題を調整、各20題を最終判定に割り当てた。旧対局ログの抽出元を分離し、同じ開始定跡に由来する相関は残る。最終集合の選択結果を見た再調整なし。棋風対照はその局面の同一探索の第一候補。難度比較では全局総合に固定した。

[再生スクリプト](../../scripts/replay-bogin-rc.mjs) は測定時の[ソース照合表](evidence/rc2/engine/source-lock.json)とRCの探索部、ルール、評価データを照合し、40×3の着手・特徴・除外理由と144局8,554手の最終SFENを再現する。測定後の棋譜JSON入力検証は探索から呼ばれず、比較時はこの関数だけを除外。通常感想戦のUIと解析表示の変更も棋風選択に不使用。[候補CI](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216) でも再生した。時間指定の再探索は同じノード数や着手を保証しない。

## 公開時の値を再現

基準 [27d2e852d37e946dd34ce739948cc1c09f54d5ea](https://github.com/ryotamatsuki/syogi-story-trainer/blob/27d2e852d37e946dd34ce739948cc1c09f54d5ea/docs/bogin/OPPONENT_BENCHMARK.md) の[生ログ](evidence/opponents-r3.jsonl)を [再集計](evidence/rc2/baseline-r3.json)。旧棋風は700ms、MultiPV 5。攻めは既存20題で4→4、保留12題で1→1、追加10題で2→2。守りは順に0→3、0→0、0→2。既存20で両棋風とも6局面は比較できず、1局面は最善の評価が境界値だった。

旧難度は40ms指定、ブラウザの実効下限50ms、40手上限。入門対やさしい20決着・16上限、入門対標準19決着・17上限、やさしい対標準は全36局上限。計108局のうち39決着、引分0、上限69。後述のやさしい対標準の決着手数は中央値78手で、40手では中終盤を観測しにくい。新旧の特徴定義、局面、持ち時間、上限が違うため、新旧率の直接差を改修効果とはしない。

## 棋風の最終40題

[選択規則](../../src/engine/boginOpponent.ts) は手番側の同一深さ・確定cp差0〜100に限定。MultiPV 8、700ms、1スレッド、定跡なし。出力対応時だけ PvInterval 0。最新反復が不完全なら第一候補が同一の直前1段まで。直近の確定差が上限を越えると棄却。詰み表示、王手を受けた側、合法手1件、比較材料不足では標準手を使う。別候補の直後の詰みや取り返せない高価な駒の露出を検査する。

- 攻めの特徴は、合法応手のある王手、新しく生じる駒取りの脅威、取り合い後の前進を伴う攻めの継続。新しい狙いでは、標的・相手の回避例・無視された場合の取りを区別。駒が前へ出たことだけでは数えない。
- 守りは相手が取れる駒に対する退避、攻撃駒の除去、遮断、取り返しの成立。王手で一時的に取りを止めただけの手は除く。総合は探索の第一候補を採る。
- 1局面に特徴が何個あっても率は1件。各20局面が分母。選び直せなかった局面も残した。表示時間は初期化後の実探索と当該選択処理の合計。百分位は昇順の切上げ順位。

|事前に割り当てた集合|標準の特徴あり|棋風の特徴あり|差|変更数|最大損失|応手 p50 / p90|
|---|---:|---:|---:|---:|---:|---:|
|攻め|7/20|12/20|+25pt|6|84cp|716 / 732ms|
|守り|8/20|14/20|+30pt|6|84cp|713 / 735ms|
|総合・全局面|40件の第一候補|一致40/40|変更なし|0|0cp|707 / 715ms（探索のみ）|

攻めは標準から6手を変更し、うち1局面は元から攻めの特徴があったため新規は5件。攻めの採用手には新しい狙い8、王手3、交換後の攻め3。守りには攻撃駒の除去7、遮断5、退避5、支え2。各内訳は重複あり。

|局面単位の主な理由|攻め20|守り20|
|---|---:|---:|
|変更した|6|6|
|標準がすでに条件に合う|4|3|
|詰み情報あり|5|1|
|王手中 / 強制手|0 / 0|0 / 0|
|特徴なし|4|2|
|許容差外|1|3|
|安全条件が不成立|0|4|
|最善評価が境界値|0|1|
|上記以外の比較不能|0|0|

別候補0件は6/20、9/20。これには詰み等で比較前に戻した場合も含む。候補単位の除外フラグは攻めと守りの順で、最新深さの不一致35/68、境界値4/5、許容差26/23、安全1/11。深さの件数は最新行と採用反復の違いなので、除外された局面数とは合算しない。

[全候補・採用手・特徴・応手・時間](evidence/rc2/engine/profiles-test.jsonl) ／ [集計](evidence/rc2/engine/test-summary.json) ／ [調整16題](evidence/rc2/engine/profiles-tune.jsonl) ／ [調整集計](evidence/rc2/engine/tune-summary.json)。調整の最終回は攻め6→6、守り4→7で、最終集合の差がすべての局面に出るわけではない。調整ログのHEADは66473c2で、コミット前の探索バンドル・Workerのハッシュは最終集合と一致。[旧出力間隔の試行](evidence/rc2/engine/before-interval/)も分離して保存した。

### 評価損の追加確認

逆側の集合でも棋風を観測したため、変更は全組合せで15件（本判定12件、参考3件）。[独立ライブラリの照合](../../scripts/audit-bogin-engines.py) で比較候補延べ198件、特徴手順63件を検査。違法な選び直し・評価上限超過・変更で直後に詰まされる例はいずれも0。以下は変更後の感度確認であり、率の再採点には使わない。

|同じ15件に対する補足探索|確定cpの比較|詰み表示|比較未取得|p50 / p90|
|---|---|---:|---:|---:|
|[2,800ms、8候補](evidence/rc2/engine/stress.jsonl)|8件、最大損失90cp|1|6|2,812 / 2,818ms|
|[5,600ms、元手と変更手に限定](evidence/rc2/engine/pair.jsonl)|14件、最大損失87cp|1|0|5,609 / 5,622ms|

[再照合](evidence/rc2/engine/sensitivity-summary.json) では game 70 の変更手 8i7h が2,800msで9手、2手限定で7手の詰み表示。2手限定で元手 P*6h も11手の詰み表示だった。3本の表示順を python-shogi で再生し詰みを確認。全変化の強制詰みの証明ではない。8候補で欠けた6件を2手限定の比較値で補完しない。より長い探索での損失や、人が自然な手と感じるかは未判定。

## 難度の先後交換試験

[全対局](evidence/rc2/engine/matches.jsonl) ／ [対局ごとの結果と集計](evidence/rc2/engine/matches-summary.json) ／ [実行環境](evidence/rc2/engine/matches-env.json)。元の18開始図で全組合せと先後交換を実施。さらに各本譜を26手進めた18図でやさしい対標準を交換。対局ごとに新Worker、同時2ページ、探索1スレッド。上限180手は引分と別。千日手、連続王手、詰み、合法手なし、投了、応手不能等は別に記録。入門は乱数0の練習CPU、やさしい100ms・標準700msは同じWasmとMultiPV 8。

|組合せ|局数|上位勝ち|下位勝ち|引分 / 上限 / 中断|上位が両勝ち / 分け / 両負け|
|---|---:|---:|---:|---|---|
|入門 対 やさしい|36|36|0|0 / 0 / 0|18 / 0 / 0|
|入門 対 標準|36|36|0|0 / 0 / 0|18 / 0 / 0|
|やさしい 対 標準|72|52|20|0 / 0 / 0|16 / 20 / 0|

144局すべて決着、先手74勝、後手70勝。標準のやさしいに対する勝率72.22%。標準先手27勝9敗、後手25勝11敗。元の18図は28勝8敗、26手進めた18図は24勝12敗。開始群・先後で順位の逆転はなく、個別には下位の勝ちが20局あった。26手後の局面は元の定跡と相関する。入門の全敗は人向けの難度差が広すぎる可能性も残す。試遊票で難度の感じ方とヒントを確認する。

実測応手 p50 / p90 は入門1 / 4ms（1,349手）、やさしい106 / 118ms（3,687手）、標準708 / 721ms（3,518手）。一部の実行中に別の開発確認も行った。対戦相手ごとの呼出し予算と実測を区別する。[出力間隔変更前](evidence/rc2/engine/before-interval/matches-summary.json) の144局は143決着・上限1。やさしい対標準は標準58勝13敗・上限1。設定を変えたため合算しない。

## 再現手順

RC2のチェックアウトで `npm ci` と `python -m pip install python-shogi==1.1.1`。次は既存結果の再計算で、探索をやり直さない。集計JSONは同名で書き出されるため、検証用コピーで実行する。

```powershell
node scripts/summarize-bogin-r3.mjs
node scripts/replay-bogin-rc.mjs
python scripts/audit-bogin-engines.py test --dir docs/bogin/evidence/rc2/engine
python scripts/audit-bogin-engines.py matches --dir docs/bogin/evidence/rc2/engine
python scripts/audit-bogin-engines.py sensitivity --dir docs/bogin/evidence/rc2/engine
```

新規の探索は別フォルダーを使う。歴史的な探索と同一のバンドルを得るには [530dcc0](https://github.com/ryotamatsuki/syogi-story-trainer/tree/530dcc02cec6f6add31f41ac6884ff94cfb6cfe0) で `npm run build:pages` を行い、`BROWSER_EXECUTABLE_PATH` にEdge、`BOGIN_EVIDENCE_DIR` に新しい空フォルダー、`BOGIN_WORKERS=2` を指定する。`node scripts/benchmark-bogin-profiles.mjs`、同じコマンドの `--test`、`node scripts/benchmark-bogin-matches.mjs` の順。追加探索はRC2の `scripts/verify-bogin-switches.mjs` を同じ測定用チェックアウトに置き、無指定と `--pair` で実行する。結果を見て手を調整する場合は別の未見集合を事前に登録する。
