# Wikidot Linter

完全クライアントサイドで動作する Wikidot 構文チェッカーです。入力されたソースはすべてブラウザ内で処理され、外部サーバーへ送信されません。

## 主な機能

- **AST ベース構文チェック**（`@wdprlib/parser`）: 閉じタグ漏れ・ブロック構文エラーを検出
- **Wikidot 構文の落とし穴検査 & ワンクリック修正**:
  - 引用行の `>` 直後スペース抜け・強制改行 ` _` の末尾空白・単独行必須ブロックタグの前後文字や余分な空白
  - `[[collapsible]]` ネスト、`[[code]]` 内行頭 `[[include]]`、`ListPages`/`ListUsers` 内の生 `[[html]]`/`[[code]]`、`order="... asc"`、`[[module CSS]]` `@import url()` 内の未エスケープ `&`、`[[embedaudio]]`、複数 `ListPages` の `urlAttrPrefix` 未指定
- **書式規約の検査 & 自動修正**（SCP-JP の記事標準テンプレートガイドに基づく。`SCP-JP` プロファイルで既定 ON）
- **「ここは無視」の指示**: 文書内のコメント `[!-- wdlint-disable-line ... --]` などで、どの指摘も無視できる。指摘の「無視」ボタンが行末に追加する
- **対象サイトプロファイル切替（`SCP-JP` 既定 / `SCP-EN` / `汎用 Wikidot`）**:
  - `SCP-JP` / `SCP-EN` プロファイルでは他サイトインクルード（`:scp-wiki:` ↔ `:scp-jp:`）検知・置換、クレジットモジュール整合性チェック、サイト運用・CSS ポリシー検査（SCP-JP での単独 `[[module Rate]]` 禁止・`jstyles` 導入時のプレーン `{{...}}` 注意・`audio-player` の `autoplay`・構文内 `http://` リソース）を有効化
  - `汎用 Wikidot` では構文エラー・全角文字・Wikidot 汎用落とし穴のみを検査し、サイト固有ルールの誤検知を防止
  - ルール別 ON/OFF による個別上書きに対応
- **構文の色分け**: ブロック・モジュール・インクルード・リンク・見出し・リスト・表・コメント・コード領域をソース欄で色分け（ライト・ダーク対応）
- **非破壊フォーマッタ**: `[[code]]`・`[[module CSS]]`・`[[html]]`・コメント・`> ` 引用段落・` _` 強制改行・ネストリスト・行頭必須構文を保護した安全な整形
- **本文文字数カウント**: `@wdprlib/ast` 基準（クレジット・ルビ除外、選択範囲併記）
- **日英 L10n & カラーテーマ切替**: 日本語 / English 切替およびシステム連動・ライト・ダーク切替
- **サンプル読込 & 修正済みソースのワンクリックコピー**

## 書式規約

構文としては正しいが、SCP-JP の記事標準テンプレートガイド（`standard-template`）の書式に従っていないものを検査します。`SCP-JP` プロファイルで既定 ON で、ほかのプロファイルでは画面のチェックボックス「書式規約」で有効にできます。

| code | 重大度 | 検出 | 自動修正 |
|---|---|---|---|
| `label-colon-space` | 警告 | `**説明:**本文` のように、ラベル（アイテム番号・オブジェクトクラス・特別収容プロトコル・説明・補遺）のコロンの後ろに半角空白が無い。全角コロン、全角スペース | 半角のコロンと半角空白に修正 |
| `fullwidth-number` | 警告 | `SCP-１７３-JP`・`サイト-８１`・`レベル３` の全角数字、全角ハイフン | 半角に修正 |
| `redaction-char` | 警告 | `■■■` など 2 文字以上続く黒塗り | `█` に置換（同じ長さ） |
| `blank-line-before-label` | 警告 | ラベル行の直前が空行でない（前の行が `]]` で終わる画像ブロックなどは除く） | 空行を挿入 |
| `paragraph-indent` | 情報 | 行頭の全角スペース（段落頭の 1 字下げ） | 削除 |
| `punctuation` | 情報 | 日本語の直後の `，`・`．` | `、`・`。` に修正 |

コメント・コード・HTML・`@@`、`[[...]]` のタグ内、リンク、URL は対象外です。1 字下げと句読点は、公式ガイドが例外を認めているため、情報にしています。

## 無視の指示

どの指摘（構文エラー、落とし穴、サイト運用、書式規約）も、文書内の Wikidot コメントで無視できます。コメントは表示に影響しません。

```
本文 **説明:**テキスト [!-- wdlint-disable-line label-colon-space --]

[!-- wdlint-disable-next-line label-colon-space, fullwidth-number --]
**説明:**テキスト

[!-- wdlint-disable punctuation --]
（この範囲は無視）
[!-- wdlint-enable punctuation --]
```

- `wdlint-disable-line`: そのコメントがある行。`wdlint-disable-next-line`: 次の行。`wdlint-disable` から `wdlint-enable`: 範囲（`wdlint-enable` が無ければ文書の末尾まで）
- 指定は、指摘の `code`（画面の各指摘の文言ではなく、上の表の `code`）か、カテゴリ（`format-style`・`wikidot-pitfall`・`site-policy` など）で、カンマか空白で区切ります。省略するとすべての指摘が対象です
- 綴りを誤ったルール名は、情報の指摘（`unknown-rule`）になります
- 画面の各指摘の「無視」ボタンは、その行の末尾に `[!-- wdlint-disable-line <code> --]` を追加します（すでに指示があれば `code` を追記）。コード・HTML・CSS ブロックの中の行では、コメントがコードの一部になるため、ボタンは表示されません

## 免責事項

構文解析には `@wdprlib/parser` を使用しているため、実際の Wikidot の解釈・表示と異なる場合があります。

## 開発・検証

```bash
npm install
npm test
npm run build
npm run dev
```

## ライセンス

**AGPL-3.0-or-later**（詳細は `LICENSE` および `THIRD_PARTY_NOTICES.md` を参照してください）。
