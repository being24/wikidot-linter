import {
  createEditHistory,
  recordSnapshot,
  redoHistory,
  undoHistory,
  type EditHistoryState,
  type EditorSnapshot,
} from "../core/editHistory";
import { formatWikidot } from "../core/formatterCore";
import { applyIgnore } from "../core/ignoreDirectives";
import { highlightSource } from "../core/highlight";
import {
  detectInitialLocale,
  getUiStrings,
  LOCALE_STORAGE_KEY,
  parseStoredLocale,
  type UiStrings,
} from "../core/i18n";
import {
  analyzeDocument,
  type LintConfig,
  type LintIssue,
} from "../core/linterCore";
import type { SupportedLocale } from "../core/messages";
import {
  DEFAULT_SITE_PROFILE,
  getSiteProfile,
  parseSiteProfileId,
  PROFILE_STORAGE_KEY,
  type SiteProfileId,
} from "../core/profiles";
import { buildLineIndex } from "../core/protectedRanges";
import {
  applyAllFixes,
  applySingleFix,
  lineColumnToOffset,
} from "../core/quickFix";
import { SAMPLE_DOCUMENTS } from "../core/samples";
import {
  formatSystemThemeLabel,
  parseThemePreference,
  THEME_STORAGE_KEY,
  toMetaColorScheme,
  toStorageValue,
  type ThemePreference,
} from "../core/theme";
import { countBodyCharacters } from "../core/wordCounterCore";
import "./styles.css";

interface DomRefs {
  readonly localeSelectLabel: HTMLElement;
  readonly localeSelect: HTMLSelectElement;
  readonly themeSelectLabel: HTMLElement;
  readonly themeSelect: HTMLSelectElement;
  readonly themeOptionSystem: HTMLOptionElement;
  readonly themeOptionLight: HTMLOptionElement;
  readonly themeOptionDark: HTMLOptionElement;
  readonly sampleSelectLabel: HTMLElement;
  readonly sampleSelect: HTMLSelectElement;
  readonly sampleOptionPlaceholder: HTMLOptionElement;
  readonly btnFormat: HTMLButtonElement;
  readonly btnFixAll: HTMLButtonElement;
  readonly btnClear: HTMLButtonElement;
  readonly btnCopy: HTMLButtonElement;
  readonly copyStatus: HTMLElement;
  readonly editorHeading: HTMLElement;
  readonly sourceInput: HTMLTextAreaElement;
  readonly lineGutter: HTMLElement;
  readonly highlightLayer: HTMLElement;
  readonly metricChars: HTMLElement;
  readonly metricSelection: HTMLElement;
  readonly metricLines: HTMLElement;
  readonly diagnosticsHeading: HTMLElement;
  readonly issueSummary: HTMLElement;
  readonly profileSelectLabel: HTMLElement;
  readonly profileSelect: HTMLSelectElement;
  readonly profileOptionGeneric: HTMLOptionElement;
  readonly profileOptionScpJp: HTMLOptionElement;
  readonly profileOptionScpEn: HTMLOptionElement;
  readonly rulesSummary: HTMLElement;
  readonly diagnosticsBody: HTMLElement;
  readonly ruleParser: HTMLInputElement;
  readonly ruleParserLabel: HTMLElement;
  readonly ruleFullwidth: HTMLInputElement;
  readonly ruleFullwidthLabel: HTMLElement;
  readonly rulePitfalls: HTMLInputElement;
  readonly rulePitfallsLabel: HTMLElement;
  readonly ruleCrossSiteToggle: HTMLElement;
  readonly ruleCrossSite: HTMLInputElement;
  readonly ruleCrossSiteLabel: HTMLElement;
  readonly ruleCredit: HTMLInputElement;
  readonly ruleCreditLabel: HTMLElement;
  readonly ruleSitePolicyToggle: HTMLElement;
  readonly ruleSitePolicy: HTMLInputElement;
  readonly ruleSitePolicyLabel: HTMLElement;
  readonly ruleFormat: HTMLInputElement;
  readonly ruleFormatLabel: HTMLElement;
  readonly footerPrivacy: HTMLElement;
  readonly footerDisclaimerPrefix: HTMLElement;
  readonly footerDisclaimerSuffix: HTMLElement;
}

function getElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (el == null) {
    throw new Error(`Required element #${id} was not found.`);
  }
  return el as T;
}

const dom: DomRefs = {
  localeSelectLabel: getElement<HTMLElement>("locale-select-label"),
  localeSelect: getElement<HTMLSelectElement>("locale-select"),
  themeSelectLabel: getElement<HTMLElement>("theme-select-label"),
  themeSelect: getElement<HTMLSelectElement>("theme-select"),
  themeOptionSystem: getElement<HTMLOptionElement>("theme-option-system"),
  themeOptionLight: getElement<HTMLOptionElement>("theme-option-light"),
  themeOptionDark: getElement<HTMLOptionElement>("theme-option-dark"),
  sampleSelectLabel: getElement<HTMLElement>("sample-select-label"),
  sampleSelect: getElement<HTMLSelectElement>("sample-select"),
  sampleOptionPlaceholder: getElement<HTMLOptionElement>("sample-option-placeholder"),
  btnFormat: getElement<HTMLButtonElement>("btn-format"),
  btnFixAll: getElement<HTMLButtonElement>("btn-fix-all"),
  btnClear: getElement<HTMLButtonElement>("btn-clear"),
  btnCopy: getElement<HTMLButtonElement>("btn-copy"),
  copyStatus: getElement<HTMLElement>("copy-status"),
  editorHeading: getElement<HTMLElement>("editor-heading"),
  sourceInput: getElement<HTMLTextAreaElement>("source-input"),
  lineGutter: getElement<HTMLElement>("line-gutter"),
  highlightLayer: getElement<HTMLElement>("highlight-layer"),
  metricChars: getElement<HTMLElement>("metric-chars"),
  metricSelection: getElement<HTMLElement>("metric-selection"),
  metricLines: getElement<HTMLElement>("metric-lines"),
  diagnosticsHeading: getElement<HTMLElement>("diagnostics-heading"),
  issueSummary: getElement<HTMLElement>("issue-summary"),
  profileSelectLabel: getElement<HTMLElement>("profile-select-label"),
  profileSelect: getElement<HTMLSelectElement>("profile-select"),
  profileOptionGeneric: getElement<HTMLOptionElement>("profile-option-generic"),
  profileOptionScpJp: getElement<HTMLOptionElement>("profile-option-scp-jp"),
  profileOptionScpEn: getElement<HTMLOptionElement>("profile-option-scp-en"),
  rulesSummary: getElement<HTMLElement>("rules-summary"),
  diagnosticsBody: getElement<HTMLElement>("diagnostics-body"),
  ruleParser: getElement<HTMLInputElement>("rule-parser"),
  ruleParserLabel: getElement<HTMLElement>("rule-parser-label"),
  ruleFullwidth: getElement<HTMLInputElement>("rule-fullwidth"),
  ruleFullwidthLabel: getElement<HTMLElement>("rule-fullwidth-label"),
  rulePitfalls: getElement<HTMLInputElement>("rule-pitfalls"),
  rulePitfallsLabel: getElement<HTMLElement>("rule-pitfalls-label"),
  ruleCrossSiteToggle: getElement<HTMLElement>("rule-cross-site-toggle"),
  ruleCrossSite: getElement<HTMLInputElement>("rule-cross-site"),
  ruleCrossSiteLabel: getElement<HTMLElement>("rule-cross-site-label"),
  ruleCredit: getElement<HTMLInputElement>("rule-credit"),
  ruleCreditLabel: getElement<HTMLElement>("rule-credit-label"),
  ruleSitePolicyToggle: getElement<HTMLElement>("rule-site-policy-toggle"),
  ruleSitePolicy: getElement<HTMLInputElement>("rule-site-policy"),
  ruleSitePolicyLabel: getElement<HTMLElement>("rule-site-policy-label"),
  ruleFormat: getElement<HTMLInputElement>("rule-format"),
  ruleFormatLabel: getElement<HTMLElement>("rule-format-label"),
  footerPrivacy: getElement<HTMLElement>("footer-privacy"),
  footerDisclaimerPrefix: getElement<HTMLElement>("footer-disclaimer-prefix"),
  footerDisclaimerSuffix: getElement<HTMLElement>("footer-disclaimer-suffix"),
};

let currentLocale: SupportedLocale = "ja";
let currentProfile: SiteProfileId = DEFAULT_SITE_PROFILE;
let currentIssues: LintIssue[] = [];
let debounceTimer: number | undefined;
let copyStatusTimer: number | undefined;
let isComposing = false;
let editHistory: EditHistoryState = createEditHistory({
  value: dom.sourceInput.value,
  selectionStart: dom.sourceInput.selectionStart,
  selectionEnd: dom.sourceInput.selectionEnd,
});

const darkModeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

function ui(): UiStrings {
  return getUiStrings(currentLocale);
}

function readInitialLocale(): SupportedLocale {
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    stored = null;
  }
  return detectInitialLocale(stored, navigator.language);
}

function writeStoredLocale(locale: SupportedLocale): void {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Storage access may be restricted in private browsing contexts.
  }
}

function readInitialProfile(): SiteProfileId {
  try {
    return parseSiteProfileId(window.localStorage.getItem(PROFILE_STORAGE_KEY));
  } catch {
    return DEFAULT_SITE_PROFILE;
  }
}

function writeStoredProfile(profile: SiteProfileId): void {
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, profile);
  } catch {
    // Storage access may be restricted in private browsing contexts.
  }
}

function applyProfileToRules(profile: SiteProfileId): void {
  const spec = getSiteProfile(profile);
  const supportsSiteSpecific = spec.targetSitePrefix != null;

  dom.profileSelect.value = profile;
  dom.ruleParser.checked = spec.defaultRules.parserDiagnostics;
  dom.ruleFullwidth.checked = spec.defaultRules.fullwidthInSyntax;
  dom.rulePitfalls.checked = spec.defaultRules.wikidotPitfalls;
  dom.ruleCrossSite.checked = spec.defaultRules.crossSiteInclude;
  dom.ruleCrossSite.disabled = !supportsSiteSpecific;
  dom.ruleCrossSiteToggle.classList.toggle("is-disabled", !supportsSiteSpecific);
  dom.ruleCredit.checked = spec.defaultRules.creditModule;
  dom.ruleSitePolicy.checked = spec.defaultRules.sitePolicy;
  dom.ruleSitePolicy.disabled = !supportsSiteSpecific;
  dom.ruleSitePolicyToggle.classList.toggle("is-disabled", !supportsSiteSpecific);
  dom.ruleFormat.checked = spec.defaultRules.formatStyle;
  dom.ruleCrossSiteLabel.textContent = ui().ruleCrossSiteInclude(profile);
  dom.ruleSitePolicyLabel.textContent = ui().ruleSitePolicy(profile);
}

function setProfile(profile: SiteProfileId, persist: boolean): void {
  currentProfile = profile;
  if (persist) {
    writeStoredProfile(profile);
  }
  applyProfileToRules(profile);
  runAnalysisNow();
}

function applyLocaleChrome(): void {
  const t = ui();
  document.documentElement.lang = t.locale;
  document.title = t.pageTitle;

  dom.localeSelectLabel.textContent = t.languageLabel;
  dom.localeSelect.setAttribute("aria-label", t.languageLabel);
  dom.localeSelect.value = t.locale;

  dom.themeSelectLabel.textContent = t.themeLabel;
  dom.themeSelect.setAttribute("aria-label", t.themeLabel);
  dom.themeOptionSystem.textContent = formatSystemThemeLabel(
    darkModeMediaQuery.matches,
    t.locale,
  );
  dom.themeOptionLight.textContent = t.themeLight;
  dom.themeOptionDark.textContent = t.themeDark;

  dom.sampleSelectLabel.textContent = t.sampleLabel;
  dom.sampleSelect.setAttribute("aria-label", t.sampleLabel);
  dom.sampleOptionPlaceholder.textContent = t.samplePlaceholder;
  populateSamples();

  dom.btnFormat.textContent = t.btnFormat;
  dom.btnClear.textContent = t.btnClear;
  dom.btnCopy.textContent = t.btnCopy;

  dom.editorHeading.textContent = t.editorHeading;
  dom.sourceInput.setAttribute("aria-label", t.editorAriaLabel);

  dom.diagnosticsHeading.textContent = t.diagnosticsHeading;
  dom.profileSelectLabel.textContent = t.profileLabel;
  dom.profileSelect.setAttribute("aria-label", t.profileLabel);
  dom.profileOptionGeneric.textContent = t.profileNames.generic;
  dom.profileOptionScpJp.textContent = t.profileNames["scp-jp"];
  dom.profileOptionScpEn.textContent = t.profileNames["scp-en"];
  dom.rulesSummary.textContent = t.rulesSummary;
  dom.ruleParserLabel.textContent = t.ruleParser;
  dom.ruleFullwidthLabel.textContent = t.ruleFullwidth;
  dom.rulePitfallsLabel.textContent = t.rulePitfalls;
  dom.ruleCrossSiteLabel.textContent = t.ruleCrossSiteInclude(currentProfile);
  dom.ruleCreditLabel.textContent = t.ruleCredit;
  dom.ruleSitePolicyLabel.textContent = t.ruleSitePolicy(currentProfile);
  dom.ruleFormatLabel.textContent = t.ruleFormat;

  dom.footerPrivacy.textContent = t.footerPrivacy;
  dom.footerDisclaimerPrefix.textContent = t.footerDisclaimerPrefix;
  dom.footerDisclaimerSuffix.textContent = t.footerDisclaimerSuffix;
}

function setLocale(locale: SupportedLocale, persist: boolean): void {
  currentLocale = locale;
  if (persist) {
    writeStoredLocale(locale);
  }
  dom.copyStatus.textContent = "";
  applyLocaleChrome();
  runAnalysisNow();
}

function readStoredThemePreference(): ThemePreference {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return "system";
  }
}

function writeStoredThemePreference(preference: ThemePreference): void {
  try {
    const value = toStorageValue(preference);
    if (value == null) {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, value);
    }
  } catch {
    // Storage access may be restricted in private browsing contexts.
  }
}

function applyThemeToMeta(preference: ThemePreference): void {
  let meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta == null) {
    meta = document.createElement("meta");
    meta.name = "color-scheme";
    document.head.appendChild(meta);
  }
  meta.content = toMetaColorScheme(preference);
}

function syncThemeUi(preference: ThemePreference): void {
  dom.themeSelect.value = preference;
  dom.themeOptionSystem.textContent = formatSystemThemeLabel(
    darkModeMediaQuery.matches,
    currentLocale,
  );
}

function initializeTheme(): void {
  const preference = readStoredThemePreference();
  applyThemeToMeta(preference);
  syncThemeUi(preference);
}

function readLintConfig(): LintConfig {
  const spec = getSiteProfile(currentProfile);
  const supportsSiteSpecific = spec.targetSitePrefix != null;
  return {
    enable: true,
    parserDiagnostics: dom.ruleParser.checked,
    fullwidthInSyntax: dom.ruleFullwidth.checked,
    wikidotPitfalls: dom.rulePitfalls.checked,
    crossSiteInclude: dom.ruleCrossSite.checked && supportsSiteSpecific,
    creditModule: dom.ruleCredit.checked,
    sitePolicy: dom.ruleSitePolicy.checked && supportsSiteSpecific,
    formatStyle: dom.ruleFormat.checked,
    targetSitePrefix: spec.targetSitePrefix,
    foreignSitePrefixes: spec.foreignSitePrefixes,
  };
}

function populateSamples(): void {
  const t = ui();
  while (dom.sampleSelect.options.length > 1) {
    dom.sampleSelect.remove(1);
  }
  for (const sample of SAMPLE_DOCUMENTS) {
    const option = document.createElement("option");
    option.value = sample.id;
    option.textContent = t.sampleNames[sample.id] ?? sample.label;
    dom.sampleSelect.appendChild(option);
  }
  dom.sampleSelect.value = "";
}

function captureSnapshot(): EditorSnapshot {
  return {
    value: dom.sourceInput.value,
    selectionStart: dom.sourceInput.selectionStart,
    selectionEnd: dom.sourceInput.selectionEnd,
  };
}

function recordCurrentSnapshot(coalesce: boolean): void {
  editHistory = recordSnapshot(editHistory, captureSnapshot(), {
    coalesce,
    now: Date.now(),
  });
}

function restoreSnapshot(snapshot: EditorSnapshot): void {
  const prevScrollTop = dom.sourceInput.scrollTop;
  dom.sourceInput.value = snapshot.value;
  dom.sourceInput.focus();
  const maxPos = snapshot.value.length;
  dom.sourceInput.setSelectionRange(
    Math.min(snapshot.selectionStart, maxPos),
    Math.min(snapshot.selectionEnd, maxPos),
  );
  dom.sourceInput.scrollTop = prevScrollTop;
  runAnalysisNow();
  syncEditorScroll();
}

function applyProgrammaticSourceChange(nextValue: string): void {
  if (nextValue === dom.sourceInput.value) {
    return;
  }
  recordCurrentSnapshot(false);
  const prevScrollTop = dom.sourceInput.scrollTop;
  dom.sourceInput.value = nextValue;
  dom.sourceInput.scrollTop = prevScrollTop;
  recordCurrentSnapshot(false);
  runAnalysisNow();
  syncEditorScroll();
}

function performUndo(): void {
  recordCurrentSnapshot(false);
  const transition = undoHistory(editHistory);
  editHistory = transition.state;
  if (transition.snapshot != null) {
    restoreSnapshot(transition.snapshot);
  }
}

function performRedo(): void {
  const transition = redoHistory(editHistory);
  editHistory = transition.state;
  if (transition.snapshot != null) {
    restoreSnapshot(transition.snapshot);
  }
}

function loadSampleById(id: string): void {
  const sample = SAMPLE_DOCUMENTS.find((item) => item.id === id);
  if (sample == null) {
    return;
  }
  if (sample.recommendedProfile !== currentProfile) {
    currentProfile = sample.recommendedProfile;
    writeStoredProfile(currentProfile);
    applyProfileToRules(currentProfile);
  }
  dom.sampleSelect.value = "";
  applyProgrammaticSourceChange(sample.source);
}

function getSelectedText(): string | undefined {
  const { selectionStart, selectionEnd, value } = dom.sourceInput;
  if (selectionEnd > selectionStart) {
    return value.slice(selectionStart, selectionEnd);
  }
  return undefined;
}

function renderMetrics(source: string): void {
  const t = ui();
  const counts = countBodyCharacters(source, getSelectedText());
  const lineCount = source.length === 0 ? 1 : source.split("\n").length;

  dom.metricChars.textContent = t.metricBodyChars(counts.total);
  dom.metricLines.textContent = t.metricLines(lineCount);

  if (counts.selected != null) {
    dom.metricSelection.textContent = t.metricSelectionChars(counts.selected);
    dom.metricSelection.hidden = false;
  } else {
    dom.metricSelection.hidden = true;
  }
}

function syncEditorScroll(): void {
  dom.lineGutter.scrollTop = dom.sourceInput.scrollTop;
  dom.highlightLayer.scrollTop = dom.sourceInput.scrollTop;
  dom.highlightLayer.scrollLeft = dom.sourceInput.scrollLeft;
}

// textarea の文字は透明なので、入力のたびに同期して描き直す（遅れると入力直後の文字が見えない）
function renderHighlight(source: string): void {
  const fragment = document.createDocumentFragment();
  let cursor = 0;
  for (const span of highlightSource(source)) {
    if (span.start > cursor) {
      fragment.append(source.slice(cursor, span.start));
    }
    const element = document.createElement("span");
    element.className = `hl-${span.kind}`;
    element.textContent = source.slice(span.start, span.end);
    fragment.append(element);
    cursor = span.end;
  }
  // 末尾が改行だけだと pre が最終行を描画せず、textarea と高さがずれる
  fragment.append(source.slice(cursor) + (source.endsWith("\n") ? " " : ""));
  dom.highlightLayer.replaceChildren(fragment);
  syncEditorScroll();
}

function renderGutter(source: string, issues: readonly LintIssue[]): void {
  const lineCount = source.length === 0 ? 1 : source.split("\n").length;
  const lineSeverity = new Map<number, "error" | "warning">();

  for (const issue of issues) {
    const line = issue.start.line;
    const prev = lineSeverity.get(line);
    if (issue.severity === "error") {
      lineSeverity.set(line, "error");
    } else if (prev == null && issue.severity === "warning") {
      lineSeverity.set(line, "warning");
    }
  }

  const fragment = document.createDocumentFragment();
  for (let i = 0; i < lineCount; i += 1) {
    const div = document.createElement("div");
    div.className = "gutter-line";
    const sev = lineSeverity.get(i);
    if (sev === "error") {
      div.classList.add("has-error");
    } else if (sev === "warning") {
      div.classList.add("has-warning");
    }
    div.textContent = String(i + 1);
    fragment.appendChild(div);
  }

  dom.lineGutter.replaceChildren(fragment);
  syncEditorScroll();
}

function renderSummary(source: string, issues: readonly LintIssue[]): void {
  dom.issueSummary.replaceChildren();
  if (source.trim().length === 0) {
    return;
  }

  const t = ui();
  const errorCount = issues.filter((i) => i.severity === "error").length;
  const warningCount = issues.filter((i) => i.severity === "warning").length;
  const infoCount = issues.filter((i) => i.severity === "info").length;

  const appendCounter = (kind: "error" | "warning" | "info", text: string): void => {
    const span = document.createElement("span");
    span.className = "summary-item";
    const dot = document.createElement("span");
    dot.className = `status-dot ${kind}`;
    dot.setAttribute("aria-hidden", "true");
    span.appendChild(dot);
    span.appendChild(document.createTextNode(text));
    dom.issueSummary.appendChild(span);
  };

  appendCounter("error", t.summaryError(errorCount));
  appendCounter("warning", t.summaryWarning(warningCount));
  if (infoCount > 0) {
    appendCounter("info", t.summaryInfo(infoCount));
  }
}

function jumpToIssue(issue: LintIssue): void {
  const source = dom.sourceInput.value;
  const index = buildLineIndex(source);
  const start = lineColumnToOffset(index, issue.start);
  const end = Math.max(start, lineColumnToOffset(index, issue.end));

  dom.sourceInput.focus();
  dom.sourceInput.setSelectionRange(start, end);

  const lineHeight = 13 * 1.65;
  const targetTop = Math.max(0, issue.start.line * lineHeight - dom.sourceInput.clientHeight / 3);
  dom.sourceInput.scrollTop = targetTop;
  syncEditorScroll();
  renderMetrics(source);
}

function renderDiagnostics(source: string, issues: readonly LintIssue[]): void {
  const t = ui();
  dom.diagnosticsBody.replaceChildren();

  if (source.trim().length === 0) {
    const box = document.createElement("div");
    box.className = "state-box";

    const row = document.createElement("div");
    row.className = "state-row";
    row.textContent = t.emptyPrompt;

    const sampleBtn = document.createElement("button");
    sampleBtn.type = "button";
    sampleBtn.className = "btn btn-secondary btn-sm";
    sampleBtn.textContent = t.emptyLoadSample;
    sampleBtn.addEventListener("click", () => {
      const target =
        SAMPLE_DOCUMENTS.find((s) => s.recommendedProfile === currentProfile) ??
        SAMPLE_DOCUMENTS[0];
      if (target != null) {
        loadSampleById(target.id);
      }
    });

    box.appendChild(row);
    box.appendChild(sampleBtn);
    dom.diagnosticsBody.appendChild(box);
    return;
  }

  if (issues.length === 0) {
    const box = document.createElement("div");
    box.className = "state-box";

    const row = document.createElement("div");
    row.className = "state-row";

    const dot = document.createElement("span");
    dot.className = "status-dot ok";
    dot.setAttribute("aria-hidden", "true");

    row.appendChild(dot);
    row.appendChild(document.createTextNode(t.noIssues));
    box.appendChild(row);
    dom.diagnosticsBody.appendChild(box);
    return;
  }

  const lines = source.split("\n");
  const list = document.createElement("ul");
  list.className = "issue-list";

  for (const issue of issues) {
    const item = document.createElement("li");
    item.className = `issue-card sev-${issue.severity}`;

    const head = document.createElement("div");
    head.className = "issue-head";

    const meta = document.createElement("div");
    meta.className = "issue-meta";

    const locBtn = document.createElement("button");
    locBtn.type = "button";
    locBtn.className = "issue-loc-btn";
    locBtn.textContent = `L${issue.start.line + 1}:${issue.start.character + 1}`;
    locBtn.addEventListener("click", () => jumpToIssue(issue));

    const sev = document.createElement("span");
    sev.className = `issue-sev-label sev-${issue.severity}`;
    sev.textContent = t.severityLabel(issue.severity);

    meta.appendChild(locBtn);
    meta.appendChild(sev);
    head.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "issue-actions";

    if (issue.fix != null) {
      const fixBtn = document.createElement("button");
      fixBtn.type = "button";
      fixBtn.className = "btn btn-secondary btn-sm";
      fixBtn.textContent = t.btnFixSingle;
      fixBtn.addEventListener("click", () => {
        applyProgrammaticSourceChange(applySingleFix(dom.sourceInput.value, issue));
      });
      actions.appendChild(fixBtn);
    }

    // コード・HTML・CSS ブロックの行では、コメントがコードの一部になるため無視の指示を追加できない
    const ignoredSource = applyIgnore(source, issue);
    if (ignoredSource != null && ignoredSource !== source) {
      const ignoreBtn = document.createElement("button");
      ignoreBtn.type = "button";
      ignoreBtn.className = "btn btn-secondary btn-sm";
      ignoreBtn.textContent = t.btnIgnore;
      ignoreBtn.title = t.btnIgnoreTitle;
      ignoreBtn.addEventListener("click", () => {
        const next = applyIgnore(dom.sourceInput.value, issue);
        if (next != null) {
          applyProgrammaticSourceChange(next);
        }
      });
      actions.appendChild(ignoreBtn);
    }

    if (actions.childElementCount > 0) {
      head.appendChild(actions);
    }

    const message = document.createElement("p");
    message.className = "issue-message";
    message.textContent = issue.message;

    item.appendChild(head);
    item.appendChild(message);

    const rawLine = lines[issue.start.line];
    if (rawLine != null && rawLine.trim().length > 0) {
      const snippet = document.createElement("pre");
      snippet.className = "issue-snippet";
      snippet.textContent = rawLine.length > 140 ? `${rawLine.slice(0, 140)}…` : rawLine;
      item.appendChild(snippet);
    }

    list.appendChild(item);
  }

  dom.diagnosticsBody.appendChild(list);
}

function updateActionButtons(source: string, issues: readonly LintIssue[]): void {
  const t = ui();
  const hasText = source.length > 0;
  const fixableCount = issues.filter((i) => i.fix != null).length;

  dom.btnCopy.disabled = !hasText;
  dom.btnFormat.disabled = !hasText;
  dom.btnClear.disabled = !hasText;
  dom.btnFixAll.disabled = fixableCount === 0;
  dom.btnFixAll.textContent = t.btnFixAll(fixableCount);
}

function runAnalysisNow(): void {
  const source = dom.sourceInput.value;
  currentIssues = analyzeDocument(source, readLintConfig(), currentLocale);
  renderMetrics(source);
  renderHighlight(source);
  renderGutter(source, currentIssues);
  renderSummary(source, currentIssues);
  renderDiagnostics(source, currentIssues);
  updateActionButtons(source, currentIssues);
}

function scheduleAnalysis(): void {
  if (debounceTimer != null) {
    window.clearTimeout(debounceTimer);
  }
  debounceTimer = window.setTimeout(() => {
    debounceTimer = undefined;
    runAnalysisNow();
  }, 150);
}

function showCopyStatus(text: string): void {
  dom.copyStatus.textContent = text;
  if (copyStatusTimer != null) {
    window.clearTimeout(copyStatusTimer);
  }
  copyStatusTimer = window.setTimeout(() => {
    dom.copyStatus.textContent = "";
    copyStatusTimer = undefined;
  }, 2000);
}

function bindEvents(): void {
  dom.localeSelect.addEventListener("change", () => {
    const next = parseStoredLocale(dom.localeSelect.value);
    if (next != null) {
      setLocale(next, true);
    }
  });

  dom.themeSelect.addEventListener("change", () => {
    const preference = parseThemePreference(dom.themeSelect.value);
    writeStoredThemePreference(preference);
    applyThemeToMeta(preference);
    syncThemeUi(preference);
  });

  dom.profileSelect.addEventListener("change", () => {
    setProfile(parseSiteProfileId(dom.profileSelect.value), true);
  });

  window.addEventListener("storage", (event) => {
    if (event.key === THEME_STORAGE_KEY || event.key === null) {
      const preference = parseThemePreference(event.newValue);
      applyThemeToMeta(preference);
      syncThemeUi(preference);
    }
    if (event.key === LOCALE_STORAGE_KEY || event.key === null) {
      const synced = detectInitialLocale(event.newValue, navigator.language);
      if (synced !== currentLocale) {
        setLocale(synced, false);
      }
    }
    if (event.key === PROFILE_STORAGE_KEY || event.key === null) {
      const syncedProfile = parseSiteProfileId(event.newValue);
      if (syncedProfile !== currentProfile) {
        setProfile(syncedProfile, false);
      }
    }
  });

  darkModeMediaQuery.addEventListener("change", () => {
    dom.themeOptionSystem.textContent = formatSystemThemeLabel(
      darkModeMediaQuery.matches,
      currentLocale,
    );
  });

  dom.sourceInput.addEventListener("compositionstart", () => {
    isComposing = true;
  });

  dom.sourceInput.addEventListener("compositionend", () => {
    isComposing = false;
    recordCurrentSnapshot(false);
    scheduleAnalysis();
  });

  dom.sourceInput.addEventListener("input", (event) => {
    if (!isComposing) {
      const inputType = event instanceof InputEvent ? event.inputType : "";
      const isDiscrete =
        inputType === "insertFromPaste" ||
        inputType === "deleteByCut" ||
        inputType === "insertFromDrop";
      recordCurrentSnapshot(!isDiscrete);
    }
    renderHighlight(dom.sourceInput.value);
    scheduleAnalysis();
  });

  window.addEventListener("keydown", (event) => {
    if (event.isComposing || isComposing || event.altKey) {
      return;
    }
    const mod = event.ctrlKey || event.metaKey;
    if (!mod) {
      return;
    }

    const key = event.key.toLowerCase();
    const isUndo = key === "z" && !event.shiftKey;
    const isRedo =
      (key === "z" && event.shiftKey) ||
      (key === "y" && !event.shiftKey && !event.metaKey);

    if (isUndo) {
      event.preventDefault();
      performUndo();
    } else if (isRedo) {
      event.preventDefault();
      performRedo();
    }
  });

  dom.sourceInput.addEventListener("scroll", () => {
    syncEditorScroll();
  });
  dom.sourceInput.addEventListener("select", () => renderMetrics(dom.sourceInput.value));
  dom.sourceInput.addEventListener("keyup", () => renderMetrics(dom.sourceInput.value));
  dom.sourceInput.addEventListener("mouseup", () => renderMetrics(dom.sourceInput.value));

  dom.sampleSelect.addEventListener("change", () => {
    if (dom.sampleSelect.value.length > 0) {
      loadSampleById(dom.sampleSelect.value);
    }
  });

  dom.btnFormat.addEventListener("click", () => {
    const formatted = formatWikidot(dom.sourceInput.value);
    if (formatted !== dom.sourceInput.value) {
      applyProgrammaticSourceChange(formatted);
    }
  });

  dom.btnFixAll.addEventListener("click", () => {
    const { text, appliedCount } = applyAllFixes(dom.sourceInput.value, currentIssues);
    if (appliedCount > 0) {
      applyProgrammaticSourceChange(text);
    }
  });

  dom.btnClear.addEventListener("click", () => {
    applyProgrammaticSourceChange("");
    dom.sourceInput.focus();
  });

  dom.btnCopy.addEventListener("click", async () => {
    const text = dom.sourceInput.value;
    if (text.length === 0) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      showCopyStatus(ui().copySuccess);
    } catch {
      dom.sourceInput.select();
      showCopyStatus(ui().copyFallback);
    }
  });

  for (const checkbox of [
    dom.ruleParser,
    dom.ruleFullwidth,
    dom.rulePitfalls,
    dom.ruleCrossSite,
    dom.ruleCredit,
    dom.ruleSitePolicy,
    dom.ruleFormat,
  ]) {
    checkbox.addEventListener("change", runAnalysisNow);
  }
}

currentLocale = readInitialLocale();
currentProfile = readInitialProfile();
applyLocaleChrome();
applyProfileToRules(currentProfile);
initializeTheme();
bindEvents();
runAnalysisNow();
