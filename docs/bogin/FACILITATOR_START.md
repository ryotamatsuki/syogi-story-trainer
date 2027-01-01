# 棒銀の里　試遊・監修担当者の手引き

**非公開の担当者用キット**。参加者へフォルダーを共有したり、Webサーバーの公開先に置いたりしない。対象は [RC2.1 4c13cab13c135de84974e9147a49b948fafa4eaf](https://github.com/ryotamatsuki/syogi-story-trainer/commit/4c13cab13c135de84974e9147a49b948fafa4eaf)。プレイ用 `web.zip` のSHA-256は `f37798534f1fcd94cbb91fbfa27c8d82478ca2c61b917f37685403eaa6dde68c`。本キットは採点前のひな型で、参加記録・査読の結果はまだない。

## まず分けるもの

|相手|渡すもの|時期|
|---|---|---|
|参加者|[案内](PLAYTEST_INVITATION.md)、担当者が用意したゲームのアドレス|同意後、当日。問題・解答表や記録票を配布しない|
|有段者または指導者|`private/original.html`、`private/unaided.html`、`private/coach-blind.html` と `private/BLIND.csv`|最初に盤上の事実と自分の判断を固定|
|同じ査読者|`private/key.html`、`private/coach.html`、`private/blind-map.json`、`private/PAIRS.csv`、`private/REVIEW.csv` と[原図の論点](ORIGINAL_REVIEW.md)|先行記録を保管した後に全114件と36組を照合|
|実機担当|別の `Bogin-RC2.1-PLAY.zip`、[手順](DEVICE_TEST_CHECKLIST.md)、`records/DEVICE_RECORD.csv` と `DEVICE_TIMINGS.csv`|本試遊前に各機種で実施|
|観察者|[固定手順](PLAYTEST_PROTOCOL.md)、`records/PLAYTEST_RECORD.csv`、`PLAYTEST_REASONS.csv`、`private/RESPONSES.csv`|承認された問題で、当日の操作と回答を記録|
|説明採点者2人|事後の指定局面と匿名の理由だけ。得点や他者の判定は伏せる|各自0〜2点を独立に記録、担当者が観察票に転記|
|独立判定者|[採点基準](../../GAME_QUALITY_80_ROADMAP.md)、[QA](QA_REPORT.md)、照合用原票と集計、`records/INDEPENDENT_DECISION.csv`|7日間の観察を終え、原票を確認した後|

## 実施の順番

1. 未記入版を保管し、作業用にコピーする。Python 3.12を使う。集計だけなら外部パッケージは不要。データや回答を公開のリポジトリへ入れない。展開したキット直下で `python scripts/verify-bogin-kit.py .` を実行し、`CHECKSUMS.json` の全ファイルを照合する。記入後は `--working` を付けると記録票だけを更新対象として扱う。
2. [独立査読手順](INDEPENDENT_REVIEW_CHECKLIST.md) と [評価問題の区分](ASSESSMENT_BANK.md) を参照。査読者用の盤面はHTMLを直接開き、矢印キーや問題番号で送る。査読者は参加者にならない。発見した問題は `records/ISSUE_RECORD.csv` に登録する。
3. 試遊用ZIPを別フォルダーに展開し、`python serve.py` で端末用アドレスを発行する。実機担当用は `--measure` と `--probe` を区別。操作比較のB群だけはこのキットの `python control/serve-control.py` を使用。対照は公開時SHA `27d2e852d37e946dd34ce739948cc1c09f54d5ea` の同条件ビルドで、初期ポートは8174。Wi-Fiの実機へ配るときはPCのプライベートIPv4を `--bind` で明示する。外部には公開しない。
4. A/B20題の承認後、試験の時間に限り、担当者の端末で `present/A.html` か `present/B.html` の該当ページだけを見せる。奇数はAB、偶数はBA。問題の順番を変えず、表示番号を記録。参加者にフォルダーを操作させない。`private/key.csv` の指定問題で事後の理由を聞く。
5. 7日間は同じURLと保存状態で自発的に再訪できる環境を維持し、勧誘・督促はしない。8日目以後に同意範囲で再訪を確認し、辞退や欠測を分ける。到達率には全登録者を使う。
6. 集計は以下の順。最初のコマンドの結果を観察票に転記し、説明採点者の記録、事故票、独立判定票と整合させる。`scored.json` には匿名ID別の得点があるので手元で扱う。

```powershell
python scripts/score-bogin-forms.py . --out scored.json
python scripts/summarize-bogin-playtest.py records/PLAYTEST_RECORD.csv --out study.json
python scripts/summarize-bogin-devices.py records/DEVICE_RECORD.csv records/DEVICE_TIMINGS.csv --out devices.json
python scripts/check-bogin-acceptance.py . --out acceptance.json
```

`records/INDEPENDENT_DECISION.csv` の15行は候補と項目を記入済み。判定者が証拠と判断を記入するまで空欄を保つ。`withheld` は未判定または条件不足。空の記録から合格や0秒、事故0件を作らない。`recorded_pass` は独立判定と原票の整合を示す。マージ・本番の指示を意味しない。

合法手を手元で再照合する場合だけ `python-shogi==1.1.1` を用意し、`python scripts/audit-bogin-independent.py private/bogin-assessor-ledger.json` と `python scripts/audit-bogin-independent.py private/bogin-bank-audit.json` を実行する。アプリのソースは[PR #2](https://github.com/ryotamatsuki/syogi-story-trainer/pull/2)。資料内の開発用コードへのリンクはリポジトリで開く。
