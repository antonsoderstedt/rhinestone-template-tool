export type OutlineFontCategory =
  | 'Legacy'
  | 'Block'
  | 'Condensed'
  | 'Varsity'
  | 'Bubble'
  | 'Serif'
  | 'Gothic'
  | 'Script'
  | 'Handwritten'
  | 'Display'
  | 'Uploads';

import type { TemplateCoverageMode, TemplateFillMode } from '../fill/fillTemplate';
import { withBasePath } from '../deploy/basePath';

export type OutlineFontId =
  | 'legacy-original'
  | 'archivo-black'
  | 'oswald-condensed'
  | 'black-ops-varsity'
  | 'lilita-bubble'
  | 'bitter-slab'
  | 'bebas-neue'
  | 'anton-condensed'
  | 'fredoka-one'
  | 'righteous-varsity';

export interface OutlineFontDefinition {
  fontId: string;
  sourceKind?: 'bundled' | 'workspace-installed' | 'browser-uploaded';
  displayName: string;
  familyName?: string;
  variantName?: string;
  category: OutlineFontCategory;
  fontFamily: string;
  previewFontFamily: string;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  assetUrl: string | null;
  nodeFilePath: string | null;
  license: string;
  licenseSource: string;
  packageName: string | null;
  isLegacy: boolean;
  preferredTextCoverageMode: TemplateFillMode;
  supportedTextCoverageModes: readonly TemplateCoverageMode[];
  limitations?: string[];
}

export const LEGACY_OUTLINE_FONT_ID: OutlineFontId = 'legacy-original';
export const DEFAULT_OUTLINE_FONT_ID: OutlineFontId = LEGACY_OUTLINE_FONT_ID;
const WORKSPACE_VAULT_STORAGE_KEY = 'rhinestone-workspace-vault';

/**
 * Bump the version when the served bytes change: the route sends
 * `immutable` caching, so browsers keep an older (possibly rejected) copy otherwise.
 */
const FONT_ASSET_VERSION = 2;

function localFontAssetUrl(fontId: Exclude<OutlineFontId, 'legacy-original'>): string {
  return withBasePath(`/api/outline-fonts/${fontId}?v=${FONT_ASSET_VERSION}`);
}

export const OUTLINE_FONT_REGISTRY: readonly OutlineFontDefinition[] = [
  {
    fontId: 'legacy-original',
    displayName: 'Simple block (built-in)',
    category: 'Legacy',
    fontFamily: 'Built-in Vector Outline v1',
    previewFontFamily: 'system-ui',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: null,
    nodeFilePath: null,
    license: 'Project internal legacy vector data',
    licenseSource: 'Embedded in src/lib/rhinestone-engine/textOutline/vectorFont.ts',
    packageName: null,
    isLegacy: true,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
    limitations: ['Uppercase vector stroke font', 'Lowercase maps to uppercase glyphs'],
  },
  {
    fontId: 'archivo-black',
    displayName: 'Archivo Black',
    category: 'Block',
    fontFamily: 'Archivo Black',
    previewFontFamily: 'RhinestoneArchivoBlack',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('archivo-black'),
    nodeFilePath: 'node_modules/@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/archivo-black / Google Fonts',
    packageName: '@fontsource/archivo-black',
    isLegacy: false,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'oswald-condensed',
    displayName: 'Oswald',
    category: 'Condensed',
    fontFamily: 'Oswald',
    previewFontFamily: 'RhinestoneOswald',
    fontWeight: 500,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('oswald-condensed'),
    nodeFilePath: 'node_modules/@fontsource/oswald/files/oswald-latin-500-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/oswald / Google Fonts',
    packageName: '@fontsource/oswald',
    isLegacy: false,
    preferredTextCoverageMode: 'outline-fill',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'black-ops-varsity',
    displayName: 'Black Ops One',
    category: 'Varsity',
    fontFamily: 'Black Ops One',
    previewFontFamily: 'RhinestoneBlackOpsOne',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('black-ops-varsity'),
    nodeFilePath: 'node_modules/@fontsource/black-ops-one/files/black-ops-one-latin-400-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/black-ops-one / Google Fonts',
    packageName: '@fontsource/black-ops-one',
    isLegacy: false,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'lilita-bubble',
    displayName: 'Lilita One',
    category: 'Bubble',
    fontFamily: 'Lilita One',
    previewFontFamily: 'RhinestoneLilitaOne',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('lilita-bubble'),
    nodeFilePath: 'node_modules/@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/lilita-one / Google Fonts',
    packageName: '@fontsource/lilita-one',
    isLegacy: false,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'bitter-slab',
    displayName: 'Bitter',
    category: 'Serif',
    fontFamily: 'Bitter',
    previewFontFamily: 'RhinestoneBitter',
    fontWeight: 600,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('bitter-slab'),
    nodeFilePath: 'node_modules/@fontsource/bitter/files/bitter-latin-600-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/bitter / Google Fonts',
    packageName: '@fontsource/bitter',
    isLegacy: false,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'bebas-neue',
    displayName: 'Bebas Neue',
    category: 'Condensed',
    fontFamily: 'Bebas Neue',
    previewFontFamily: 'RhinestoneBebasNeue',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('bebas-neue'),
    nodeFilePath: 'node_modules/@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/bebas-neue / Google Fonts',
    packageName: '@fontsource/bebas-neue',
    isLegacy: false,
    preferredTextCoverageMode: 'outline-fill',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'anton-condensed',
    displayName: 'Anton',
    category: 'Condensed',
    fontFamily: 'Anton',
    previewFontFamily: 'RhinestoneAnton',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('anton-condensed'),
    nodeFilePath: 'node_modules/@fontsource/anton/files/anton-latin-400-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/anton / Google Fonts',
    packageName: '@fontsource/anton',
    isLegacy: false,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'fredoka-one',
    displayName: 'Fredoka One',
    category: 'Bubble',
    fontFamily: 'Fredoka One',
    previewFontFamily: 'RhinestoneFredokaOne',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('fredoka-one'),
    nodeFilePath: 'node_modules/@fontsource/fredoka-one/files/fredoka-one-latin-400-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/fredoka-one / Google Fonts',
    packageName: '@fontsource/fredoka-one',
    isLegacy: false,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
  {
    fontId: 'righteous-varsity',
    displayName: 'Righteous',
    category: 'Varsity',
    fontFamily: 'Righteous',
    previewFontFamily: 'RhinestoneRighteous',
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: localFontAssetUrl('righteous-varsity'),
    nodeFilePath: 'node_modules/@fontsource/righteous/files/righteous-latin-400-normal.woff',
    license: 'OFL-1.1',
    licenseSource: '@fontsource/righteous / Google Fonts',
    packageName: '@fontsource/righteous',
    isLegacy: false,
    preferredTextCoverageMode: 'outline',
    supportedTextCoverageModes: ['outline', 'fill', 'outline-fill', 'contour'],
  },
] as const;

const FONT_MAP = new Map(OUTLINE_FONT_REGISTRY.map((font) => [font.fontId, font]));

interface UploadedWorkspaceFontRecord {
  fontId: string;
  name: string;
  sourceKind?: 'browser-uploaded' | 'workspace-installed';
  category?: string;
  styleLabel?: string;
  familyName?: string;
  variantName?: string;
  previewFamily: string;
  previewText?: string;
  licenseSource?: string;
  note?: string;
  preferredTextCoverageMode?: TemplateFillMode;
  supportedTextCoverageModes?: TemplateCoverageMode[];
  sourceDataUrl?: string;
  assetUrl?: string;
  nodeFilePath?: string;
}

const VALID_UPLOAD_CATEGORIES: ReadonlySet<OutlineFontCategory> = new Set([
  'Block',
  'Condensed',
  'Varsity',
  'Bubble',
  'Serif',
  'Gothic',
  'Script',
  'Handwritten',
  'Display',
  'Uploads',
]);

function resolveUploadedCategory(category: string | undefined): OutlineFontCategory {
  return category && VALID_UPLOAD_CATEGORIES.has(category as OutlineFontCategory)
    ? category as OutlineFontCategory
    : 'Uploads';
}

function resolveUploadedCoverageModes(modes: readonly TemplateCoverageMode[] | undefined): readonly TemplateCoverageMode[] {
  if (!modes || modes.length === 0) return ['outline', 'fill', 'outline-fill', 'contour'];
  const valid = modes.filter((mode): mode is TemplateCoverageMode =>
    mode === 'outline' || mode === 'fill' || mode === 'outline-fill' || mode === 'contour',
  );
  return valid.length > 0 ? valid : ['outline', 'fill', 'outline-fill', 'contour'];
}

function getStorage(): Storage | null {
  const candidate = globalThis.localStorage as Partial<Storage> | undefined;
  return typeof candidate === 'object'
    && candidate !== null
    && typeof candidate.getItem === 'function'
    ? candidate as Storage
    : null;
}

// ─── The font library (loaded at start-up) ───────────────────────────────────────

/**
 * The imported fonts are a library of thousands, served as small files and described by a catalog the app fetches once. They are
 * kept here, in memory, and never copied into the browser's storage (earlier versions did, about 4 MB, which filled it).
 * `setFontCatalog` fills them in; listeners (screens that list fonts) are told so they can draw again.
 */
export interface FontCatalogFont {
  id: string;
  name: string;
  family?: string;
  variant?: string;
  category?: string;
  /** Left out of the lists a person picks from, but still found by its id (a saved design may use it). */
  hidden?: boolean;
  /** Where the font file is, when it is not in the library folder (a font uploaded in the admin panel). */
  url?: string;
}

let hiddenCatalogIds: ReadonlySet<string> = new Set();
let catalogFonts: UploadedWorkspaceFontRecord[] = [];
let catalogAliases: Readonly<Record<string, string>> = {};
let catalogRevision = 0;
const catalogListeners = new Set<() => void>();

export function setFontCatalog(fonts: readonly FontCatalogFont[], aliases: Readonly<Record<string, string>>, assetBase = '/font-library/f'): void {
  catalogFonts = fonts.map((font) => ({
    fontId: font.id,
    name: font.name,
    familyName: font.family,
    variantName: font.variant,
    sourceKind: 'workspace-installed' as const,
    category: font.category,
    styleLabel: 'Imported',
    previewFamily: `FontLibrary_${font.id}`,
    assetUrl: withBasePath(font.url ?? `${assetBase}/${font.id}.woff`),
  }));
  hiddenCatalogIds = new Set(fonts.filter((font) => font.hidden).map((font) => font.id));
  catalogAliases = aliases;
  catalogRevision++;
  for (const listener of catalogListeners) listener();
}

export function getFontCatalogRevision(): number {
  return catalogRevision;
}

export function subscribeFontCatalog(listener: () => void): () => void {
  catalogListeners.add(listener);
  return () => catalogListeners.delete(listener);
}

/** A font id from an earlier version of the library (the same font in another file format) mapped to the one that was kept. */
export function resolveFontAlias(fontId: string): string {
  return catalogAliases[fontId] ?? fontId;
}

/** A library font that an older version copied into the browser's storage (its file lives in the old library folder). */
export function isLegacyLibraryCopy(font: { sourceKind?: string; assetUrl?: string }): boolean {
  return font.sourceKind === 'workspace-installed' && typeof font.assetUrl === 'string' && font.assetUrl.includes('/fonts/workspace-installed/');
}

let vaultCache: { raw: string | null; fonts: UploadedWorkspaceFontRecord[] } | null = null;
let definitionsCache: { raw: string | null; revision: number; list: readonly OutlineFontDefinition[] } | null = null;

/** Fonts the user added in this browser. The library fonts that older versions copied into the vault are ignored. */
function readVaultFonts(): { raw: string | null; fonts: UploadedWorkspaceFontRecord[] } {
  const storage = getStorage();
  const raw = storage ? storage.getItem(WORKSPACE_VAULT_STORAGE_KEY) : null;
  if (vaultCache && vaultCache.raw === raw) return vaultCache;
  let fonts: UploadedWorkspaceFontRecord[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { uploadedFonts?: UploadedWorkspaceFontRecord[] };
      fonts = Array.isArray(parsed.uploadedFonts) ? parsed.uploadedFonts.filter((font) => !isLegacyLibraryCopy(font)) : [];
    } catch {
      fonts = [];
    }
  }
  vaultCache = { raw, fonts };
  return vaultCache;
}

function createUploadedOutlineFontDefinition(record: UploadedWorkspaceFontRecord): OutlineFontDefinition {
  const supportedTextCoverageModes = resolveUploadedCoverageModes(record.supportedTextCoverageModes);
  const preferredTextCoverageMode = record.preferredTextCoverageMode === 'fill' || record.preferredTextCoverageMode === 'outline-fill'
    ? record.preferredTextCoverageMode
    : 'outline';

  return {
    fontId: record.fontId,
    sourceKind: record.sourceKind,
    displayName: record.name,
    familyName: record.familyName,
    variantName: record.variantName,
    category: resolveUploadedCategory(record.category),
    fontFamily: record.name,
    previewFontFamily: record.previewFamily,
    fontWeight: 400,
    fontStyle: 'normal',
    assetUrl: record.assetUrl ?? record.sourceDataUrl ?? null,
    nodeFilePath: record.nodeFilePath ?? null,
    license: record.sourceKind === 'workspace-installed' ? 'Imported local workspace font' : 'User uploaded in browser',
    licenseSource: record.licenseSource ?? `Workspace upload: ${record.name}`,
    packageName: null,
    isLegacy: false,
    preferredTextCoverageMode,
    supportedTextCoverageModes,
    limitations: [record.styleLabel ? `Style: ${record.styleLabel}` : 'User uploaded workspace font', record.note ?? 'Available in this browser workspace only'],
  };
}

export function listUploadedOutlineFonts(): readonly OutlineFontDefinition[] {
  const vault = readVaultFonts();
  if (definitionsCache && definitionsCache.raw === vault.raw && definitionsCache.revision === catalogRevision) return definitionsCache.list;
  const list = [...vault.fonts, ...catalogFonts].map(createUploadedOutlineFontDefinition);
  definitionsCache = { raw: vault.raw, revision: catalogRevision, list };
  return list;
}

/** Every font there is, hidden ones too: what a font id in a saved design is looked up in. */
function listAllOutlineFonts(): readonly OutlineFontDefinition[] {
  return [...OUTLINE_FONT_REGISTRY, ...listUploadedOutlineFonts()];
}

/** The fonts a person can pick: the library fonts the owner has hidden are left out (see `getOutlineFontDefinition` for lookups). */
export function listOutlineFonts(): readonly OutlineFontDefinition[] {
  const all = listAllOutlineFonts();
  return hiddenCatalogIds.size === 0 ? all : all.filter((font) => !hiddenCatalogIds.has(font.fontId));
}

export function getOutlineFontDefinition(fontId: string | undefined | null): OutlineFontDefinition {
  if (!fontId) {
    return FONT_MAP.get(LEGACY_OUTLINE_FONT_ID)!;
  }
  const wanted = resolveFontAlias(fontId);
  return listAllOutlineFonts().find((font) => font.fontId === wanted)
    ?? FONT_MAP.get(LEGACY_OUTLINE_FONT_ID)!;
}

export function getPreferredTextCoverageMode(fontId: string | undefined | null): TemplateFillMode {
  return getOutlineFontDefinition(fontId).preferredTextCoverageMode;
}

export function getSupportedTextCoverageModes(fontId: string | undefined | null): readonly TemplateCoverageMode[] {
  return getOutlineFontDefinition(fontId).supportedTextCoverageModes;
}

export function isKnownOutlineFontId(fontId: string | undefined | null): fontId is OutlineFontId {
  if (typeof fontId !== 'string') return false;
  const wanted = resolveFontAlias(fontId);
  return FONT_MAP.has(wanted as OutlineFontId) || listUploadedOutlineFonts().some((font) => font.fontId === wanted);
}

export function isAvailableOutlineFontId(fontId: string | undefined | null): boolean {
  return isKnownOutlineFontId(fontId);
}

export function getOutlineFontFaceCss(): string {
  return OUTLINE_FONT_REGISTRY.filter((font) => !font.isLegacy && font.assetUrl).map((font) => `
@font-face {
  font-family: '${font.previewFontFamily}';
  src: url('${font.assetUrl}');
  font-style: ${font.fontStyle};
  font-weight: ${font.fontWeight};
  font-display: swap;
}
`).join('\n');
}
