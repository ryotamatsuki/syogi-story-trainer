# 棒銀の里の教材・感想戦・称号の査読表

対象は [4c13cab13c135de84974e9147a49b948fafa4eaf](https://github.com/ryotamatsuki/syogi-story-trainer/commit/4c13cab13c135de84974e9147a49b948fafa4eaf)。2027年1月1日 JST、Windows NT 10.0.26300、Node 22.17.0 と python-shogi 1.1.1 で照合した。[CI](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216) でも公開部分を再実行した。**人による独立査読は未実施**。[査読記録](evidence/rc2/review-summary.json) では114件が未回答。

## 台帳と重複

[全38題の台帳](evidence/rc2/teaching/bogin-chapter-ledger.json) は1題ごとに由来、目標、先手番のSFEN、合法手、正答と許容別解、その手に対する相手の一例、理由、誤りやすい判断、3段階のヒントを持つ。学習の手順は具体的な棋譜を再生し、構成した部分図はその旨を記録。部分図に実戦の来歴を付けない。

|対象|判定方法|今回の自己確認|
|---|---|---|
|章13題|基本6、相手の変化と対比4、章内試験3|444合法手。手本1題と意図的な再出題1題は独力集計から除く|
|分岐G 5題、転移T 10題、後日R 10題|先に方針、次に着手。ヒントと初回結果を分離|計744合法手。正答・許容別解を手ごとに応手と照合|
|公開時のD/E原案20題|[個別の論点](ORIGINAL_REVIEW.md)と[照合データ](evidence/rc2/teaching/bogin-bank-audit.json)|243合法手。本試遊には流用しない|
|査読者専用A/B各10題|[公開可能な集計とハッシュ](evidence/rc2/teaching/bogin-forms-manifest.json)|389合法手、採点候補57手と各応手。妥当性・同難度は未承認|

位置判定は盤・手番・持ち駒を含む正規化SFENで手数を落とし、さらに両端の歩を除いた照合も行う。[公開分の比較記録](evidence/rc2/teaching/bogin-chapter-overlap.json) には道場72、見本229、旧レッスン45、詰将棋30の照合対象、反復する学習用の10題の対応を明示した。章内試験3とG/T/Rの25題の28図、非公開A/Bを含めた48図に既習局面・相互の完全一致、端歩だけの差は各0件。別解を含む同一着手の照合では文字列が重なる箇所もある。教材の目的を文章で照合し、標的や初手が似ていて実質同じ判断にならないかは第三者が[審査手順](INDEPENDENT_REVIEW_CHECKLIST.md)で再確認する。

非公開分を含む[判断の照合](evidence/rc2/teaching/judgments-all.json) は1,608組のうち36組を人の比較対象とした。特に、着手の駒種・捕獲・王手・移動量・支えまで共通する14組と、着手文字列が共通する4組を再読する。例示応手を含め両方の特徴が同一の組は0件。意味の一致は未判定。方法と改訂履歴は [評価問題](ASSESSMENT_BANK.md) に記載。

章の `open` と `clear` は同一局面を比較し直す課題。再出題を明示し、保存済みの回答を残しつつ初回独力の分母に重ねない。`silver` は矢印の手本。章の初回結果は11題、基本の初回評価は5題。

### 章内試験

|ID|着眼点|内部の採点候補|独立査読者が確かめる点|
|---|---|---|---|
|exam-defend|8筋に入った龍にどう対処するか|受ける、7h8g|他の王手や受けで同じ危機を解消できるか|
|exam-attack|金の位置と銀・飛車の利き|攻める、2f2c+・2f2c・1c2c|成不成、成銀から取る場合の応手と説明の違い|
|exam-wait|銀を前に出した場合の相手の歩と玉周囲の金|待つ、4i5h・4i5i|3f3eへの取りを示す例と、ほかに安全な待ち方がないか|

試験は題名・目標で方針を先に示さず、選択後に盤を開く。未登録の合法手を一律に悪手と断定しない。具体的な取り・応手の示せる場合は局面で確認し、難しい場合は課題範囲を説明する。確認結果は [方針選択](evidence/rc2/browser/after-390-exam.jpg) と [指し直し後](evidence/rc2/browser/after-390-exam-wait.jpg)。学習時の会話・支援と本試遊の非公開事前事後問題は分ける。

## 感想戦

開発中の反例で、8八の角が既に移動した7六歩への「角道」、相手が歩を取らない2四歩への「交換」、成駒を成る前の名で説明する表示を修正した。[追加の反例テスト](../../scripts/test-bogin-claims.mjs) はラベル済み36例に足さない。2筋の仕掛けと、実際に歩を取り合った本譜を区別する。

[事前に固定した36例](evidence/rc2/coach-fixed.json) と [実際の説明・混同行列](evidence/rc2/teaching/coach-results.json)。局所的な駒損、取り合い・犠牲の可能性、王手、詰み、受け、判断保留は各6例。内部ラベルと一致した非保留30/30で適合率100%、誤分類0、保留6/36、非保留率83.3%。**独立した意味判定による誤断定件数は未測定**。同じ作成者の部分図による結果を実戦全体へ外挿しない。

[指導の判定](../../src/domain/boginCoach.ts) と [章の感想戦](../../src/components/BoginReview.tsx) は、指した手・次の応手・利きと、短時間探索の候補を分ける。取得失敗、深さ違い、上下限、詰み尺度の混在で評価差を補わない。交換や犠牲の狙いを確定せず、問いとして示す。解析不能時の分岐、関連稽古、再読込、本譜と投了の復元、再戦は[画面操作ログ](evidence/rc2/browser/bogin-journey.txt)を参照。

## 称号と修了

|判定|根拠と不足時の処理|
|---|---|
|章修了|稽古の完了、短い実戦等の成立、感想戦で別の合法手を試して完了。旧12題で修了済みの進捗を保ち、追加題へ案内する|
|銅|支援ありを含め基本をすべて解き、実戦を成立させる。開始直後の投了で取得しない|
|銀|手本を除く基本5題を終えて初回独力4/5以上。ヒント、間違えた方針や最初の誤答を後の正解で消さない|
|金|Gの初回独力4/5以上と技能観測1局以上。分岐問題の独立承認待ちで付与停止|
|皆伝|Tの初回独力8/10以上、異なる実戦2局の技能、T完了の翌日以降のRで8/10以上。独立承認待ちで付与停止|

[技能判定](../../src/domain/boginMastery.ts) と [検証](../../scripts/test-bogin-mastery.mjs)。5手稽古のやさしい・標準で、候補支援なし、相手の全応手がUSIで、飛車と銀の支え・角道・8筋への対応を本譜で確認できる場合に限り記録する。同じID、同じ開始図と指し手、短すぎる手順、練習CPUや候補提示は対象外。Rは端末の暦日で制御し、実際の参加者の7日再訪とは別。初回以降の反復は復習ノートで扱う。金・皆伝の解放は承認済みの問題版と移行方針を明示した後の別候補で再検証する。[修了画面](evidence/rc2/browser/after-390-ending.jpg) ／ [初回と後日の記録](evidence/rc2/browser/ledger-390.jpg)

## 実戦ログで確認した断定

[追加照合](evidence/rc2/teaching/bogin-observations.json) は144局の先手4,314手について、実際に表示する文を生成し、python-shogiで王手・詰み・取った駒・取り返し・危険からの退避などを調べた。王手1,357、詰み144、受け763、取り合い506、局所的駒損210、保留1,334。固定36例を含めた4,350件で、検査した事実との矛盾は0。実戦は事前ラベルなしで、言葉の自然さ、別の重要な局面の見落とし、取り合いの損得は判定していない。適合率の分母は引き続き固定36例の非保留30件のみ。

## 再現

```powershell
node scripts/test-bogin-chapter.mjs
python scripts/audit-bogin-independent.py
node scripts/test-bogin-mastery.mjs
python scripts/audit-bogin-independent.py .tmp/bogin-mastery-audit.json
node scripts/audit-bogin-bank.mjs
python scripts/audit-bogin-independent.py .tmp/bogin-bank-audit.json
node scripts/test-bogin-coach.mjs
node scripts/test-bogin-claims.mjs
node scripts/audit-bogin-observations.mjs
python scripts/audit-bogin-observations.py
node scripts/audit-bogin-assessment.mjs
python scripts/audit-bogin-independent.py .tmp/bogin-chapter-ledger.json
python scripts/check-bogin-judgments.py .tmp/bogin-chapter-ledger.json
```

公開38題の合計1,188手。第1コマンドの13題＋ルール境界4件の688手は別の分母で重複を含む。専用キットの担当者は [A/B照合手順](ASSESSMENT_BANK.md) で20題を加え、58題・1,577手を照合できる。
