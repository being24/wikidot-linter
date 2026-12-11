import type { LintConfig } from "./linterCore";

export const PROFILE_STORAGE_KEY = "wikidot-linter-profile";

export type SiteProfileId = "generic" | "scp-jp" | "scp-en";

export const DEFAULT_SITE_PROFILE: SiteProfileId = "scp-jp";

export interface SiteProfileSpec {
  readonly id: SiteProfileId;
  readonly targetSitePrefix: string | null;
  readonly foreignSitePrefixes: readonly string[];
  readonly defaultRules: {
    readonly parserDiagnostics: boolean;
    readonly fullwidthInSyntax: boolean;
    readonly wikidotPitfalls: boolean;
    readonly crossSiteInclude: boolean;
    readonly creditModule: boolean;
    readonly sitePolicy: boolean;
    readonly formatStyle: boolean;
  };
}

export const SITE_PROFILES: readonly SiteProfileSpec[] = [
  {
    id: "generic",
    targetSitePrefix: null,
    foreignSitePrefixes: [],
    defaultRules: {
      parserDiagnostics: true,
      fullwidthInSyntax: true,
      wikidotPitfalls: true,
      crossSiteInclude: false,
      creditModule: false,
      sitePolicy: false,
      formatStyle: false,
    },
  },
  {
    id: "scp-jp",
    targetSitePrefix: "scp-jp",
    foreignSitePrefixes: ["scp-wiki"],
    defaultRules: {
      parserDiagnostics: true,
      fullwidthInSyntax: true,
      wikidotPitfalls: true,
      crossSiteInclude: true,
      creditModule: true,
      sitePolicy: true,
      formatStyle: true,
    },
  },
  {
    id: "scp-en",
    targetSitePrefix: "scp-wiki",
    foreignSitePrefixes: ["scp-jp"],
    defaultRules: {
      parserDiagnostics: true,
      fullwidthInSyntax: true,
      wikidotPitfalls: true,
      crossSiteInclude: true,
      creditModule: true,
      sitePolicy: true,
      formatStyle: false,
    },
  },
];

const PROFILE_MAP: Readonly<Record<SiteProfileId, SiteProfileSpec>> = {
  generic: SITE_PROFILES[0]!,
  "scp-jp": SITE_PROFILES[1]!,
  "scp-en": SITE_PROFILES[2]!,
};

export function parseSiteProfileId(raw: string | null | undefined): SiteProfileId {
  if (raw === "generic" || raw === "scp-jp" || raw === "scp-en") {
    return raw;
  }
  return DEFAULT_SITE_PROFILE;
}

export function getSiteProfile(id: SiteProfileId): SiteProfileSpec {
  return PROFILE_MAP[id];
}

export function createLintConfigForProfile(id: SiteProfileId): LintConfig {
  const profile = getSiteProfile(id);
  return {
    enable: true,
    parserDiagnostics: profile.defaultRules.parserDiagnostics,
    fullwidthInSyntax: profile.defaultRules.fullwidthInSyntax,
    wikidotPitfalls: profile.defaultRules.wikidotPitfalls,
    crossSiteInclude: profile.defaultRules.crossSiteInclude,
    creditModule: profile.defaultRules.creditModule,
    sitePolicy: profile.defaultRules.sitePolicy,
    formatStyle: profile.defaultRules.formatStyle,
    targetSitePrefix: profile.targetSitePrefix,
    foreignSitePrefixes: profile.foreignSitePrefixes,
  };
}
