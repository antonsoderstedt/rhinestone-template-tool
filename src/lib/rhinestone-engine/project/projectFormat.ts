import { canOffset, findPrint } from '../allOver/printLibrary';
/**
 * Rhinestone Template Tool — Project File Format v1
 *
 * Schema version 1. All measurements in millimeters.
 * Unknown fields in loaded files are silently ignored.
 *
 * Engine rules: pure functions only — no DOM, no file I/O.
 * Serialization / deserialization lives here.
 * UI download / upload logic lives in components.
 */

import type { StoneSizeId } from '../types/index';
import { INTERIOR_PATTERNS, type InteriorPattern } from '../artwork/interiorPattern';
import type { DensityPreset } from '../spacing/density';
import type { AllOverPattern, AllOverStyle, AllOverFadeFrom } from '../allOver/allOverTemplate';
import { MOTIF_IDS, type MotifFill, type MotifId, type MotifLayout } from '../allOver/motifs';
import { AREA_SHAPE_IDS } from '../garment/areaShapes';
import type { OutlineTextAlign } from '../textOutline/outlineTextTemplate';
import type { TemplateCoverageMode, TemplateFillMode, ContourCoverageSettings } from '../fill/fillTemplate';
import type { FillPattern } from '../fill/polygonFill';
import type { TextAlign } from '../text/textLayout';
import { LEGACY_OUTLINE_FONT_ID } from '../textOutline/fontRegistry';
import type { FillPlacementPattern, RadialPlacementSettings } from '../fill/placementPatterns';

// ─── Generator IDs ────────────────────────────────────────────────────────────

export type GeneratorId =
  | 'outline-text'
  | 'dot-matrix-text'
  | 'manual-grid'
  | 'polyline-logo'
  | 'svg-upload'
  | 'manual-editor'
  | 'rhinestone-font'
  | 'rhinestone-font-line'
  | 'rhinestone-font-digits'
  | 'svg-alphabet'
  | 'letter-stencil'
  | 'template-import';

export type PolylineDemoShape = 'diamond' | 'triangle' | 'rectangle' | 'zigzag';

// ─── Per-generator saved state ────────────────────────────────────────────────

export interface OutlineTextProjectState {
  generatorId: 'outline-text';
  text: string;
  stoneSize: StoneSizeId;
  outlineTextStyle?: 'outline' | 'filled-typography';
  /** Filled letters with two stone sizes: the smaller stone along the edge (ADR 0076). */
  edgeStoneSize?: StoneSizeId | null;
  /** A star sign's symbol above the text when the text is the name of a sign. */
  signSymbolAbove?: boolean;
  fontId?: string;
  fontSizeMm: number;
  targetWidthMm: number | null;
  targetHeightMm: number | null;
  preserveAspectRatio: boolean;
  align: OutlineTextAlign;
  letterSpacingMm: number;
  lineSpacingMm: number;
  coverageMode?: TemplateCoverageMode;
  fillMode: TemplateFillMode;
  fillPattern: FillPattern;
  placementPattern?: FillPlacementPattern;
  contourSettings?: ContourCoverageSettings;
  radialSettings?: RadialPlacementSettings;
  densityPreset: DensityPreset;
  customSpacingMm: number;
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
}

export interface DotMatrixTextProjectState {
  generatorId: 'dot-matrix-text';
  text: string;
  stoneSize: StoneSizeId;
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
  densityPreset: DensityPreset;
  customSpacingMm: number;
  targetWidthMm: number | null;
  targetHeightMm: number | null;
  preserveAspectRatio: boolean;
  align: TextAlign;
  letterSpacingColumns: number;
  lineSpacingRows: number;
}

export interface ManualGridProjectState {
  generatorId: 'manual-grid';
  stoneSize: StoneSizeId;
  columns: number;
  rows: number;
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
  densityPreset: DensityPreset;
  customSpacingMm: number;
  /** Present when the grid tool was covering an area ("all over") instead of making rows and columns. */
  area?: { widthMm: number; heightMm: number; pattern: AllOverPattern; seed: number; shape?: 'rectangle' | 'back-pocket' | 'front-pocket' | 'tapered'; style?: AllOverStyle };
}

export interface PolylineLogoProjectState {
  generatorId: 'polyline-logo';
  shape: PolylineDemoShape;
  stoneSize: StoneSizeId;
  targetWidthMm: number | null;
  targetHeightMm: number | null;
  preserveAspectRatio: boolean;
  densityPreset: DensityPreset;
  customSpacingMm: number;
  fillMode: TemplateFillMode;
  fillPattern: FillPattern;
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
}

export const artworkPlacements = ['classic','balanced','elegant','coverage'] as const;
export const visualGaps = ['1.4', '1.8', '2.0', '2.2', '2.4', '2.6', '2.8', '3.0'] as const;
export const defaultVisualGap = '2.4';
export const autoRows = ['curves', 'area', 'adaptive', 'shape', 'regions', 'continuous', 'flowing', 'density', 'fitted', 'interpret', 'weight', 'focus', 'hybrid', 'protected', 'heartV', 'heart3', 'heart1'] as const;
export const autoSingles = ['SS6','SS8','SS10','SS12','SS16','SS20'] as const;
export const autoPolicies = ['auto','both',...autoSingles] as const;
export const autoPairs = [
  'SS6+SS8','SS6+SS10','SS6+SS12','SS6+SS16','SS6+SS20',
  'SS8+SS10','SS8+SS12','SS8+SS16','SS8+SS20',
  'SS10+SS12','SS10+SS16','SS10+SS20','SS12+SS16','SS12+SS20','SS16+SS20',
] as const;
export interface SvgUploadProjectState {
  artworkPlacement?: typeof artworkPlacements[number];
  visualGap?: typeof visualGaps[number];
  autoRows?: typeof autoRows[number];
  autoPolicy?: typeof autoPolicies[number];
  autoPair?: typeof autoPairs[number];
  generatorId: 'svg-upload';
  /**
   * Raw uploaded SVG text — only ever passed through the safe parser, never rendered.
   * null if no SVG was uploaded when the project was saved.
   */
  uploadedSvgText: string | null;
  assetKind?: 'svg' | 'image';
  uploadedImageDataUrl?: string | null;
  imageFileName?: string | null;
  renderMode?: 'vector-layout' | 'artwork-dots';
  dimensionUnit?: 'mm' | 'in';
  stoneSize: StoneSizeId;
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
  targetWidthMm: number | null;
  targetHeightMm: number | null;
  preserveAspectRatio: boolean;
  coverageMode?: TemplateCoverageMode;
  densityPreset: DensityPreset;
  customSpacingMm: number;
  imageColorCount?: 1 | 2 | 3 | 4;
  imageThreshold?: number;
  imageDetail?: number;
  imageInvert?: boolean;
  /** Solid look: keep to the chosen spacing (ADR 0073). */
  exactSpacing?: boolean;
  /** Solid look: how the inside is filled after the edge row: rows (default), square, hex, diagonal or scatter. */
  interiorPattern?: InteriorPattern;
  /** Solid look with two stone sizes: the smaller stone along the edge; `stoneSize` fills the inside (ADR 0076). */
  edgeStoneSize?: StoneSizeId | null;
  cleanupEnabled: boolean;
  cleanupSimplify: boolean;
  cleanupSimplifyTol: number;
  cleanupRemoveTiny: boolean;
  cleanupMinLength: number;
  cleanupRemoveDups: boolean;
  cleanupDupTol: number;
  fillMode: TemplateFillMode;
  fillPattern: FillPattern;
  placementPattern?: FillPlacementPattern;
  contourSettings?: ContourCoverageSettings;
  radialSettings?: RadialPlacementSettings;
  /** Colours the user switched on or off in an uploaded artwork. */
  layerRoles?: Record<string, 'stones' | 'ignore'>;
  /** The stone colour chosen for each colour of an uploaded artwork. */
  layerStoneColours?: Record<string, string>;
}

export interface SavedStone {
  /** Scalar provenance from the opt-in protected planner, retained on frozen pieces. */
  autoMetadata?: Record<string, string | boolean | number>;
  /** Imported holes keep their measured diameter and cannot be silently recalibrated. */
  importedDiameterMm?: number;
  unidentifiedDiameter?: boolean;
  id: string;
  x: number;
  y: number;
  stoneSize: StoneSizeId;
  holeDiameterMm: number;
  /** Optional color (fill or stroke) for imported stones */
  color?: string;
  /** Optional group path for imported stones */
  group?: string;
  /** The colour this stone will be (`#rrggbb`); no effect on cutting. */
  stoneColour?: string;
  /** Which letter or shape the stone belongs to: one group in the exported SVG. */
  piece?: string;
}

export interface EditableTemplateState {
  editingPart?: Pick<SavedPart, 'id' | 'name' | 'offsetX' | 'offsetY' | 'source'>;
  /** Whether the template has been converted to editable mode */
  isEditable: true;
  /** Editable stones (may differ from original generator output) */
  stones: SavedStone[];
  /** Original generator state that created this template (for re-generation) */
  originalGeneratorState: GeneratorProjectState | null;
}

export interface ManualEditorProjectState {
  generatorId: 'manual-editor';
  /** Stones from the present template. Undo/redo history is not serialized. */
  stones: SavedStone[];
  includeGuideBox: boolean;
  paddingMm: number;
}

export interface RhinestoneFontProjectState {
  generatorId: 'rhinestone-font' | 'rhinestone-font-line' | 'rhinestone-font-digits';
  text: string;
  stoneSize: StoneSizeId;
  rhinestoneFontId: string;
  targetStoneSizeMm: number;
  letterSpacingMm: number;
  lineSpacingMm: number;
  /** Optional: projects saved before the spacing control have none (= 1). */
  stoneSpacingFactor?: number;
  presentationMode?: 'stones' | 'line' | 'digits';
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
}

export interface SvgAlphabetProjectState {
  generatorId: 'svg-alphabet';
  text: string;
  stoneSize: StoneSizeId;
  svgAlphabetId: string;
  letterSpacingMm: number;
  lineSpacingMm: number;
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
}

export interface LetterStencilProjectState {
  generatorId: 'letter-stencil';
  sourceType: 'svg-alphabet' | 'rhinestone-font';
  text: string;
  svgAlphabetId: string;
  rhinestoneFontId: string;
  stoneSize: StoneSizeId;
  cardPaddingMm: number;
  cardCornerRadiusMm: number;
  minCardWidthMm: number;
  /** Optional: older projects have none (= 0). */
  cardExtraHeightMm?: number;
  /** Optional: projects saved before the spacing control have none (= 1). */
  stoneSpacingFactor?: number;
  layoutMode: 'preview' | 'cut-sheet';
  cutSheetGapMm: number;
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
}

export interface TemplateImportProjectState {
  generatorId: 'template-import';
  /** Raw uploaded SVG text for the imported template */
  uploadedSvgText: string | null;
  svgFileName: string | null;
  defaultStoneSize: StoneSizeId;
  /** Original import metadata */
  importMetadata?: {
    detectedDiameters: number[];
    detectedColors: string[];
    ignoredElements: number;
    originalStoneCount: number;
  };
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
}

// ─── Discriminated union ──────────────────────────────────────────────────────

export type GeneratorProjectState =
  | OutlineTextProjectState
  | DotMatrixTextProjectState
  | ManualGridProjectState
  | PolylineLogoProjectState
  | SvgUploadProjectState
  | ManualEditorProjectState
  | RhinestoneFontProjectState
  | SvgAlphabetProjectState
  | LetterStencilProjectState
  | TemplateImportProjectState;

// ─── Project file format ──────────────────────────────────────────────────────

/** A piece of the design that was kept with "Add to design". */
export interface SavedPart {
  id: string;
  name: string;
  offsetX: number;
  offsetY: number;
  /** Layer state: a locked part is not moved, a hidden one is not drawn or exported, parts with one group id belong together. */
  locked?: boolean;
  hidden?: boolean;
  groupId?: string;
  groupName?: string;
  /** Groups this part was in before it was grouped again, nearest first (a group of groups). */
  innerGroups?: { id: string; name?: string }[];
  /** The outline of a shape (closed rings in mm, before the offset) and how it is filled; present for shapes and combined shapes. */
  outline?: { x: number; y: number }[][];
  fill?: { stoneSize: StoneSizeId; spacingMm?: number };
  /** Where a shape came from (the Text tool and its settings), so it can be edited again. */
  originalSource?: SavedPart['source'];
  source?: { tool: 'text' | 'svg'; settings: Record<string, unknown>; origin: { x: number; y: number } };
  stones: SavedStone[];
}

const STONE_SIZE_IDS = ['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'];
/** Text tool settings kept for "Edit text": strings with their allowed values, and plain numbers/booleans. Anything else is dropped. */
const TEXT_SOURCE_ENUMS: Record<string, readonly string[]> = {
  mode: ['outline', 'dot-matrix'],
  outlineTextStyle: ['outline', 'filled-typography'],
  stoneSize: STONE_SIZE_IDS,
  align: ['left', 'center', 'right'],
  coverageMode: ['outline', 'fill', 'outline-fill', 'contour'],
  fillMode: ['outline', 'fill', 'outline-fill'],
  fillPattern: ['grid', 'offset-grid'],
  placementPattern: ['default', 'hexagonal', 'radial'],
  densityPreset: ['safe', 'standard', 'dense', 'loose', 'airy', 'custom'],
};
const SVG_SOURCE_ENUMS: Record<string, readonly string[]> = {
  stoneSize: STONE_SIZE_IDS,
  artworkPlacement: artworkPlacements,
  visualGap: visualGaps,
  autoRows,
  autoPolicy: autoPolicies,
  autoPair: autoPairs,
  renderMode: ['vector-layout', 'artwork-dots'],
  dimensionUnit: ['mm', 'in'],
  coverageMode: ['outline', 'fill', 'outline-fill', 'contour'],
  densityPreset: ['safe', 'standard', 'dense', 'loose', 'airy', 'custom'],
};
const SVG_SOURCE_NUMBERS_OR_EMPTY = ['uploadLongestSideMm', 'targetWidthMm', 'targetHeightMm', 'customSpacingMm'];
const SVG_SOURCE_MAX_CHARS = 5_000_000;
const SVG_SOURCE_MAX_IMAGE_CHARS = 12_000_000;
const TEXT_SOURCE_STRINGS = ['text', 'fontId'];
const TEXT_SOURCE_NUMBERS = ['curveAmount', 'letterSpacingColumns', 'lineSpacingRows'];
const TEXT_SOURCE_NUMBERS_OR_EMPTY = ['fontSizeMm', 'letterSpacingMm', 'lineSpacingMm', 'targetWidthMm', 'targetHeightMm', 'customSpacingMm'];
const TEXT_SOURCE_BOOLEANS = ['preserveAspectRatio', 'signSymbolAbove'];

/** The groups a part was in before: at most a few levels, each with a short id and an optional name; anything else is left out. */
function validateInnerGroups(raw: unknown): Pick<SavedPart, 'innerGroups'> {
  if (!Array.isArray(raw)) return {};
  const groups: { id: string; name?: string }[] = [];
  for (const item of raw.slice(0, 8)) {
    if (item === null || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    if (typeof entry.id !== 'string' || entry.id.length === 0 || entry.id.length > 60) continue;
    groups.push({ id: entry.id, ...(typeof entry.name === 'string' ? { name: entry.name.slice(0, 200) } : {}) });
  }
  return groups.length > 0 ? { innerGroups: groups } : {};
}

/** Only text settings of the right kinds survive; a source without a text and a stone size is dropped (project files are untrusted). */
function validateSavedSource(part: Record<string, unknown>): Pick<SavedPart, 'source'> {
  const raw = part.source;
  if (raw === null || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const origin = source.origin as Record<string, unknown> | undefined;
  if ((source.tool !== 'text' && source.tool !== 'svg') || source.settings === null || typeof source.settings !== 'object' || !origin || typeof origin.x !== 'number' || typeof origin.y !== 'number' || !Number.isFinite(origin.x) || !Number.isFinite(origin.y)) return {};
  const given = source.settings as Record<string, unknown>;
  if (source.tool === 'svg' && typeof given.autoRows === 'string' && !autoRows.some(mode => mode === given.autoRows)) {
    throw new Error('Unknown artwork row mode (autoRows). Open the original project in a newer version of Rhinestone Studio.');
  }
  const settings: Record<string, unknown> = {};
  if (source.tool === 'svg') {
    // The Artwork tool's settings: the SVG itself (bounded in size) and how it was sized and filled.
    for (const [key, allowed] of Object.entries(SVG_SOURCE_ENUMS)) {
      const value = given[key];
      if (typeof value === 'string' && allowed.includes(value)) settings[key] = value;
    }
    if (typeof given.uploadedSvgText === 'string' && given.uploadedSvgText.length <= SVG_SOURCE_MAX_CHARS) settings.uploadedSvgText = given.uploadedSvgText;
    if (given.svgFileName === null || typeof given.svgFileName === 'string') settings.svgFileName = given.svgFileName;
    for (const key of SVG_SOURCE_NUMBERS_OR_EMPTY) if ((typeof given[key] === 'number' && Number.isFinite(given[key])) || given[key] === '') settings[key] = given[key];
    if (typeof given.preserveAspectRatio === 'boolean') settings.preserveAspectRatio = given.preserveAspectRatio;
    // An uploaded picture: its data (bounded, and an image only) and how it was reduced to shapes.
    if (typeof given.uploadedImageDataUrl === 'string' && given.uploadedImageDataUrl.length <= SVG_SOURCE_MAX_IMAGE_CHARS && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/.test(given.uploadedImageDataUrl)) {
      settings.uploadedImageDataUrl = given.uploadedImageDataUrl;
      if (given.imageFileName === null || typeof given.imageFileName === 'string') settings.imageFileName = given.imageFileName;
      if (given.imageColorCount === 1 || given.imageColorCount === 2 || given.imageColorCount === 3 || given.imageColorCount === 4) settings.imageColorCount = given.imageColorCount;
      for (const key of ['imageThreshold', 'imageDetail']) if (typeof given[key] === 'number' && Number.isFinite(given[key])) settings[key] = given[key];
      if (typeof given.imageInvert === 'boolean') settings.imageInvert = given.imageInvert;
    }
    const isImage = typeof settings.uploadedImageDataUrl === 'string';
    if ((!isImage && typeof settings.uploadedSvgText !== 'string') || typeof settings.stoneSize !== 'string') return {};
    if (given.layerRoles !== undefined) settings.layerRoles = parseLayerRoles(given.layerRoles, 'saved artwork');
    if (given.layerStoneColours !== undefined) settings.layerStoneColours = parseLayerStoneColours(given.layerStoneColours, 'saved artwork');
    settings.assetKind = isImage ? 'image' : 'svg';
    return { source: { tool: 'svg', settings, origin: { x: origin.x, y: origin.y } } };
  }
  for (const [key, allowed] of Object.entries(TEXT_SOURCE_ENUMS)) {
    const value = given[key];
    if (typeof value === 'string' && allowed.includes(value)) settings[key] = value;
  }
  for (const key of TEXT_SOURCE_STRINGS) if (typeof given[key] === 'string') settings[key] = given[key];
  for (const key of TEXT_SOURCE_NUMBERS) if (typeof given[key] === 'number' && Number.isFinite(given[key])) settings[key] = given[key];
  for (const key of TEXT_SOURCE_NUMBERS_OR_EMPTY) if ((typeof given[key] === 'number' && Number.isFinite(given[key])) || given[key] === '') settings[key] = given[key];
  for (const key of TEXT_SOURCE_BOOLEANS) if (typeof given[key] === 'boolean') settings[key] = given[key];
  // Two-size letters: the smaller stone along the edge, or null for one size.
  if (given.edgeStoneSize === null || (typeof given.edgeStoneSize === 'string' && STONE_SIZE_IDS.includes(given.edgeStoneSize))) settings.edgeStoneSize = given.edgeStoneSize;
  // The structured settings use the same parsers as generator state; a malformed one is simply left out.
  for (const [key, parse] of [['contourSettings', parseContourSettings], ['radialSettings', parseRadialSettings]] as const) {
    if (given[key] === undefined) continue;
    try {
      const parsed = parse(given[key], 'source.settings');
      if (parsed) settings[key] = parsed;
    } catch {
      /* left out */
    }
  }
  if (typeof settings.text !== 'string' || typeof settings.stoneSize !== 'string') return {};
  return { source: { tool: 'text', settings, origin: { x: origin.x, y: origin.y } } };
}

function validateSavedOutline(part: Record<string, unknown>, ctx: string): Pick<SavedPart, 'outline' | 'fill' | 'source'> {
  if (part.outline === undefined) return validateSavedSource(part);
  if (!Array.isArray(part.outline)) throw new Error(`[Project] ${ctx}.outline must be an array`);
  const outline = part.outline.map((ring: unknown, r: number) => {
    if (!Array.isArray(ring)) throw new Error(`[Project] ${ctx}.outline[${r}] must be an array`);
    return ring.map((point: unknown, k: number) => {
      const p = asRecord(point, `${ctx}.outline[${r}][${k}]`);
      return { x: requireFiniteNumber(p, 'x', `${ctx}.outline[${r}][${k}]`), y: requireFiniteNumber(p, 'y', `${ctx}.outline[${r}][${k}]`) };
    });
  });
  const raw = part.fill;
  if (raw === undefined || raw === null || typeof raw !== 'object') return { outline, ...validateSavedSource(part) };
  const fill = raw as Record<string, unknown>;
  const stoneSize = fill.stoneSize;
  if (typeof stoneSize !== 'string' || !['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'].includes(stoneSize)) return { outline, ...validateSavedSource(part) };
  return { outline, fill: { stoneSize: stoneSize as StoneSizeId, ...(typeof fill.spacingMm === 'number' && Number.isFinite(fill.spacingMm) ? { spacingMm: fill.spacingMm } : {}) }, ...validateSavedSource(part) };
}

export interface RhinestoneProjectFile {
  /** Missing on legacy projects. Version 1 stores layer sources and per-stone production data. */
  objectVersion?: 1;
  schemaVersion: 1;
  /** ISO 8601 timestamp. */
  savedAt: string;
  /** Human-readable project name derived from generator content. */
  projectName: string;
  /** Export settings relevant to the current project. */
  exportSettings?: {
    includeGuideBox: boolean;
    includeLabels: boolean;
    paddingMm: number;
  };
  /** Generator configuration (always present for re-generation) */
  generatorState: GeneratorProjectState;
  /** Editable template state (present when user has made manual edits) */
  editableState?: EditableTemplateState;
  /** Pieces kept with "Add to design", under the piece the generator is making. */
  parts?: SavedPart[];
  /** Where the piece the generator is making sits (mm), so regenerating puts it back. */
  workingOffset?: { x: number; y: number };
  /** One colour for every stone that has none of its own (`#rrggbb`). */
  designStoneColour?: string;
  /** Active tool when saved (optional, defaults to generator's tool) */
  activeTool?: 'select' | 'text' | 'svg' | 'grid' | 'rhinestone-font' | 'svg-alphabet' | 'letter-stencil' | 'template-import' | 'manual';
  /** Manual tool settings */
  manualToolState?: {
    snapToGrid: boolean;
    gridSnapSize: number;
    addStoneSize: StoneSizeId;
    interactionMode?: 'place' | 'erase';
    assistBrushSizeMm?: number;
  };
}

// ─── Validation ───────────────────────────────────────────────────────────────

const VALID_STONE_SIZES = new Set(['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20']);
const VALID_DENSITY_PRESETS = new Set(['safe', 'standard', 'dense', 'loose', 'airy', 'custom']);
const VALID_FILL_MODES = new Set(['outline', 'fill', 'outline-fill']);
const VALID_COVERAGE_MODES = new Set(['outline', 'fill', 'outline-fill', 'contour']);
const VALID_FILL_PATTERNS = new Set(['grid', 'offset-grid']);
const VALID_PLACEMENT_PATTERNS = new Set(['default', 'hexagonal', 'radial']);
const VALID_TEXT_ALIGNS = new Set(['left', 'center', 'right']);
const VALID_DEMO_SHAPES = new Set(['diamond', 'triangle', 'rectangle', 'zigzag']);
const VALID_GENERATOR_IDS = new Set([
  'outline-text',
  'dot-matrix-text',
  'manual-grid',
  'polyline-logo',
  'svg-upload',
  'manual-editor',
  'rhinestone-font',
  'rhinestone-font-line',
  'rhinestone-font-digits',
  'svg-alphabet',
  'letter-stencil',
  'template-import',
]);

type UnknownRecord = Record<string, unknown>;

function asRecord(v: unknown, ctx: string): UnknownRecord {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) {
    throw new Error(`[Project] ${ctx} must be an object`);
  }
  return v as UnknownRecord;
}

function requireString(obj: UnknownRecord, key: string, ctx: string): string {
  const v = obj[key];
  if (typeof v !== 'string') {
    throw new Error(`[Project] ${ctx}.${key} must be a string`);
  }
  return v;
}

function requireFiniteNumber(obj: UnknownRecord, key: string, ctx: string): number {
  const v = obj[key];
  if (typeof v !== 'number' || !isFinite(v)) {
    throw new Error(`[Project] ${ctx}.${key} must be a finite number`);
  }
  return v;
}

function requireBoolean(obj: UnknownRecord, key: string, ctx: string): boolean {
  const v = obj[key];
  if (typeof v !== 'boolean') {
    throw new Error(`[Project] ${ctx}.${key} must be a boolean`);
  }
  return v;
}

function requireNumberOrNull(obj: UnknownRecord, key: string, ctx: string): number | null {
  const v = obj[key];
  if (v === null) return null;
  if (typeof v !== 'number' || !isFinite(v)) {
    throw new Error(`[Project] ${ctx}.${key} must be a finite number or null`);
  }
  return v;
}

function requireEnum<T extends string>(
  obj: UnknownRecord,
  key: string,
  ctx: string,
  valid: Set<string>,
): T {
  const v = obj[key];
  if (typeof v !== 'string' || !valid.has(v)) {
    throw new Error(
      `[Project] ${ctx}.${key} must be one of: ${[...valid].join(', ')}. Got: ${String(v)}`,
    );
  }
  return v as T;
}

function parseContourSettings(value: unknown, ctx: string): ContourCoverageSettings | undefined {
  if (value === undefined) return undefined;
  const settings = asRecord(value, `${ctx}.contourSettings`);
  const direction = settings['direction'];
  if (direction !== 'inward' && direction !== 'outward' && direction !== 'centered') {
    throw new Error(`[Project] ${ctx}.contourSettings.direction must be inward, outward, or centered.`);
  }
  const rowCount = requireFiniteNumber(settings, 'rowCount', `${ctx}.contourSettings`);
  const rowSpacingMm = requireFiniteNumber(settings, 'rowSpacingMm', `${ctx}.contourSettings`);
  // The Text tool allows 1-12 rows and 0.5-20 mm; a huge row count would allocate without bound.
  if (!Number.isInteger(rowCount) || rowCount < 1 || rowCount > 12 || rowSpacingMm < 0.5 || rowSpacingMm > 50) {
    throw new Error(`[Project] ${ctx}.contourSettings must have 1-12 rows and a row spacing of 0.5-50 mm.`);
  }
  return { rowCount, rowSpacingMm, direction };
}

function parseRadialSettings(value: unknown, ctx: string): RadialPlacementSettings | undefined {
  if (value === undefined) return undefined;
  const settings = asRecord(value, `${ctx}.radialSettings`);
  const ringSpacingMm = requireFiniteNumber(settings, 'ringSpacingMm', `${ctx}.radialSettings`);
  const centerOffsetXmm = requireFiniteNumber(settings, 'centerOffsetXmm', `${ctx}.radialSettings`);
  const centerOffsetYmm = requireFiniteNumber(settings, 'centerOffsetYmm', `${ctx}.radialSettings`);
  // A ring spacing of 0 would make the ring loop never end; the Text tool allows 0.5-20 mm.
  if (ringSpacingMm < 0.5 || ringSpacingMm > 100 || Math.abs(centerOffsetXmm) > 1000 || Math.abs(centerOffsetYmm) > 1000) {
    throw new Error(`[Project] ${ctx}.radialSettings must have a ring spacing of 0.5-100 mm and a centre within 1000 mm.`);
  }
  return {
    ringSpacingMm,
    centerOffsetXmm,
    centerOffsetYmm,
    includeCenterStone: requireBoolean(settings, 'includeCenterStone', `${ctx}.radialSettings`),
  };
}

// ─── Per-generator validators ─────────────────────────────────────────────────

function validateOutlineText(s: UnknownRecord): OutlineTextProjectState {
  const ctx = 'generatorState';
  const coverageMode = s.coverageMode === undefined ? 'outline' : requireEnum<TemplateCoverageMode>(s, 'coverageMode', ctx, VALID_COVERAGE_MODES);
  const fillMode = requireEnum<TemplateFillMode>(s, 'fillMode', ctx, VALID_FILL_MODES);
  const outlineTextStyle = s.outlineTextStyle === 'filled-typography'
    ? 'filled-typography'
    : (coverageMode === 'fill' || coverageMode === 'outline-fill' || fillMode === 'fill' || fillMode === 'outline-fill'
        ? 'filled-typography'
        : 'outline');
  return {
    generatorId: 'outline-text',
    text: requireString(s, 'text', ctx),
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    outlineTextStyle,
    edgeStoneSize: s.edgeStoneSize === undefined ? undefined : s.edgeStoneSize === null ? null : requireEnum<StoneSizeId>(s, 'edgeStoneSize', ctx, VALID_STONE_SIZES),
    signSymbolAbove: s.signSymbolAbove === true ? true : undefined,
    fontId: typeof s.fontId === 'string' ? s.fontId : LEGACY_OUTLINE_FONT_ID,
    fontSizeMm: requireFiniteNumber(s, 'fontSizeMm', ctx),
    targetWidthMm: requireNumberOrNull(s, 'targetWidthMm', ctx),
    targetHeightMm: requireNumberOrNull(s, 'targetHeightMm', ctx),
    preserveAspectRatio: requireBoolean(s, 'preserveAspectRatio', ctx),
    align: requireEnum<OutlineTextAlign>(s, 'align', ctx, VALID_TEXT_ALIGNS),
    letterSpacingMm: requireFiniteNumber(s, 'letterSpacingMm', ctx),
    lineSpacingMm: requireFiniteNumber(s, 'lineSpacingMm', ctx),
    coverageMode,
    fillMode,
    fillPattern: requireEnum<FillPattern>(s, 'fillPattern', ctx, VALID_FILL_PATTERNS),
    placementPattern: s.placementPattern === undefined ? 'default' : requireEnum<FillPlacementPattern>(s, 'placementPattern', ctx, VALID_PLACEMENT_PATTERNS),
    contourSettings: parseContourSettings(s.contourSettings, ctx),
    radialSettings: parseRadialSettings(s.radialSettings, ctx),
    densityPreset: requireEnum<DensityPreset>(s, 'densityPreset', ctx, VALID_DENSITY_PRESETS),
    customSpacingMm: requireFiniteNumber(s, 'customSpacingMm', ctx),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
  };
}

function validateDotMatrixText(s: UnknownRecord): DotMatrixTextProjectState {
  const ctx = 'generatorState';
  return {
    generatorId: 'dot-matrix-text',
    text: requireString(s, 'text', ctx),
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
    densityPreset: requireEnum<DensityPreset>(s, 'densityPreset', ctx, VALID_DENSITY_PRESETS),
    customSpacingMm: requireFiniteNumber(s, 'customSpacingMm', ctx),
    targetWidthMm: requireNumberOrNull(s, 'targetWidthMm', ctx),
    targetHeightMm: requireNumberOrNull(s, 'targetHeightMm', ctx),
    preserveAspectRatio: requireBoolean(s, 'preserveAspectRatio', ctx),
    align: requireEnum<TextAlign>(s, 'align', ctx, VALID_TEXT_ALIGNS),
    letterSpacingColumns: requireFiniteNumber(s, 'letterSpacingColumns', ctx),
    lineSpacingRows: requireFiniteNumber(s, 'lineSpacingRows', ctx),
  };
}

const VALID_AREA_PATTERNS = new Set(['grid', 'hex', 'diagonal', 'diamond', 'scatter', 'fade', 'lines', 'waves', 'border', 'radial', 'motifs']);
const VALID_MOTIF_LAYOUTS = new Set(['grid', 'offset', 'scatter', 'bandana', 'paisleyfield', 'paisleywhole', 'paisleyseamless']);
const VALID_MOTIF_FILLS = new Set(['outline', 'filled']);
const VALID_FADE_FROM = new Set(['top', 'bottom', 'left', 'right']);
const VALID_RADIAL_FROM = new Set(['center', 'edge']);

/** The pattern choices of an area, kept only where they are of the right kind and in range; anything else is dropped rather than refused. */
function validateAreaStyle(value: unknown): AllOverStyle | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const raw = value as UnknownRecord;
  const style: AllOverStyle = {};
  const number = (key: string, low: number, high: number) => {
    const v = raw[key];
    return typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? v : undefined;
  };
  const print = findPrint(raw.printId);
  if (print) {
    style.printId = print.id;
    if (raw.printOffset === true && canOffset(print.id)) style.printOffset = true;
    if (raw.printVertical === true && print.group === 'trim') style.printVertical = true;
    if (raw.printMirror === true && print.group === 'pocket') style.printMirror = true;
    const scale = number('printScale', 1, 3);
    if (scale !== undefined) style.printScale = scale;
  }
  const angle = number('lineAngleDeg', -360, 360); if (angle !== undefined) style.lineAngleDeg = angle;
  const gap = number('lineGapMm', 0.1, 500); if (gap !== undefined) style.lineGapMm = gap;
  const amplitude = number('waveAmplitudeMm', 0, 60); if (amplitude !== undefined) style.waveAmplitudeMm = amplitude;
  const length = number('waveLengthMm', 1, 1000); if (length !== undefined) style.waveLengthMm = length;
  const rows = number('borderRows', 1, 8); if (rows !== undefined) style.borderRows = Math.round(rows);
  const share = number('accentShare', 0, 0.3); if (share !== undefined) style.accentShare = share;
  const ratio = number('fadeRatio', 1, 8); if (ratio !== undefined) style.fadeRatio = ratio;
  if (typeof raw.radialFrom === 'string' && VALID_RADIAL_FROM.has(raw.radialFrom)) style.radialFrom = raw.radialFrom as 'center' | 'edge';
  if (typeof raw.fadeFrom === 'string' && VALID_FADE_FROM.has(raw.fadeFrom)) style.fadeFrom = raw.fadeFrom as AllOverFadeFrom;
  if (raw.seamless === true) style.seamless = true;
  for (const key of ['keepClearLeftMm', 'keepClearRightMm', 'keepClearTopMm', 'keepClearBottomMm'] as const) {
    const v = number(key, 0, 500);
    if (v !== undefined && v > 0) style[key] = v;
  }
  const size = number('motifSizeMm', 3, 500); if (size !== undefined) style.motifSizeMm = size;
  const motifGap = number('motifGapMm', 0, 500); if (motifGap !== undefined) style.motifGapMm = motifGap;
  const tilt = number('motifTiltDeg', 0, 180); if (tilt !== undefined) style.motifTiltDeg = tilt;
  const jitter = number('motifSizeJitter', 0, 0.5); if (jitter !== undefined) style.motifSizeJitter = jitter;
  if (typeof raw.motifLayout === 'string' && VALID_MOTIF_LAYOUTS.has(raw.motifLayout)) style.motifLayout = raw.motifLayout as MotifLayout;
  if (typeof raw.motifFill === 'string' && VALID_MOTIF_FILLS.has(raw.motifFill)) style.motifFill = raw.motifFill as MotifFill;
  if (Array.isArray(raw.motifs)) {
    const chosen = raw.motifs.filter((m): m is MotifId => typeof m === 'string' && (MOTIF_IDS as readonly string[]).includes(m)).slice(0, 10);
    if (chosen.length > 0) style.motifs = chosen;
  }
  if (typeof raw.accentSize === 'string' && VALID_STONE_SIZES.has(raw.accentSize)) style.accentSize = raw.accentSize as StoneSizeId;
  return Object.keys(style).length > 0 ? style : undefined;
}

function validateArea(value: unknown): NonNullable<ManualGridProjectState['area']> {
  const area = asRecord(value, 'generatorState.area');
  const widthMm = requireFiniteNumber(area, 'widthMm', 'generatorState.area');
  const heightMm = requireFiniteNumber(area, 'heightMm', 'generatorState.area');
  if (widthMm <= 0 || heightMm <= 0 || widthMm > 5000 || heightMm > 5000) throw new Error('[Project] generatorState.area must be between 0 and 5000 mm');
  const pattern = area.pattern;
  if (typeof pattern !== 'string' || !VALID_AREA_PATTERNS.has(pattern)) throw new Error('[Project] generatorState.area.pattern is not a known pattern');
  const style = validateAreaStyle(area.style);
  return { widthMm, heightMm, pattern: pattern as AllOverPattern, seed: requireFiniteNumber(area, 'seed', 'generatorState.area'), ...(typeof area.shape === 'string' && AREA_SHAPE_IDS.has(area.shape) ? { shape: area.shape as 'rectangle' | 'back-pocket' | 'front-pocket' | 'tapered' } : {}), ...(style ? { style } : {}) };
}

function validateManualGrid(s: UnknownRecord): ManualGridProjectState {
  const ctx = 'generatorState';
  return {
    generatorId: 'manual-grid',
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    columns: requireFiniteNumber(s, 'columns', ctx),
    rows: requireFiniteNumber(s, 'rows', ctx),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
    densityPreset: requireEnum<DensityPreset>(s, 'densityPreset', ctx, VALID_DENSITY_PRESETS),
    customSpacingMm: requireFiniteNumber(s, 'customSpacingMm', ctx),
    ...(s.area !== undefined ? { area: validateArea(s.area) } : {}),
  };
}

function validatePolylineLogo(s: UnknownRecord): PolylineLogoProjectState {
  const ctx = 'generatorState';
  return {
    generatorId: 'polyline-logo',
    shape: requireEnum<PolylineDemoShape>(s, 'shape', ctx, VALID_DEMO_SHAPES),
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    targetWidthMm: requireNumberOrNull(s, 'targetWidthMm', ctx),
    targetHeightMm: requireNumberOrNull(s, 'targetHeightMm', ctx),
    preserveAspectRatio: requireBoolean(s, 'preserveAspectRatio', ctx),
    densityPreset: requireEnum<DensityPreset>(s, 'densityPreset', ctx, VALID_DENSITY_PRESETS),
    customSpacingMm: requireFiniteNumber(s, 'customSpacingMm', ctx),
    fillMode: requireEnum<TemplateFillMode>(s, 'fillMode', ctx, VALID_FILL_MODES),
    fillPattern: requireEnum<FillPattern>(s, 'fillPattern', ctx, VALID_FILL_PATTERNS),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
  };
}

function validateSvgUpload(s: UnknownRecord): SvgUploadProjectState {
  const ctx = 'generatorState';
  const svgText = s.uploadedSvgText;
  if (svgText !== null && typeof svgText !== 'string') {
    throw new Error('[Project] generatorState.uploadedSvgText must be a string or null');
  }
  const assetKind = s.assetKind === undefined ? undefined : requireEnum<'svg' | 'image'>(s, 'assetKind', ctx, new Set(['svg', 'image']));
  const dimensionUnit = s.dimensionUnit === undefined ? undefined : requireEnum<'mm' | 'in'>(s, 'dimensionUnit', ctx, new Set(['mm', 'in']));
  const renderMode = s.renderMode === undefined ? undefined : requireEnum<'vector-layout' | 'artwork-dots'>(s, 'renderMode', ctx, new Set(['vector-layout', 'artwork-dots']));
  const imageColorCountRaw = s.imageColorCount;
  const imageColorCount = imageColorCountRaw === undefined ? undefined : [1, 2, 3, 4].includes(Number(imageColorCountRaw)) && typeof imageColorCountRaw === 'number'
    ? imageColorCountRaw as 1 | 2 | 3 | 4
    : (() => { throw new Error('[Project] generatorState.imageColorCount must be one of 1, 2, 3, or 4'); })();
  return {
    generatorId: 'svg-upload',
    artworkPlacement: s.artworkPlacement === undefined ? undefined : requireEnum<typeof artworkPlacements[number]>(s, 'artworkPlacement', ctx, new Set(artworkPlacements)),
    visualGap: s.visualGap === undefined ? undefined : requireEnum<typeof visualGaps[number]>(s, 'visualGap', ctx, new Set(visualGaps)),
    autoRows: s.autoRows === undefined ? undefined : requireEnum<typeof autoRows[number]>(s, 'autoRows', ctx + ' (unknown mode requires a newer version)', new Set(autoRows)),
    autoPolicy: s.autoPolicy === undefined ? undefined : requireEnum<typeof autoPolicies[number]>(s, 'autoPolicy', ctx, new Set(autoPolicies)),
    autoPair: s.autoPair === undefined ? undefined : requireEnum<typeof autoPairs[number]>(s, 'autoPair', ctx, new Set(autoPairs)),
    uploadedSvgText: svgText as string | null,
    assetKind,
    uploadedImageDataUrl: typeof s.uploadedImageDataUrl === 'string' || s.uploadedImageDataUrl === undefined || s.uploadedImageDataUrl === null ? s.uploadedImageDataUrl ?? undefined : (() => { throw new Error('[Project] generatorState.uploadedImageDataUrl must be a string, null, or undefined'); })(),
    imageFileName: typeof s.imageFileName === 'string' || s.imageFileName === undefined || s.imageFileName === null ? s.imageFileName ?? undefined : (() => { throw new Error('[Project] generatorState.imageFileName must be a string, null, or undefined'); })(),
    renderMode,
    dimensionUnit,
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
    targetWidthMm: requireNumberOrNull(s, 'targetWidthMm', ctx),
    targetHeightMm: requireNumberOrNull(s, 'targetHeightMm', ctx),
    preserveAspectRatio: requireBoolean(s, 'preserveAspectRatio', ctx),
    coverageMode: s.coverageMode === undefined ? 'outline' : requireEnum<TemplateCoverageMode>(s, 'coverageMode', ctx, VALID_COVERAGE_MODES),
    densityPreset: requireEnum<DensityPreset>(s, 'densityPreset', ctx, VALID_DENSITY_PRESETS),
    customSpacingMm: requireFiniteNumber(s, 'customSpacingMm', ctx),
    imageColorCount,
    imageThreshold: s.imageThreshold === undefined ? undefined : requireFiniteNumber(s, 'imageThreshold', ctx),
    imageDetail: s.imageDetail === undefined ? undefined : requireFiniteNumber(s, 'imageDetail', ctx),
    imageInvert: s.imageInvert === undefined ? undefined : requireBoolean(s, 'imageInvert', ctx),
    exactSpacing: s.exactSpacing === undefined ? undefined : requireBoolean(s, 'exactSpacing', ctx),
    interiorPattern: s.interiorPattern === undefined ? undefined : requireEnum<InteriorPattern>(s, 'interiorPattern', ctx, new Set<string>(INTERIOR_PATTERNS)),
    edgeStoneSize: s.edgeStoneSize === undefined ? undefined : s.edgeStoneSize === null ? null : requireEnum<StoneSizeId>(s, 'edgeStoneSize', ctx, VALID_STONE_SIZES),
    cleanupEnabled: requireBoolean(s, 'cleanupEnabled', ctx),
    cleanupSimplify: requireBoolean(s, 'cleanupSimplify', ctx),
    cleanupSimplifyTol: requireFiniteNumber(s, 'cleanupSimplifyTol', ctx),
    cleanupRemoveTiny: requireBoolean(s, 'cleanupRemoveTiny', ctx),
    cleanupMinLength: requireFiniteNumber(s, 'cleanupMinLength', ctx),
    cleanupRemoveDups: requireBoolean(s, 'cleanupRemoveDups', ctx),
    cleanupDupTol: requireFiniteNumber(s, 'cleanupDupTol', ctx),
    fillMode: requireEnum<TemplateFillMode>(s, 'fillMode', ctx, VALID_FILL_MODES),
    fillPattern: requireEnum<FillPattern>(s, 'fillPattern', ctx, VALID_FILL_PATTERNS),
    placementPattern: s.placementPattern === undefined ? 'default' : requireEnum<FillPlacementPattern>(s, 'placementPattern', ctx, VALID_PLACEMENT_PATTERNS),
    contourSettings: parseContourSettings(s.contourSettings, ctx),
    radialSettings: parseRadialSettings(s.radialSettings, ctx),
    layerRoles: parseLayerRoles(s.layerRoles, ctx),
    layerStoneColours: parseLayerStoneColours(s.layerStoneColours, ctx),
  };
}

function parseLayerStoneColours(value: unknown, ctx: string): Record<string, string> | undefined {
  if (value === undefined) return undefined;
  const record = asRecord(value, `${ctx}.layerStoneColours`);
  const colours: Record<string, string> = {};
  for (const [colour, stone] of Object.entries(record)) {
    if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new Error(`[Project] ${ctx}.layerStoneColours has a key that is not a colour: ${colour}`);
    if (typeof stone !== 'string' || !/^#[0-9a-f]{6}$/i.test(stone)) throw new Error(`[Project] ${ctx}.layerStoneColours["${colour}"] must be a colour like #aabbcc`);
    colours[colour.toLowerCase()] = stone.toLowerCase();
  }
  return colours;
}

function parseLayerRoles(value: unknown, ctx: string): Record<string, 'stones' | 'ignore'> | undefined {
  if (value === undefined) return undefined;
  const record = asRecord(value, `${ctx}.layerRoles`);
  const roles: Record<string, 'stones' | 'ignore'> = {};
  for (const [colour, role] of Object.entries(record)) {
    if (!/^#[0-9a-f]{6}$/i.test(colour)) throw new Error(`[Project] ${ctx}.layerRoles has a key that is not a colour: ${colour}`);
    if (role !== 'stones' && role !== 'ignore') throw new Error(`[Project] ${ctx}.layerRoles["${colour}"] must be "stones" or "ignore"`);
    roles[colour.toLowerCase()] = role;
  }
  return roles;
}

function validateSavedStone(v: unknown, idx: number): SavedStone {
  const ctx = `generatorState.stones[${idx}]`;
  const s = asRecord(v, ctx);
  const result: SavedStone = {
    id: requireString(s, 'id', ctx),
    x: requireFiniteNumber(s, 'x', ctx),
    y: requireFiniteNumber(s, 'y', ctx),
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    holeDiameterMm: requireFiniteNumber(s, 'holeDiameterMm', ctx),
  };
  if (s.autoMetadata !== undefined) {
    const entries = Object.entries(asRecord(s.autoMetadata, ctx + '.autoMetadata'));
    if (entries.length > 100 || entries.some(([key,value]) =>
      !/^[a-zA-Z][a-zA-Z0-9_]{0,80}$/.test(key) || key === 'constructor' || key === 'prototype' ||
      !(typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)))) {
      throw new Error('Invalid Auto stone metadata.');
    }
    result.autoMetadata = Object.fromEntries(entries) as SavedStone['autoMetadata'];
  }
  if (s.importedDiameterMm !== undefined) {
    const d = requireFiniteNumber(s, 'importedDiameterMm', ctx);
    if (d <= 0) throw new Error(`[Project] ${ctx}.importedDiameterMm must be positive`);
    result.importedDiameterMm = d;
  }
  if (s.unidentifiedDiameter !== undefined) result.unidentifiedDiameter = requireBoolean(s, 'unidentifiedDiameter', ctx);
  if (typeof s.color === 'string') result.color = s.color;
  if (typeof s.group === 'string') result.group = s.group;
  if (typeof s.piece === 'string') result.piece = s.piece;
  if (s.stoneColour !== undefined) {
    if (typeof s.stoneColour !== 'string' || !/^#[0-9a-f]{6}$/i.test(s.stoneColour)) throw new Error(`[Project] ${ctx}.stoneColour must be a colour like #aabbcc`);
    result.stoneColour = s.stoneColour.toLowerCase();
  }
  return result;
}

function validateManualEditor(s: UnknownRecord): ManualEditorProjectState {
  const ctx = 'generatorState';
  const stonesRaw = s.stones;
  if (!Array.isArray(stonesRaw)) {
    throw new Error('[Project] generatorState.stones must be an array');
  }
  return {
    generatorId: 'manual-editor',
    stones: stonesRaw.map((item, i) => validateSavedStone(item, i)),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
  };
}

function validateSvgAlphabet(s: UnknownRecord): SvgAlphabetProjectState {
  const ctx = 'generatorState';
  return {
    generatorId: 'svg-alphabet',
    text: requireString(s, 'text', ctx),
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    svgAlphabetId: requireString(s, 'svgAlphabetId', ctx),
    letterSpacingMm: requireFiniteNumber(s, 'letterSpacingMm', ctx),
    lineSpacingMm: requireFiniteNumber(s, 'lineSpacingMm', ctx),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
  };
}

function validateLetterStencil(s: UnknownRecord): LetterStencilProjectState {
  const ctx = 'generatorState';
  return {
    generatorId: 'letter-stencil',
    sourceType: requireEnum<'svg-alphabet' | 'rhinestone-font'>(s, 'sourceType', ctx, new Set(['svg-alphabet', 'rhinestone-font'])),
    text: requireString(s, 'text', ctx),
    svgAlphabetId: requireString(s, 'svgAlphabetId', ctx),
    rhinestoneFontId: requireString(s, 'rhinestoneFontId', ctx),
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    cardPaddingMm: requireFiniteNumber(s, 'cardPaddingMm', ctx),
    cardCornerRadiusMm: requireFiniteNumber(s, 'cardCornerRadiusMm', ctx),
    minCardWidthMm: requireFiniteNumber(s, 'minCardWidthMm', ctx),
    cardExtraHeightMm: typeof s.cardExtraHeightMm === 'number' && Number.isFinite(s.cardExtraHeightMm) ? Math.max(s.cardExtraHeightMm, 0) : undefined,
    stoneSpacingFactor: typeof s.stoneSpacingFactor === 'number' && Number.isFinite(s.stoneSpacingFactor) ? Math.min(Math.max(s.stoneSpacingFactor, 1), 3) : undefined,
    layoutMode: requireEnum<'preview' | 'cut-sheet'>(s, 'layoutMode', ctx, new Set(['preview', 'cut-sheet'])),
    cutSheetGapMm: requireFiniteNumber(s, 'cutSheetGapMm', ctx),
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
  };
}

function validateRhinestoneFont(s: UnknownRecord): RhinestoneFontProjectState {
  const ctx = 'generatorState';
  return {
    generatorId: 'rhinestone-font',
    text: requireString(s, 'text', ctx),
    stoneSize: requireEnum<StoneSizeId>(s, 'stoneSize', ctx, VALID_STONE_SIZES),
    rhinestoneFontId: requireString(s, 'rhinestoneFontId', ctx),
    targetStoneSizeMm: requireFiniteNumber(s, 'targetStoneSizeMm', ctx),
    letterSpacingMm: requireFiniteNumber(s, 'letterSpacingMm', ctx),
    lineSpacingMm: requireFiniteNumber(s, 'lineSpacingMm', ctx),
    stoneSpacingFactor: typeof s.stoneSpacingFactor === 'number' && Number.isFinite(s.stoneSpacingFactor) ? Math.min(Math.max(s.stoneSpacingFactor, 1), 3) : undefined,
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
  };
}

function validateTemplateImport(s: UnknownRecord): TemplateImportProjectState {
  const ctx = 'generatorState';
  if (s.uploadedSvgText !== null && typeof s.uploadedSvgText !== 'string') {
    throw new Error('[Project] generatorState.uploadedSvgText must be a string or null');
  }
  if (s.svgFileName !== null && typeof s.svgFileName !== 'string') {
    throw new Error('[Project] generatorState.svgFileName must be a string or null');
  }

  let importMetadata: TemplateImportProjectState['importMetadata'];
  if (s.importMetadata !== undefined) {
    const metadata = asRecord(s.importMetadata, `${ctx}.importMetadata`);
    const diameters = metadata.detectedDiameters;
    const colors = metadata.detectedColors;
    if (!Array.isArray(diameters) || !diameters.every((value) => typeof value === 'number' && Number.isFinite(value))) {
      throw new Error('[Project] generatorState.importMetadata.detectedDiameters must be a finite number array');
    }
    if (!Array.isArray(colors) || !colors.every((value) => typeof value === 'string')) {
      throw new Error('[Project] generatorState.importMetadata.detectedColors must be a string array');
    }
    importMetadata = {
      detectedDiameters: diameters as number[],
      detectedColors: colors as string[],
      ignoredElements: requireFiniteNumber(metadata, 'ignoredElements', `${ctx}.importMetadata`),
      originalStoneCount: requireFiniteNumber(metadata, 'originalStoneCount', `${ctx}.importMetadata`),
    };
  }

  return {
    generatorId: 'template-import',
    uploadedSvgText: s.uploadedSvgText as string | null,
    svgFileName: s.svgFileName as string | null,
    defaultStoneSize: requireEnum<StoneSizeId>(s, 'defaultStoneSize', ctx, VALID_STONE_SIZES),
    importMetadata,
    includeGuideBox: requireBoolean(s, 'includeGuideBox', ctx),
    includeLabels: requireBoolean(s, 'includeLabels', ctx),
    paddingMm: requireFiniteNumber(s, 'paddingMm', ctx),
  };
}

function validateGeneratorState(raw: unknown): GeneratorProjectState {
  const s = asRecord(raw, 'generatorState');
  const gid = s.generatorId;
  if (typeof gid !== 'string' || !VALID_GENERATOR_IDS.has(gid)) {
    throw new Error(
      `[Project] generatorState.generatorId must be one of: ${[...VALID_GENERATOR_IDS].join(', ')}`,
    );
  }
  switch (gid) {
    case 'outline-text':
      return validateOutlineText(s);
    case 'dot-matrix-text':
      return validateDotMatrixText(s);
    case 'manual-grid':
      return validateManualGrid(s);
    case 'polyline-logo':
      return validatePolylineLogo(s);
    case 'svg-upload':
      return validateSvgUpload(s);
    case 'manual-editor':
      return validateManualEditor(s);
    case 'rhinestone-font':
      return validateRhinestoneFont(s);
    case 'svg-alphabet':
      return validateSvgAlphabet(s);
    case 'letter-stencil':
      return validateLetterStencil(s);
    case 'template-import':
      return validateTemplateImport(s);
    default:
      throw new Error(`[Project] Unknown generatorId: ${String(gid)}`);
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Parses and validates a JSON string as a RhinestoneProjectFile.
 *
 * - Throws with a human-readable message on invalid JSON, incompatible schema
 *   version, missing required fields, or invalid field values.
 * - Unknown top-level fields are silently ignored (forward-compatible).
 */
export function parseRhinestoneProject(json: string): RhinestoneProjectFile {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('Invalid file — could not be parsed as JSON.');
  }

  const obj = asRecord(raw, 'project root');

  if (obj.schemaVersion !== 1) {
    throw new Error(
      `Incompatible project file (schema version ${String(obj.schemaVersion ?? 'missing')}). ` +
        `This app supports schema version 1 only.`,
    );
  }

  if (obj.objectVersion !== undefined && obj.objectVersion !== 1) {
    throw new Error('Unsupported layer version. Open the original in a newer version of Rhinestone Studio.');
  }
  if (typeof obj.savedAt !== 'string') {
    throw new Error('Invalid project file — missing or invalid savedAt field.');
  }

  if (typeof obj.projectName !== 'string') {
    throw new Error('Invalid project file — missing projectName field.');
  }

  const generatorState = validateGeneratorState(obj.generatorState);
  
  // Optional editable state
  let editableState: EditableTemplateState | undefined = undefined;
  if (obj.editableState !== undefined) {
    const es = asRecord(obj.editableState, 'editableState');
    if (es.isEditable !== true) {
      throw new Error('[Project] editableState.isEditable must be true');
    }
    
    if (!Array.isArray(es.stones)) {
      throw new Error('[Project] editableState.stones must be an array');
    }
    
    const stones: SavedStone[] = es.stones.map((stone: unknown, i: number) => validateSavedStone(stone, i));
    
    let originalGeneratorState: GeneratorProjectState | null = null;
    if (es.originalGeneratorState !== null && es.originalGeneratorState !== undefined) {
      originalGeneratorState = validateGeneratorState(es.originalGeneratorState);
    }
    
    let editingPart: EditableTemplateState['editingPart'];
    if (es.editingPart !== undefined) {
      const ctx = 'editableState.editingPart';
      const part = asRecord(es.editingPart, ctx);
      editingPart = {
        id: requireString(part, 'id', ctx), name: requireString(part, 'name', ctx),
        offsetX: requireFiniteNumber(part, 'offsetX', ctx), offsetY: requireFiniteNumber(part, 'offsetY', ctx),
        ...validateSavedSource(part),
      };
    }
    editableState = {
      isEditable: true,
      stones,
      ...(editingPart ? { editingPart } : {}),
      originalGeneratorState,
    };
  }
  
  // Optional active tool
  let activeTool: RhinestoneProjectFile['activeTool'] = undefined;
  if (typeof obj.activeTool === 'string') {
    const validTools = new Set(['select', 'text', 'svg', 'grid', 'rhinestone-font', 'template-import', 'manual']);
    if (validTools.has(obj.activeTool)) {
      activeTool = obj.activeTool as RhinestoneProjectFile['activeTool'];
    }
  }
  
  // Optional manual tool state
  let manualToolState: { snapToGrid: boolean; gridSnapSize: number; addStoneSize: StoneSizeId } | undefined = undefined;
  if (obj.manualToolState !== undefined) {
    const mts = asRecord(obj.manualToolState, 'manualToolState');
    manualToolState = {
      snapToGrid: requireBoolean(mts, 'snapToGrid', 'manualToolState'),
      gridSnapSize: requireFiniteNumber(mts, 'gridSnapSize', 'manualToolState'),
      addStoneSize: requireEnum<StoneSizeId>(mts, 'addStoneSize', 'manualToolState', VALID_STONE_SIZES),
    };
  }

  let exportSettings:
    | { includeGuideBox: boolean; includeLabels: boolean; paddingMm: number }
    | undefined = undefined;
  if (obj.exportSettings !== undefined) {
    const settings = asRecord(obj.exportSettings, 'exportSettings');
    exportSettings = {
      includeGuideBox: requireBoolean(settings, 'includeGuideBox', 'exportSettings'),
      includeLabels: requireBoolean(settings, 'includeLabels', 'exportSettings'),
      paddingMm: requireFiniteNumber(settings, 'paddingMm', 'exportSettings'),
    };
  }

  let parts: SavedPart[] | undefined = undefined;
  if (obj.parts !== undefined) {
    if (!Array.isArray(obj.parts)) throw new Error('[Project] parts must be an array');
    const seen = new Set<string>();
    parts = obj.parts.map((raw: unknown, i: number): SavedPart => {
      const ctx = `parts[${i}]`;
      const part = asRecord(raw, ctx);
      const id = part.id;
      if (typeof id !== 'string' || id.length === 0) throw new Error(`[Project] ${ctx}.id must be a non-empty string`);
      if (seen.has(id)) throw new Error(`[Project] ${ctx}.id "${id}" is used twice`);
      seen.add(id);
      if (typeof part.name !== 'string') throw new Error(`[Project] ${ctx}.name must be a string`);
      if (!Array.isArray(part.stones)) throw new Error(`[Project] ${ctx}.stones must be an array`);
      return {
        id,
        name: part.name,
        offsetX: requireFiniteNumber(part, 'offsetX', ctx),
        offsetY: requireFiniteNumber(part, 'offsetY', ctx),
        ...(part.locked === true ? { locked: true } : {}),
        ...(part.hidden === true ? { hidden: true } : {}),
        ...(typeof part.groupId === 'string' && part.groupId.length > 0 ? { groupId: part.groupId, ...(typeof part.groupName === 'string' ? { groupName: part.groupName } : {}), ...validateInnerGroups(part.innerGroups) } : {}),
        ...validateSavedOutline(part, ctx),
        ...(part.originalSource ? { originalSource: validateSavedSource({ source: part.originalSource }).source } : {}),
        stones: part.stones.map((stone: unknown, k: number) => validateSavedStone(stone, k)),
      };
    });
  }

  let workingOffset: { x: number; y: number } | undefined = undefined;
  if (obj.workingOffset !== undefined) {
    const offset = asRecord(obj.workingOffset, 'workingOffset');
    workingOffset = { x: requireFiniteNumber(offset, 'x', 'workingOffset'), y: requireFiniteNumber(offset, 'y', 'workingOffset') };
  }

  let designStoneColour: string | undefined = undefined;
  if (obj.designStoneColour !== undefined) {
    if (typeof obj.designStoneColour !== 'string' || !/^#[0-9a-f]{6}$/i.test(obj.designStoneColour)) throw new Error('[Project] designStoneColour must be a colour like #aabbcc');
    designStoneColour = obj.designStoneColour.toLowerCase();
  }

  return {
    schemaVersion: 1,
    ...(obj.objectVersion === 1 ? { objectVersion: 1 } : {}),
    savedAt: obj.savedAt,
    projectName: obj.projectName,
    exportSettings,
    generatorState,
    editableState,
    parts,
    workingOffset,
    designStoneColour,
    activeTool,
    manualToolState,
  };
}

/**
 * Serializes a RhinestoneProjectFile to a formatted JSON string.
 */
export function serializeRhinestoneProject(project: RhinestoneProjectFile): string {
  return JSON.stringify(project, null, 2);
}
