# 第一章「棒銀の里」検証報告　RC2.1

**2027-01-01 JST**。公開版 [27d2e852d37e946dd34ce739948cc1c09f54d5ea](https://github.com/ryotamatsuki/syogi-story-trainer/tree/27d2e852d37e946dd34ce739948cc1c09f54d5ea)、候補 [4c13cab13c135de84974e9147a49b948fafa4eaf](https://github.com/ryotamatsuki/syogi-story-trainer/tree/4c13cab13c135de84974e9147a49b948fafa4eaf)。時刻付きログはUTC。標準の開発環境は Windows NT 10.0.26300、Core i7-8550U、Edge 159.0.4402.78、Node 22.17.0、Python 3.12、python-shogi 1.1.1。Ubuntu 24.04のActionsではNode 22、Python 3.12とPlaywright Chromiumを使用。

[固定候補のCI](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216) 成功。[追加の証拠照合を含むCI](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53074525946) も成功。 [試遊版の識別と準備](RELEASE_NOTES.md) / [証拠一覧](evidence/rc2/README.md) / [判定表](QUALITY_SCORE.md)。開発側の自動試験を行った。外部査読、初見参加者、物理端末での手動完了票はいずれも0。

## 将棋・教材・対戦

|確認方法|分母と観測結果|参照先|
|---|---|---|
|アプリの全合法手集合を各局面でpython-shogiと比較|144局の初期状態と8,554手後の計8,698状態、異なる局面8,380、661,011手の集合。打ち377,913、成り17,315、王手中1,507、詰み144。別に反転を含む境界32例。差異0|[集計](evidence/rc2/teaching/legal-summary.json)、[境界・王手・千日手](../../scripts/test-bogin-rules.mjs)|
|JSON、SFEN、KIF、CSAを出力・再読込|6局×4形式の24件、破損・不正入力11例、旧CSA、保存の一部破損時の復帰。盤・結果・履歴を各形式で保持できる範囲で照合|[試験条件](../../scripts/test-bogin-records.mjs)、[往復記録](evidence/rc2/teaching/bogin-records.json)|
|教材の正答・別解・応手と合法手を照合|章内38題で1,188手。うち追加25題744手。非公開A/B20題389手を含めた58題は1,577手、正答・許容手と応手114組。旧D/E20題の243手は別集計。重複判定の類似候補36組は独立審査待ち|[出題記録](EXAM_REVIEW.md)、[原案](ORIGINAL_REVIEW.md)、[未知題](ASSESSMENT_BANK.md)|
|感想戦の事前ラベルと説明|6分類×6例。内部の非保留30/30一致、6件保留。144局の先手4,314手と固定36例で駒名・取られる手・王手・詰み・受け等の盤上事実を照合し、機械的な差異0。指導として妥当か、誤断定0かの独立確認は未実施|[内部結果](evidence/rc2/teaching/coach-results.json)、[追加照合](evidence/rc2/teaching/bogin-observations.json)|
|実Wasmと手順再生|調整16、最終40。攻め7→12/20、守り8→14/20、総合40/40第一候補。採用差は最大84cp。別試験の先後交換144局は決着144、引分0、打切り0。標準対やさしいは52勝20敗|[測定時のSHA、旧値、除外、長考確認と限界](OPPONENT_BENCHMARK.md)|
|既存の教材・道場・評価|教材検査、見本・旧教材、通常対局、短期実戦、支援、初回独力、同一問題の重複除外、翌日以降の再評価、重複報酬・未承認授与の抑止を確認|[CIの手順](../../.github/workflows/bogin-checks.yml)、[称号条件](../../scripts/test-bogin-mastery.mjs)、[実戦技能](evidence/rc2/browser/bogin-levels.txt)|

## 画面と保存の回帰

手元のEdgeと候補CIのChromiumで各12スイート成功。[手元の所要時間と結果](evidence/rc2/browser/smokes.json) / [CIと照合](evidence/rc2/ci-artifacts.json)。幅375、390、430、768、1440pxで章の地図、突破、判断、見送り、実戦、感想戦、修了の7場面を保存した。

|範囲|確認した経路・結果|
|---|---|
|[棒銀](evidence/rc2/browser/bogin-chapter.txt)・[既存画面](evidence/rc2/browser/bogin.txt)・[道場](evidence/rc2/browser/dojo.txt)|両入口→13題→短い実戦→感想戦→再戦→修了。任意ヒント、別解、誤答、会話省略、次の稽古と次章の経路。|
|[4章](evidence/rc2/browser/bogin-journey.txt)・[評価](evidence/rc2/browser/bogin-levels.txt)|関連稽古後に本譜・結果・注目手を戻し同テーマで再戦。投了、解析失敗、再読込、旧保存、候補25題、ヒント有無と実USI技能判定。別の3章も基本・分岐・5手番・感想戦・再挑戦。|
|[PC](evidence/rc2/browser/bogin-pc.txt)・[棋譜](evidence/rc2/browser/pc-natural-game.json)|キーボード、駒打ち、成り。対人モードで両側を自動操作し20手でJSON保存、再読込・棋譜取込後に31手で自然終局。CPU戦の投了、成績、復元、保存拒否時のタブ内継続。|
|[Wasm](evidence/rc2/browser/browser-engine.txt)・[助言](evidence/rc2/browser/coach-review.txt)・[起動](evidence/rc2/browser/bogin-availability.txt)|実エンジン応手、解析、本譜保護。読み込み中、失敗中、再試行中にも稽古を進行。|
|[演出](evidence/rc2/browser/move-effects.txt)・[全般](evidence/rc2/browser/test.txt)・[物語と詰将棋](evidence/rc2/browser/story-tsume.txt)|消音・動き軽減・演出設定、通常の画面切替、既存の物語・詰将棋を回帰。音の聞こえ方は実機担当が確認する。|

[縦横・拡大の12条件](evidence/rc2/browser/layout-samples.json) は幅320pxから、文字100〜200%。42件の主要操作部で44 CSS px未満0。盤の81升は別確認。測定場面の横はみ出しなし。全ページ画像では固定ナビが本文の途中に写る。端末のバーやノッチと重なるか、拡大時の盤と持駒を誤操作しないかは実機で確認が必要。

## 公開版と候補の同条件比較

[サイト上での起点確認](GAMEPLAY_REVIEW.md) と分け、両SHAのPagesビルドを同じPCとViteプレビューで交互に測定。[計測コード](../../scripts/benchmark-bogin-route.mjs)。各幅・版・温度につき20件、入口ごと10件、計160行。各行は次の独立した3シナリオを持つ。coldはシナリオごとの新規Edgeコンテキスト、warmは同じコンテキストでブラウザー保存を初期化した2度目の移動。ファイルやOS全体のキャッシュは消去していない。

- 盤と初成功はナビゲーション開始から、入口を押して2七が操作可能になるまでと、2七→2六で「次へ進む」が表示されるまで。自動操作であり読み・思考を含まない。
- 初応手は同じ実戦の再開データから9七→9六の着手先を押す直前から、標準の実Wasm応手が保存されるまで。
- 解析は同じ5手番の感想戦用データから「AIの候補と比較」を押す直前から「やねうら王の探索候補」が出るまで。代替CPUを混ぜない。

数値はミリ秒。各セルは公開SHAのp50/p90 → 候補のp50/p90。昇順の切上げ順位を用いる。

|Edge幅・温度|盤操作可|自動初成功|CPU初応手|解析|
|---|---:|---:|---:|---:|
|1440 cold|372/479 → 422/494|503/636 → 558/659|1189/1295 → 1050/1100|1420/1430 → 1418/1459|
|1440 warm|206/264 → 212/303|329/391 → 342/433|1094/1168 → 971/1046|1406/1429 → 1405/1448|
|390 cold|370/474 → 391/483|526/660 → 553/641|1156/1211 → 1040/1122|1413/1439 → 1421/1445|
|390 warm|194/228 → 195/242|345/426 → 332/398|1044/1140 → 958/1016|1405/1427 → 1415/1440|

候補のcold自動初成功を入口別に見ると、1440は初級520/659、経験者558/624、390は初級539/631、経験者553/641。初応手は両幅で短縮。cold盤p90は15ms、9ms長く、解析p90も増加した。1440測定の一部で別のアーカイブ・資料処理が同時進行。PCループバックでの記述値であり、統計的な差、速度の非劣化、通常回線の実機目標、初見者の180秒以内を証明しない。

[1440集計](evidence/rc2/timing/timing-1440.json)・[原記録](evidence/rc2/timing/timing-1440.jsonl) / [390集計](evidence/rc2/timing/timing-390.json)・[原記録](evidence/rc2/timing/timing-390.jsonl)

## 配布物そのものを開く試験

[照合記録](evidence/rc2/ci-artifacts.json)。CIのWeb ZIPと画面ZIPを取得してSHA-256を確認。WindowsローカルとCIのWeb25ファイルは21件のバイト一致、2件の改行差、2件のgzipヘッダー差で、展開データ一致。試遊用はCIのZIPを保持。配信された25ファイルを照合し、担当者限定資料を配信しないことを確認した。

[配布試験](../../scripts/test-bogin-delivery.mjs) で、初期状態から13題、実エンジン、解析、関連稽古、本譜復帰、分岐、再戦の最初の応手までを確認した。以下は同じWeb ZIPの専用計時モード。各環境3指標×cold/warm×10回、計120値。単位はms、p50/p90。上の版間比較と配信方法・起点が異なる。

|Windows自動試験|盤操作可|初応手|解析|
|---|---:|---:|---:|
|[Edge 1440](evidence/rc2/browser/distribution-edge-1440.json) cold|271/292|923/991|990/1018|
|Edge 1440 warm|94/122|1071/1102|1131/1180|
|[WebKit 26.4 390](evidence/rc2/browser/distribution-webkit-390.json) cold|319/403|1280/1360|1395/1566|
|WebKit 26.4 390 warm|234/247|1437/1478|1456/1590|

[試験用ホストでの障害と対照起動](evidence/rc2/browser/operator.json)。Edge 390px、HTTP、secureContext=false。評価ファイルに15秒の遅延、HTTP 503、再試行時の遅延を入れ、各段階で1題ずつ進行。復帰後は実USIの5応手と解析に成功。対照も両入口と2七歩の着手を確認した。Windows WebKitをiOS Safariとして数えない。端末別の通常回線でのp90は [手動票](evidence/rc2/device-summary.json) が空のため未測定。

## 引き渡し用資料

試遊用は起動案内、参加案内、ローカル配信、実機担当用計時ページ、本体ZIPの5ファイル。[パッケージ試験](../../scripts/test-bogin-packages.py) で両キットを一時フォルダーに展開し、実際に配信試験した内容との一致、リンク、独立判定票15行、4集計の再現、非公開58題と原案20題の合法性を確認する。担当者用の `CHECKSUMS.json` は配布直後に全件照合し、作業中は指定の10票だけを変更対象とする。

[集計処理の単体・結合試験](../../scripts/test-bogin-protocol.py) は合成入力を使う8試験。合計80でも必須項目不足、判定の欠測、未解決の重大報告、時期外の再訪、比較の不成立、盲検の根拠不足、指導の不一致などで受入に進まないことを検査。合成した値は手元の記入票・実測値・独立証拠に使用しない。

## 再現と正式判定

1. 固定コードで `npm ci`、`python -m pip install python-shogi==1.1.1`、`npx playwright install chromium`。候補の [CI定義](https://github.com/ryotamatsuki/syogi-story-trainer/blob/4c13cab13c135de84974e9147a49b948fafa4eaf/.github/workflows/bogin-checks.yml) の順で教材・ルールとエンジンの再生、`npm run build:pages`、`node scripts/audit-bogin-build.mjs`、`node scripts/run-bogin-smokes.mjs` を実行。Edgeを指定する場合は `BROWSER_EXECUTABLE_PATH`。出力先は `BOGIN_EVIDENCE_DIR` で分離する。
2. 速度比較は公開版のPagesビルドを `.tmp/rc2-base-dist`、候補を `dist` に用意。候補の作業ツリーで `WIDTH` を1440、390の順に指定し、各回 `SAMPLES=20` で `node scripts/benchmark-bogin-route.mjs`。実サイトのURLからの値は混ぜない。
3. 追加の照合は [PRのCI定義](../../.github/workflows/bogin-checks.yml) の通り。`python scripts/verify-bogin-evidence.py` は各監査の再生成後に実行する。配布物の確認には展開済みの試遊用キットを `BOGIN_PLAYER_DIR`、対照用を `BOGIN_CONTROL_DIR` に指定し、`node scripts/test-bogin-operator.mjs`、`SAMPLES=10` で `node scripts/test-bogin-delivery.mjs` と同 `--webkit` を使う。WebKitは別途Playwrightで用意する。
4. [手動検査](DEVICE_TEST_CHECKLIST.md)、[査読](INDEPENDENT_REVIEW_CHECKLIST.md)、[試遊と追跡](PLAYTEST_PROTOCOL.md) を同じ候補で実施。現在 [独立判定と統合集計](evidence/rc2/acceptance.json) は未判定。開発用の合成テストデータは実績に含めない。
