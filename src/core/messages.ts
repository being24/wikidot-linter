export type SupportedLocale = "ja" | "en";

export interface Messages {
  readonly locale: SupportedLocale;
  readonly previewTitle: (fileName: string) => string;
  readonly noActiveFtmlEditor: string;
  readonly pasteNoHtmlOrText: string;
  readonly pasteConvertedInfo: string;
  readonly pasteAsFtmlLabel: string;
  readonly copiedAllInfo: (length: number) => string;
  readonly viewportMobileInfo: string;
  readonly viewportDesktopInfo: string;
  readonly syntaxPalettePlaceholder: string;
  readonly wordCountStatus: (total: number, selected?: number) => string;
  readonly wordCountTooltip: (total: number, selected?: number) => string;
  readonly lint: {
    readonly fullwidthSyntax: (found: string, replacement: string) => string;
    readonly crossSiteInclude: (includeTarget: string, targetSitePrefix: string) => string;
    readonly creditUnclosed: string;
    readonly creditUnmatchedEnd: string;
    readonly creditMissingField: (field: string) => string;
    readonly creditEmptyField: (field: string) => string;
    readonly fixFullwidthSingle: (replacement: string) => string;
    readonly fixFullwidthAll: string;
    readonly fixSiteIncludeSingle: (targetSitePrefix: string) => string;
    readonly fixSiteIncludeAll: (targetSitePrefix: string) => string;
    readonly quoteMissingSpace: string;
    readonly standaloneBlockTrailingSpace: (tag: string) => string;
    readonly standaloneBlockInlineText: (tag: string) => string;
    readonly forcedBreakTrailingSpace: string;
    readonly unclosedBracket: (found: string, expected: string) => string;
    readonly nestedCollapsible: string;
    readonly includeInCode: string;
    readonly includeTrailingSpace: string;
    readonly moduleEmbeddedBlock: (moduleName: string, blockTag: string) => string;
    readonly listPagesOrderAsc: string;
    readonly cssImportUnescapedAmp: string;
    readonly deprecatedEmbedAudio: string;
    readonly listPagesMissingUrlAttrPrefix: string;
    readonly scpJpStandaloneRate: string;
    readonly jstylesPlainTeletype: string;
    readonly audioPlayerAutoplay: string;
    readonly httpResourceInSyntax: (url: string) => string;
    readonly ignoreUnknownRule: (name: string) => string;
    readonly formatLabelColonSpace: (label: string) => string;
    readonly formatFullwidthNumber: (found: string, fixed: string) => string;
    readonly formatRedactionChar: string;
    readonly formatBlankLineBeforeLabel: (label: string) => string;
    readonly formatParagraphIndent: string;
    readonly formatPunctuation: (found: string, fixed: string) => string;
  };
  readonly parserDiagnostic: (code: string, fallbackMessage: string) => string;
  readonly preview: {
    readonly includePlaceholder: (target: string) => string;
    readonly creditTitle: string;
    readonly creditToggleShow: string;
    readonly creditToggleHide: string;
    readonly ratePlaceholder: string;
  };
}

export function resolveLocale(language: string): SupportedLocale {
  return language.toLowerCase().startsWith("ja") ? "ja" : "en";
}

const JA_PARSER_DIAGNOSTICS: Readonly<Record<string, string>> = {
  "unclosed-block": "閉じタグが見つからないブロック構文があります。",
  "inline-block-element": "ブロック要素の開始タグ直後に改行が必要です。",
  "unmatched-close-tag": "対応する開始タグのない閉じタグがあります。",
};

export function createMessages(language: string): Messages {
  const locale = resolveLocale(language);

  if (locale === "ja") {
    return {
      locale,
      previewTitle: (fileName) => `プレビュー: ${fileName}`,
      noActiveFtmlEditor: "プレビュー対象の Wikidot エディタが見つかりません。",
      pasteNoHtmlOrText: "変換対象の HTML または選択テキストがありません。",
      pasteConvertedInfo: "HTML を Wikidot 構文に変換して挿入しました。",
      pasteAsFtmlLabel: "HTML を Wikidot 構文として貼り付け",
      copiedAllInfo: (length) =>
        `ソース全文（${length.toLocaleString("ja-JP")}文字）をクリップボードにコピーしました。`,
      viewportMobileInfo: "プレビューをモバイル幅（390px）に切り替えました。",
      viewportDesktopInfo: "プレビューをデスクトップ幅に切り替えました。",
      syntaxPalettePlaceholder: "挿入または適用する Wikidot 構文を選択...",
      wordCountStatus: (total, selected) => {
        const base = `本文: ${total.toLocaleString("ja-JP")}文字`;
        if (selected != null) {
          return `${base} (選択: ${selected.toLocaleString("ja-JP")}文字)`;
        }
        return base;
      },
      wordCountTooltip: (total, selected) => {
        const lines = [
          `本文文字数（credit除外・@wdprlib/ast基準）: ${total.toLocaleString("ja-JP")}文字`,
        ];
        if (selected != null) {
          lines.push(`選択範囲: ${selected.toLocaleString("ja-JP")}文字`);
        }
        return lines.join("\n");
      },
      lint: {
        fullwidthSyntax: (found, replacement) =>
          `構文記号内に全角文字「${found}」が混入しています。半角「${replacement}」へ修正してください。`,
        crossSiteInclude: (includeTarget, targetSitePrefix) =>
          `他サイトのインクルード「${includeTarget}」が指定されています。「:${targetSitePrefix}:」への置換を検討してください。`,
        creditUnclosed:
          "クレジットモジュールの開始タグ（credit:start）に対応する終了タグ（credit:end）が見つかりません。",
        creditUnmatchedEnd:
          "対応する開始タグ（credit:start）がないクレジット終了タグ（credit:end）があります。",
        creditMissingField: (field) =>
          `Credit モジュールに必須項目「${field}」が記述されていません。`,
        creditEmptyField: (field) =>
          `Credit モジュールの必須項目「${field}」が空欄です。`,
        fixFullwidthSingle: (replacement) => `半角「${replacement}」に置換`,
        fixFullwidthAll: "ドキュメント内の構文全角文字を一括で半角に置換",
        fixSiteIncludeSingle: (targetSitePrefix) => `「:${targetSitePrefix}:」に置換`,
        fixSiteIncludeAll: (targetSitePrefix) =>
          `ドキュメント内の他サイトインクルードをすべて「:${targetSitePrefix}:」に置換`,
        quoteMissingSpace:
          "引用行の「>」の直後に半角スペースがありません。Wikidot ではスペースが無いと引用として認識されません（空行も「> 」が必要です）。",
        standaloneBlockTrailingSpace: (tag) =>
          `単独行必須タグ「${tag}」の行末に余分な空白があります。Wikidot では行末スペースでもブロック構文が壊れるため削除してください。`,
        standaloneBlockInlineText: (tag) =>
          `単独行必須タグ「${tag}」と同じ行に他の文字があります。前後に改行を入れて単独行に配置してください。`,
        includeTrailingSpace:
          "[[include]] の「]]」の後ろに空白があります。include が展開されず、以降の表示が壊れることがあります。",
        unclosedBracket: (found, expected) => `閉じ括弧が足りません: "${found}" は "${expected}" で閉じます。`,
        forcedBreakTrailingSpace:
          "強制改行「 _」の後ろに余分な空白があります。行末が「_」で終わらないと改行が機能しません。",
        nestedCollapsible:
          "[[collapsible]] はネストできません。多重の折りたたみには Colmod（component:coltop / colend）を使用してください。",
        includeInCode:
          "[[code]] ブロック内でも行頭の [[include]] は Wikidot に展開されます。コード例として残す場合は行頭に半角スペースを1つ入れてください。",
        moduleEmbeddedBlock: (moduleName, blockTag) =>
          `[[module ${moduleName}]] 本文内に生の ${blockTag} を記述するとモジュールごと動作しません。`,
        listPagesOrderAsc:
          'ListPages の order に "asc" は指定できません（不正扱いとなり既定の created_at desc に戻ります）。昇順は "asc" を省略してください。',
        cssImportUnescapedAmp:
          '[[module CSS]] 内の @import url() にある「&」は &amp; に変換されて壊れます。「\\26 」（後ろに半角空白）でエスケープしてください。',
        deprecatedEmbedAudio:
          "[[embedaudio]] は Flash 前提のため現在機能しません。[[include :snippets:html5player |type=audio|url=...]] の使用を検討してください。",
        listPagesMissingUrlAttrPrefix:
          "同一ページ内に複数の ListPages がありますが urlAttrPrefix が未指定です。ページネーションや URL 引数が衝突する可能性があります。",
        scpJpStandaloneRate:
          "SCP-JP では単独の [[module Rate]] はルール上使用禁止です。[[include :scp-jp:credit:start]] / [[include :scp-jp:credit:end]] を使用してください。",
        jstylesPlainTeletype:
          "component:jstyles 導入時は {{...}} がルビ用レイアウトに再定義され、等幅表示になりません。等幅が必要な場合は component:ayu18 の .monoayu 等を使用してください。",
        audioPlayerAutoplay:
          "component:audio-player の autoplay は現在機能せず非推奨です。autoplay 指定の削除または snippets:html5player の使用を検討してください。",
        httpResourceInSyntax: (url) =>
          `構文内のリソース URL「${url}」に http:// が使われています。CSS ポリシーおよび混在コンテンツ回避のため https:// の使用を検討してください。`,
        ignoreUnknownRule: (name) =>
          `無視の指示に未知のルール名「${name}」があります。綴りを確認してください（ルール名は指摘の code か、カテゴリ名です）。`,
        formatLabelColonSpace: (label) =>
          `「**${label}:**」は、コロンを半角にし、その後ろに半角空白を置いてください（記事標準テンプレートガイド）。`,
        formatFullwidthNumber: (found, fixed) =>
          `「${found}」の番号やハイフンは半角で書いてください（${fixed}）。`,
        formatRedactionChar: "黒塗りには「█」を使用してください。",
        formatBlankLineBeforeLabel: (label) =>
          `「**${label}:**」の直前には空行を置いてください（記事標準テンプレートガイド）。`,
        formatParagraphIndent:
          "段落頭の 1 字下げ（全角スペース）は使わないでください。特別な意図がある場合は無視できます。",
        formatPunctuation: (found, fixed) =>
          `句読点は「、」「。」を使用してください（「${found}」→「${fixed}」）。`,
      },
      parserDiagnostic: (code, fallbackMessage) => {
        const translated = JA_PARSER_DIAGNOSTICS[code];
        return translated != null ? `${translated} (${fallbackMessage})` : fallbackMessage;
      },
      preview: {
        includePlaceholder: (target) => `インクルード未展開: ${target}`,
        creditTitle: "著作情報",
        creditToggleShow: "著作情報を表示",
        creditToggleHide: "著作情報を閉じる",
        ratePlaceholder: "評価: +0",
      },
    };
  }

  return {
    locale,
    previewTitle: (fileName) => `Preview: ${fileName}`,
    noActiveFtmlEditor: "No active Wikidot editor found.",
    pasteNoHtmlOrText: "No HTML or selected text available to convert.",
    pasteConvertedInfo: "Converted HTML to Wikidot markup and inserted.",
    pasteAsFtmlLabel: "Paste HTML as Wikidot",
    copiedAllInfo: (length) =>
      `Copied full source (${length.toLocaleString("en-US")} chars) to clipboard.`,
    viewportMobileInfo: "Switched preview to mobile width (390px).",
    viewportDesktopInfo: "Switched preview to desktop width.",
    syntaxPalettePlaceholder: "Select a Wikidot syntax action or template...",
    wordCountStatus: (total, selected) => {
      const base = `Body: ${total.toLocaleString("en-US")} chars`;
      if (selected != null) {
        return `${base} (Selected: ${selected.toLocaleString("en-US")})`;
      }
      return base;
    },
    wordCountTooltip: (total, selected) => {
      const lines = [
        `Body characters (excluding credit, @wdprlib/ast): ${total.toLocaleString("en-US")}`,
      ];
      if (selected != null) {
        lines.push(`Selection: ${selected.toLocaleString("en-US")}`);
      }
      return lines.join("\n");
    },
    lint: {
      fullwidthSyntax: (found, replacement) =>
        `Full-width character "${found}" found in syntax marker. Replace with "${replacement}".`,
      crossSiteInclude: (includeTarget, targetSitePrefix) =>
        `Cross-site include "${includeTarget}" detected. Consider replacing it with ":${targetSitePrefix}:".`,
      creditUnclosed:
        "Missing matching credit:end include for credit:start.",
      creditUnmatchedEnd:
        "Found credit:end include without a matching credit:start.",
      creditMissingField: (field) =>
        `Required credit module field "${field}" is missing.`,
      creditEmptyField: (field) =>
        `Required credit module field "${field}" is empty.`,
      fixFullwidthSingle: (replacement) => `Replace with "${replacement}"`,
      fixFullwidthAll: "Replace all full-width syntax characters in document",
      fixSiteIncludeSingle: (targetSitePrefix) => `Replace with ":${targetSitePrefix}:"`,
      fixSiteIncludeAll: (targetSitePrefix) =>
        `Replace all cross-site includes with ":${targetSitePrefix}:" in document`,
      quoteMissingSpace:
        'Missing a space immediately after ">" in blockquote. Wikidot requires "> " (including blank quote lines).',
      standaloneBlockTrailingSpace: (tag) =>
        `Trailing whitespace after standalone block tag "${tag}". Wikidot requires block tags to occupy a line with no trailing spaces.`,
      standaloneBlockInlineText: (tag) =>
        `Standalone block tag "${tag}" shares a line with other text. Place it on its own line.`,
      includeTrailingSpace:
        'Trailing whitespace after "]]" of [[include]]. Wikidot does not expand the include, which can break the rest of the page.',
      unclosedBracket: (found, expected) => `Missing closing bracket: "${found}" must end with "${expected}".`,
      forcedBreakTrailingSpace:
        'Trailing whitespace after forced line break " _". The line must end immediately with "_".',
      nestedCollapsible:
        "Nested [[collapsible]] blocks are not supported by Wikidot. Use Colmod (component:coltop / colend) instead.",
      includeInCode:
        "Wikidot still parses [[include]] at column 0 even inside [[code]] blocks. Add a leading space to keep it literal.",
      moduleEmbeddedBlock: (moduleName, blockTag) =>
        `Embedding raw ${blockTag} directly inside [[module ${moduleName}]] breaks the entire module.`,
      listPagesOrderAsc:
        'ListPages order does not accept "asc" and silently falls back to "created_at desc". Omit "asc" for ascending order.',
      cssImportUnescapedAmp:
        'Unescaped "&" in @import url() inside [[module CSS]] is encoded as "&amp;" and breaks the URL. Escape it as "\\26 " (with a trailing space).',
      deprecatedEmbedAudio:
        "[[embedaudio]] relies on Flash and no longer works. Consider [[include :snippets:html5player |type=audio|url=...]].",
      listPagesMissingUrlAttrPrefix:
        "Multiple ListPages modules share this page without urlAttrPrefix, which causes pagination and URL argument collisions.",
      scpJpStandaloneRate:
        "Standalone [[module Rate]] is prohibited on SCP-JP. Use [[include :scp-jp:credit:start]] / [[include :scp-jp:credit:end]].",
      jstylesPlainTeletype:
        "With component:jstyles enabled, {{...}} is repurposed for ruby layout and is no longer monospace. Use component:ayu18 (.monoayu) for monospace text.",
      audioPlayerAutoplay:
        "autoplay in component:audio-player no longer works and is discouraged. Remove autoplay or use snippets:html5player.",
      httpResourceInSyntax: (url) =>
        `Resource URL "${url}" uses http://. Use https:// to comply with CSS policy and avoid mixed-content issues.`,
      ignoreUnknownRule: (name) =>
        `The ignore directive names an unknown rule "${name}". Check the spelling (a rule name is an issue code or a rule category).`,
      formatLabelColonSpace: (label) =>
        `Use a half-width colon and one half-width space after "**${label}:**" (SCP-JP standard article template).`,
      formatFullwidthNumber: (found, fixed) =>
        `Write the number and hyphen of "${found}" in half-width characters (${fixed}).`,
      formatRedactionChar: 'Use "█" for redaction.',
      formatBlankLineBeforeLabel: (label) =>
        `Put a blank line before "**${label}:**" (SCP-JP standard article template).`,
      formatParagraphIndent:
        "Do not indent a paragraph with a full-width space. Ignore this when it is intentional.",
      formatPunctuation: (found, fixed) =>
        `Use "、" and "。" as Japanese punctuation ("${found}" → "${fixed}").`,
    },
    parserDiagnostic: (_code, fallbackMessage) => fallbackMessage,
    preview: {
      includePlaceholder: (target) => `Unresolved include: ${target}`,
      creditTitle: "Credit",
      creditToggleShow: "Show Credit",
      creditToggleHide: "Hide Credit",
      ratePlaceholder: "Rating: +0",
    },
  };
}
