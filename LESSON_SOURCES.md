# 教材・定跡・詰将棋ルールの参照元

このアプリの教材データは、以下を参照して初心者向けに短い手順へ再構成しています。

## 基本ルール・表記

- 日本将棋連盟「駒の動かし方」
  - https://www.shogi.or.jp/knowledge/shogi/02.html
  - 持ち駒を打つ、成る/不成、駒を取る基本ルールを参照。
- 日本将棋連盟「王手と詰み」
  - https://www.shogi.or.jp/knowledge/shogi/04.html
  - 王手、合い駒、詰みの基本説明を参照。
- 日本将棋連盟「棋譜の表記方法」
  - https://www.shogi.or.jp/faq/kihuhyouki.html
  - 「同」「右/左」「上/寄/引」「成/不成/打」の考え方を参照。

## 定跡

- 日本将棋連盟 将棋コラム「人気抜群の四間飛車を知る。まずは美濃囲いを作ってみよう！」
  - https://www.shogi.or.jp/column/2016/11/21_1_12_3.html
  - 四間飛車から美濃囲いへ進む基本手順を参照。
- 居飛車党宣言！「矢倉の駒組み（基本の32手）」
  - https://www.koichi.jp/shogi/yagura/basis.php
  - 矢倉の序盤駒組み、7八金、6九玉、7七銀などの骨格を参照。
- 将棋大図書館「相掛かり棒銀の定跡」
  - https://www.shogilounge.com/entry/2018/01/19/164024
  - 棒銀が基本的な攻め方であること、2七銀/3六銀/2六銀型の考え方を参照。

## 詰将棋

- 詰将棋工房「詰将棋のルール」
  - https://tsume-kobo.org/d_ttmfaq/faq_rule.html
  - 攻方は王手の連続、受方は長く逃げる、その他は将棋ルールに準じる、という入門向けルールを参照。
- 詰将棋解答選手権 2025 オンライン会場「詰将棋のルール」
  - https://shogi-problem.org/2025/onlineBC/
  - 玉方が未使用駒を合駒として使えること、最長手順を選ぶことなどを参照。
- GNU Shogi Manual「Mating problems」
  - https://www.gnu.org/software/gnushogi/manual/Mating-problems.html
  - 玉方が盤上と攻方持駒以外の全駒を持つこと、攻方は王手を続けること、正解手順は一つであることを参照。
- Toshi's Shogi and Chess Page「Tsume Shogi」
  - https://seki.webmasters.gr.jp/en/tsume.html
  - 玉方は最長手順を選ぶこと、攻方持駒を使い切る考え方などを参照。
- Kifu for JS「詰将棋モード」
  - https://kifu-for-js.81.la/docs/options/tsume/
  - 玉方の持駒表示、出典表示、詰将棋表示モードの考え方を参照。
- 詰将棋工房「詰将棋の著作権について」
  - https://tsume-kobo.org/d_ttmfaq/faq_cprt.html
  - 創作詰将棋の転載・再配布は慎重に扱うべきものとして参照。

現在収録している詰将棋問題は、既存問題の再配布ライセンスが明確なものを確認できなかったため、上記ルールを参考にしたアプリ内オリジナル問題です。1手詰/3手詰/5手詰はいずれも玉方の未表示駒を持ち駒として補完し、合法手生成で「王手になるか」「玉方の全応手後も詰むか」「初手が一意か」「宣言手数より短い詰みがないか」を検証しています。
