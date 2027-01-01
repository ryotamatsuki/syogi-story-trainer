# 将棋ストーリー道場　第一章「棒銀の里」試遊候補 RC2.1

**2027年1月1日 JST｜開発確認用｜正式受入・公開は保留**

[公開章](https://ryotamatsuki.github.io/syogi-story-trainer/?mode=learn&course=bogin) は [27d2e85](https://github.com/ryotamatsuki/syogi-story-trainer/commit/27d2e852d37e946dd34ce739948cc1c09f54d5ea)。[ドラフトPR #2](https://github.com/ryotamatsuki/syogi-story-trainer/pull/2) で検証中。mainへのマージ、本番配信の切り替え、署名、リリースタグの発行は行っていない。

|識別項目|固定値|
|---|---|
|試遊するコード|[`4c13cab13c135de84974e9147a49b948fafa4eaf`](https://github.com/ryotamatsuki/syogi-story-trainer/tree/4c13cab13c135de84974e9147a49b948fafa4eaf)|
|対象のCI|[Bogin chapter checks 53070825216](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216) 成功|
|ゲーム本体|[Web ZIP 18373921449](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216/artifacts/18373921449) 25ファイル、11,932,341バイト|
|本体SHA-256|`f37798534f1fcd94cbb91fbfa27c8d82478ca2c61b917f37685403eaa6dde68c`|
|画面・ログ|[画面ZIP 18373847500](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53070825216/artifacts/18373847500) 66件、[照合記録](evidence/rc2/ci-artifacts.json)|
|公開版の比較用|[`27d2e852d37e946dd34ce739948cc1c09f54d5ea`](https://github.com/ryotamatsuki/syogi-story-trainer/tree/27d2e852d37e946dd34ce739948cc1c09f54d5ea) のPages用ビルド、[対照ZIP照合表](evidence/rc2/control-manifest.json)|

CIの一時成果物の保存期限は2027年4月1日 UTC の予定。ダウンロードにはGitHubの権限が必要な場合がある。保管した試遊用キットの `web.zip` は上記のCI成果物そのもの。外側のキットと中のZIPは別のハッシュになる。PR先端にある検証・資料の追記で試遊対象を変えない。

## 今回の遊び方と主な変更

- 「駒の動きから」「対局経験あり」のどちらでも盤に進める。会話、省略、ヒントを自分で選ぶ。エンジンの準備・失敗・再試行中も稽古に進める。
- 攻める・受ける・待つの判断から感想戦の言葉と次の一題へつなげた。関連稽古からは元の本譜、結果と注目手に戻る。指し直しのあとに同テーマを再挑戦できる。残りの章は基本から攻略・感想戦・再戦へ移る経路を修正した。
- 棋風は評価と玉の安全を確認できる候補から選ぶ。総合は第一候補。難度は別に設定する。感想戦は盤上で確かめた事実と短時間の探索結果を区別し、判断できない手は保留する。
- 章修了、初回独力、別の実戦での技能、後日復習を分けた。銅と銀を維持し、新しい金・皆伝の課題と進み具合を表示する。**金と皆伝の授与は独立査読が済むまで停止中**。数値条件に届いても授与されない。後日、承認を反映する版で再試験する。
- 千日手と連続王手、成駒名、棋譜の読み書き、旧保存の復帰、二重取得防止を見直した。端末の保存が使えない場合は、そのタブ内での継続と注意表示に切り替わる。消音、動きの軽減、演出設定は任意。素材と利用条件は [利用条件一覧](../../LICENSE_NOTICES.md) とWeb内 `THIRD_PARTY_NOTICES.txt` に記載。

## 起動と初期化

1. 参加者と担当者の資料を分離する。試遊用 `Bogin-RC2.1-PLAY.zip` だけをゲーム専用フォルダーへ展開し、内側の `web.zip` は展開しない。[起動手順](PLAYER_START.txt) に従い、Python 3.12で `python serve.py`。本体を照合してから配信する。担当者用の非公開ZIPはWebに置かない。
2. PCは [ローカル起動](http://127.0.0.1:8172/) から第一章を開く。同じ試験用Wi-Fiの端末は [実機手順](DEVICE_TEST_CHECKLIST.md) の専用アドレスを使う。共有は試遊に同意した範囲に限る。停止はターミナルで Ctrl+C。
3. 初回は空の専用ブラウザープロファイルを使う。次の参加者に移る場合も別プロファイルを使う。初期化が必要なときだけ、記録の保存後に当該テスト用オリジンのサイトデータを削除する。既存の個人用データや公開版は消さない。追跡中は同じURL・ポート・ブラウザーの保存を維持する。
4. 端末別計測には `python serve.py --measure`、起動失敗には `python serve.py --probe` を使う。比較用旧版は非公開キットで `python control/serve-control.py`。参加者への問題提示、査読・採点の順番は [担当者手引き](FACILITATOR_START.md) に従う。

## 更新履歴と再検証

|版|変更と影響|再試験した範囲|
|---|---|---|
|[公開版](https://github.com/ryotamatsuki/syogi-story-trainer/commit/27d2e852d37e946dd34ce739948cc1c09f54d5ea)|PR #1取り込み済み。[Pages正常](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53009664009)。直前の基準と同じ。|公式ページの両入口と、同じSHAで作成した同条件の対照ビルドを記録。|
|[旧RC2](https://github.com/ryotamatsuki/syogi-story-trainer/commit/b7a99b235739c7c8ecbf38274a969da1703d46ab)|[CI成功](https://github.com/ryotamatsuki/syogi-story-trainer/actions/runs/53023043769) 後に指導文と軽減設定の問題を確認。**試遊対象から除外**。|[旧版の資料](evidence/rc2/previous/) は参考専用。独立査読・本試遊は各0件。旧計時を現行値に混ぜない。|
|[RC2.1](https://github.com/ryotamatsuki/syogi-story-trainer/compare/b7a99b235739c7c8ecbf38274a969da1703d46ab...4c13cab13c135de84974e9147a49b948fafa4eaf)|角がいない局面で角道を断定する説明、取り返し前の交換扱い、成駒名、旧見本での動き軽減を修正。起動待ち中の回帰を追加。|[全回帰・両幅の計時・配布ZIP](QA_REPORT.md) を再実行。探索ロジックと評価データは照合して全ログを再生。独立者はこのZIPで新たに開始する。|
|資料・検証更新|同じ候補で根拠の照合、A/B案の類似再点検、独立集計と手順を追加。A/Bは旧案から7題を差し替えて再固定。|非公開台帳の合法性・類似・解答鍵・盤図を再検証。査読前・参加前の改訂なので混在する人の成績はない。|

ソース、素材、設定、問題や判定基準を変更した場合は、対象・差分・日付・影響する票を記録し、新しい版に固定してから該当の回帰と独立確認を行う。導線や難度変更後の参加者成績、出題変更後の点数、異なる候補の実機測定を合算しない。誤りの修正結果は [指摘票](ISSUE_RECORD.csv) に残す。

**判定状況**　[採点表](QUALITY_SCORE.md) と [要件対応表](REQUIREMENTS_TRACEABILITY.md) を参照。正式採点、外部の全件監修、第三者攻略、実機票、7日追跡は未取得。暫定43点。80点品質の表示や公開は保留する。
