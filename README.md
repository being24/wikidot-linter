# Wikidot Linter

完全クライアントサイドで動作する Wikidot 構文チェッカーです。入力されたソースはすべてブラウザ内で処理され、外部サーバーへ送信されません。

## 主な機能

- **AST ベース構文チェック**（`@wdprlib/parser`）: 閉じタグ漏れ・ブロック構文エラーを検出
- **Wikidot 構文の落とし穴検査 & ワンクリック修正**:
  - 引用行の `>` 直後スペース抜け・強制改行 ` _` の末尾空白・単独行必須ブロックタグの前後文字や余分な空白
  - `[[collapsible]]` ネスト、`[[code]]` 内行頭 `[[include]]`、`ListPages`/`ListUsers` 内の生 `[[html]]`/`[[code]]`、`order="... asc"`、`[[module CSS]]` `@import url()` 内の未エスケープ `&`、`[[embedaudio]]`、複数 `ListPages` の `urlAttrPrefix` 未指定
- **対象サイトプロファイル切替（`SCP-JP` 既定 / `SCP-EN` / `汎用 Wikidot`）**:
  - `SCP-JP` / `SCP-EN` プロファイルでは他サイトインクルード（`:scp-wiki:` ↔ `:scp-jp:`）検知・置換、クレジットモジュール整合性チェック、サイト運用・CSS ポリシー検査（SCP-JP での単独 `[[module Rate]]` 禁止・`jstyles` 導入時のプレーン `{{...}}` 注意・`audio-player` の `autoplay`・構文内 `http://` リソース）を有効化
  - `汎用 Wikidot` では構文エラー・全角文字・Wikidot 汎用落とし穴のみを検査し、サイト固有ルールの誤検知を防止
  - ルール別 ON/OFF による個別上書きに対応
- **構文の色分け**: ブロック・モジュール・インクルード・リンク・見出し・リスト・表・コメント・コード領域をソース欄で色分け（ライト・ダーク対応）
- **非破壊フォーマッタ**: `[[code]]`・`[[module CSS]]`・`[[html]]`・コメント・`> ` 引用段落・` _` 強制改行・ネストリスト・行頭必須構文を保護した安全な整形
- **本文文字数カウント**: `@wdprlib/ast` 基準（クレジット・ルビ除外、選択範囲併記）
- **日英 L10n & カラーテーマ切替**: 日本語 / English 切替およびシステム連動・ライト・ダーク切替
- **サンプル読込 & 修正済みソースのワンクリックコピー**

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
