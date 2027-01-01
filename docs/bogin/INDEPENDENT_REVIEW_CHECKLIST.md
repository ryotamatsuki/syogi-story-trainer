# 独立査読と受入判定の手順

試遊対象は [RC2.1 4c13cab13c135de84974e9147a49b948fafa4eaf](https://github.com/ryotamatsuki/syogi-story-trainer/commit/4c13cab13c135de84974e9147a49b948fafa4eaf)。2027年1月1日 JST 時点で有段者・指導者による査読0件、第三者の採点なし。[現時点の集計](evidence/rc2/review-summary.json) と [未充足条件](evidence/rc2/acceptance.json) を参照。開発者と別の査読者が、問題と説明の採否を決める。

## 担当と準備

- 1月3〜5日を一次査読の候補日とする。将棋の有段者または指導経験者が、まず2〜3時間で原図、試遊用2組、重大な疑義を確認。全114項目、比較36組、指導の再現は別に約3〜5時間を目安に分割できる。修正があれば日程を延ばす。
- 配布責任者が担当者用ZIPを展開し、未記入の原本を別に保管。査読者には匿名ID `R01` などを一人一つ割り当てる。資格と実装からの独立を担当者が対面等で確認する。氏名、連絡先、免状の写し、同意書をリポジトリや報告用ファイルへ入れない。
- 問題の事前開示を避けるため、参加者・後日参加する人は査読者にしない。査読に必要なファイルだけを段階ごとに渡す。回答や査読の原票を公開しない。

## 先に答えを伏せて確認

1. `private/original.html` のD/E原図20題を盤だけで解き、方針・手・考えた応手・難度を手元に控える。原図の開発者所見はこの時点では開かない。
2. `private/unaided.html` のQ01〜Q58を順に解く。題の属する集合と正答を伏せている。`private/BLIND.csv` の対応行に `reviewer_id`、`plan_or_class`（攻める、受ける、待つ、未確定）、`usi`、`alternatives`、`confidence`（1〜3）、`difficulty`（易1〜難5）、`reason`（利き・相手の応手）を記す。指示のない学習図では複数の答えがあることも記録する。
3. `private/coach-blind.html` のC01〜C36は表示された本譜だけを読む。同じ票のC行に分類と、確定できる事実・保留すべき推測を記録。詰み `mate`、王手 `check`、脅威の解消 `defense`、取り合いや犠牲の可能性 `exchange`、直後に取り返せなかった捕獲 `loss`、根拠が足りない `defer` の順で優先。犠牲の意図や手の優劣は確定事実と区別する。
4. 先行票を保存してから `private/blind-map.json` で元のIDへ対応付ける。先行判定を模範解答に合わせて後から変更しない。集計時は全94行の分類と `reason`、Q行の `confidence` と `difficulty` を確認する。類似判定36組の左5列、カードの対応、A/B提示順は固定している。行の並べ替えによる取り違えに注意する。

## 台帳を開いて点検

|資料|件数|査読する内容|
|---|---:|---|
|`ORIGINAL_REVIEW.md`、`bogin-bank-audit.json`|20|原案の誘導、別解、修正した方がよい点。原案をそのまま出題しない|
|`key.html`、`bogin-assessor-ledger.json`|58|学習10、応用3、分岐5、未知10、後日10、外部評価20。正答ごとの応手、3段階ヒント、局面由来、方針と説明、未登録合法手の扱い|
|`PAIRS.csv`、`bogin-overlap.json`|36組|判断の重なりを再読。`decision` に `distinct`、`overlap`、`hold`。後二者は `finding_code` と問題票を作る。他にも類似があれば追加の指摘を残す|
|`coach.html`、`coach-results.json`|36|表示手順と事実、取り返し、王手と詰み、誤断定、保留、次の稽古を照合。応手の例とエンジン評価を区別|

- 章内試験を手番・正規化SFEN・判断内容で既習図と比較。初回と再出題を分離できているか、攻め・受け・待ちに複数の合理的解がないかを点検する。実戦での5手達成だけで上位称号にしない。金・皆伝は審査中のまま。実際の称号解放を含む版は改めて確認する。
- [評価問題](ASSESSMENT_BANK.md) の両組は、初級者が必要とする知識、読む手数、王手や持ち駒への依存、選べる答えの幅、先行判定の難度分布を比較する。片方だけに重大な誘導や追加知識が要れば不承認。対応する意図・難度を20題とも記録し、必要なら別の未見者で予備確認する。
- 指導は `比較できる外部ラベルと一致する非保留数 ÷ システムの非保留出力数` を確認。全36件の第三者ラベルがそろってから計算する。80%以上かつ誤った断定0、合理的別解の悪手断定0が目標。短時間の探索、異なる深さ・上限下限、詰み値、失敗の扱いも実際の画面で確認する。未取得の値を補わない。

## 査読票・指摘票

`private/REVIEW.csv` は候補SHAと各IDを印字済み。全114行の一次所見を記す。査読者ごとの原票は別に保持し、意見が違う項目は `hold` として合議する。

- `reviewer_id` は `R01` 形式、`review_date` は現地の `YYYY-MM-DD`、`qualification` は `dan` または `instructor`。
- `legality, goal_and_plan, allowed_alternatives, reply_and_reason, hint_leak, overlap, difficulty_pair, assertion_accuracy` は順に合法性、目標と方針、別解、応手と根拠、答えの漏れ、重複、難度対応、断定の妥当性。問題なし `ok`、問題あり `issue`、対象外 `na`、不明 `uncertain`。例えば `hint_leak=ok` は漏れなしを表す。
- `decision` は `approve / revise / reject / hold`。承認は合法性と断定が `ok` で懸念のない場合に限る。A/Bは全欄 `ok` を要する。原案D/Eは改訂・不採用の措置が妥当なら「原案の処理」を承認する。試遊への原図の採用とは区別する。
- 不承認は `severity` にP0〜P3、`finding_code` に `I001` 形式を付け、`records/ISSUE_RECORD.csv` に同じID、候補、日、領域、対象、再現条件、根拠の参照先、措置を記入。重大な違法手、保存破壊、漏えい、クラッシュはP0。進行不能、誤指導など受入を止める問題はP1。局所的な使いにくさはP2、軽微な表記はP3。
- 修正後は `fix_sha`、`recheck_date`、`recheck_result`（`pending / pass / fail`）を追記。元の所見を消さず、新しい候補の別票に再判定を残す。修正の影響がある試遊、端末、問題の結果を旧版から転記しない。

## 独立判定者の作業

1. 別担当が [公開基準](RC2_PLAN.md)、[固定条件](RC2_PREREGISTRATION.md)、[計測記録](QA_REPORT.md)、[棋風と難度](OPPONENT_BENCHMARK.md) と候補のSHA・ZIPハッシュを照合する。CIを再実行し、全章導線、保存、権利とプライバシーを再点検。端末票、試遊票と原集計を突き合わせる。
2. [ロードマップ §6](../../GAME_QUALITY_80_ROADMAP.md) に従い、`records/INDEPENDENT_DECISION.csv` の `criterion` にA〜H、HG1〜HG7を各1行、候補SHA、独立者ID、独立の確認 `independent=1`、日付、`value`、証拠参照、判定理由を記入。A〜Hは整数点、HGは `pass / fail / pending`。未判定点は空欄。目安点には独立証跡、中間・満点には配点理由と不足の記録を付ける。
3. キット直下で `python scripts/check-bogin-acceptance.py . --out acceptance.json` を実行。外部証拠に欠測があれば `withheld`。`recorded_pass` は記録された独立判定と必要資料が整合した場合だけで、査読者の資格や記録の真実性をソフトウェアが証明するものではない。証跡を人が確認し、公開とマージは別途判断する。
