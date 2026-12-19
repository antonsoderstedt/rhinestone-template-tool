/**
 * Outline-text rhinestone template generator.
 *
 * Converts text → vector glyph polylines → rhinestone template.
 *
 * Font Outline Foundation v1 — legacy glyph outlines come from the built-in
 * vector font, while bundled OpenType fonts use parsed font outlines.
 *
 * Pipeline:
 *   text input
 *   → character → VectorGlyph (font units)
 *   → lay out glyphs line-by-line (mm)
 *   → apply alignment offset per line
 *   → optional scalePolylinesToFit (targetWidthMm / targetHeightMm)
 *   → createPolylineRhinestoneTemplate (samples stones along outlines)
 *   → RhinestoneTemplate with metadata
 */

import type { StoneSizeId, RhinestoneTemplate, Stone } from '../types/index';
import type { DensityPreset } from '../spacing/density';
import type { Polyline } from '../path/polyline';
import { createPolylineRhinestoneTemplate } from '../path/pathTemplate';
import { scalePolylinesToFit } from '../sizing/scalePolylines';
import { warpPolylinesOnArc } from '../geometry/textArc';
import { getVectorGlyph, BUILT_IN_VECTOR_FONT } from './vectorFont';
import { createRhinestoneTemplate } from '../template/createTemplate';
import type { TemplateFillMode } from '../fill/fillTemplate';
import type { FillPattern } from '../fill/polygonFill';
import { DEFAULT_OUTLINE_FONT_ID, getOutlineFontDefinition, getSupportedTextCoverageModes, isKnownOutlineFontId, LEGACY_OUTLINE_FONT_ID } from './fontRegistry';
import { findUnsupportedCharacters, loadOutlineFont } from './fontLoader';
import { layoutTextToOpenTypePolylines } from './openTypeGeometry';
import type { TemplateCoverageMode, ContourCoverageSettings } from '../fill/fillTemplate';
import { createPolylineFilledRhinestoneTemplate } from '../fill/fillTemplate';
import type { FillPlacementPattern, RadialPlacementSettings } from '../fill/placementPatterns';
import { createGlyphScanlineFillTemplate } from './glyphScanlineFill';
import { createArtworkTemplate, type ArtworkLook } from '../artwork/artworkTemplate';

// ─── Options ──────────────────────────────────────────────────────────────────

export type OutlineTextAlign = 'left' | 'center' | 'right';
export type OutlineTextStyle = 'outline' | 'filled-typography';

export interface CreateOutlineTextTemplateOptions {
  id: string;
  name: string;
  /** Text to render. Use '\n' for multiline. */
  text: string;
  stoneSize: StoneSizeId;
  /** Filled letters with two stone sizes: this smaller stone goes along the edge and in thin strokes, `stoneSize` fills the inside (ADR 0076). Ignored for outline text. */
  edgeStoneSize?: StoneSizeId;
  /** High-level text intent used when low-level coverage settings are omitted. */
  outlineTextStyle?: OutlineTextStyle;
  /** Defaults to the legacy built-in vector font for backward compatibility. */
  fontId?: string;
  /**
   * Desired character height in mm.
   * Scales glyphs from font units: scale = fontSizeMm / unitsPerEm.
   * Default: 25.
   */
  fontSizeMm?: number;
  /** Scale all polylines to this width after layout (mm). */
  targetWidthMm?: number;
  /** Scale all polylines to this height after layout (mm). */
  targetHeightMm?: number;
  /** Default: true. */
  preserveAspectRatio?: boolean;
  /** Horizontal alignment for multiline text. Default: 'left'. */
  align?: OutlineTextAlign;
  /** Bend strength for arc-warped text. 0 keeps the text straight. */
  curveAmount?: number;
  /**
   * Extra horizontal gap between adjacent glyphs (mm).
   * Added after each character advance width except the last character in a line.
   * Default: 2.
   */
  letterSpacingMm?: number;
  /**
   * Vertical gap between the bottom of one text line and the top of the next (mm).
   * Total line advance = fontSizeMm + lineSpacingMm.
   * Default: 8.
   */
  lineSpacingMm?: number;
  /** Density preset for stone spacing. */
  densityPreset?: DensityPreset;
  /** Required when densityPreset is 'custom'. */
  customSpacingMm?: number;
  /**
   * Explicit centre-to-centre spacing in mm.
   * Overrides densityPreset when set.
   */
  spacingMm?: number;
  materialProfileId?: string;
  /** Coverage mode for the generated text. Defaults to outline for legacy and fill for bundled fonts. */
  coverageMode?: TemplateCoverageMode;
  /**
   * Fill mode for closed glyph shapes (e.g. the oval in 'O').
   * Defaults to outline for legacy and fill for bundled fonts.
   */
  fillMode?: TemplateFillMode;
  /** Fill grid pattern. Default: 'offset-grid'. */
  fillPattern?: FillPattern;
  /** Fill placement pattern. Only relevant when coverage includes fill. */
  placementPattern?: FillPlacementPattern;
  /**
   * Minimum edge clearance for fill stones. Bundled text fonts default to
   * centre-inside placement so narrow strokes still receive stones.
   */
  fillEdgeInsetMm?: number;
  contourSettings?: Partial<ContourCoverageSettings>;
  radialSettings?: Partial<RadialPlacementSettings>;
}

interface NormalizedOutlineTextTemplateOptions extends CreateOutlineTextTemplateOptions {
  fontId: string;
}

function normalizeOutlineOptions(
  options: CreateOutlineTextTemplateOptions,
): NormalizedOutlineTextTemplateOptions {
  return {
    ...options,
    fontId: options.fontId ?? DEFAULT_OUTLINE_FONT_ID,
  };
}

function validateOutlineOptions(options: NormalizedOutlineTextTemplateOptions) {
  const {
    id,
    name,
    text,
    fontSizeMm = 25,
    letterSpacingMm = 2,
    lineSpacingMm = 8,
    targetWidthMm,
    targetHeightMm,
  } = options;

  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error('createOutlineTextTemplate: "id" must be a non-empty string.');
  }
  if (typeof name !== 'string' || name.trim().length === 0) {
    throw new Error('createOutlineTextTemplate: "name" must be a non-empty string.');
  }
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw new Error('createOutlineTextTemplate: "text" must be a non-empty string.');
  }
  if (!isFinite(fontSizeMm) || fontSizeMm <= 0) {
    throw new Error(`createOutlineTextTemplate: "fontSizeMm" must be a positive finite number, got ${fontSizeMm}.`);
  }
  if (!isFinite(letterSpacingMm) || letterSpacingMm < 0) {
    throw new Error(`createOutlineTextTemplate: "letterSpacingMm" must be >= 0, got ${letterSpacingMm}.`);
  }
  if (!isFinite(lineSpacingMm) || lineSpacingMm < 0) {
    throw new Error(`createOutlineTextTemplate: "lineSpacingMm" must be >= 0, got ${lineSpacingMm}.`);
  }
  if (targetWidthMm !== undefined && (!isFinite(targetWidthMm) || targetWidthMm <= 0)) {
    throw new Error(`createOutlineTextTemplate: "targetWidthMm" must be a positive finite number, got ${targetWidthMm}.`);
  }
  if (targetHeightMm !== undefined && (!isFinite(targetHeightMm) || targetHeightMm <= 0)) {
    throw new Error(`createOutlineTextTemplate: "targetHeightMm" must be a positive finite number, got ${targetHeightMm}.`);
  }
  if (options.fillEdgeInsetMm !== undefined && (!isFinite(options.fillEdgeInsetMm) || options.fillEdgeInsetMm < 0)) {
    throw new Error(`createOutlineTextTemplate: "fillEdgeInsetMm" must be a non-negative finite number, got ${options.fillEdgeInsetMm}.`);
  }
  if (options.fontId !== LEGACY_OUTLINE_FONT_ID && !isKnownOutlineFontId(options.fontId)) {
    throw new Error(`Unknown outline fontId: ${options.fontId}`);
  }
}

function defaultFillModeForOutlineFont(fontId: string): TemplateFillMode {
  return getOutlineFontDefinition(fontId).preferredTextCoverageMode;
}

function coverageModeFromOutlineTextStyle(style: OutlineTextStyle | undefined): TemplateFillMode | undefined {
  if (style === 'outline') return 'outline';
  if (style === 'filled-typography') return 'outline-fill';
  return undefined;
}

function inferOutlineTextStyle(
  coverageMode: TemplateCoverageMode,
  fillMode: TemplateFillMode,
): OutlineTextStyle {
  if (coverageMode === 'fill' || coverageMode === 'outline-fill' || fillMode === 'fill' || fillMode === 'outline-fill') {
    return 'filled-typography';
  }
  return 'outline';
}

function resolveTextCoverageModes(
  options: NormalizedOutlineTextTemplateOptions,
): { coverageMode: TemplateCoverageMode; fillMode: TemplateFillMode } {
  const supportedCoverageModes = getSupportedTextCoverageModes(options.fontId);
  const preferredFillMode = defaultFillModeForOutlineFont(options.fontId);
  const requestedStyleMode = coverageModeFromOutlineTextStyle(options.outlineTextStyle);

  if (options.coverageMode !== undefined) {
    const coverageMode = supportedCoverageModes.includes(options.coverageMode)
      ? options.coverageMode
      : preferredFillMode;
    const requestedFillMode = coverageMode === 'contour'
      ? options.fillMode ?? preferredFillMode
      : coverageMode;
    const fillMode = coverageMode === 'contour'
      ? (supportedCoverageModes.includes(requestedFillMode) ? requestedFillMode : preferredFillMode)
      : requestedFillMode;

    return {
      coverageMode,
      fillMode,
    };
  }

  const requestedFillMode = options.fillMode ?? requestedStyleMode ?? preferredFillMode;
  const fillMode = supportedCoverageModes.includes(requestedFillMode)
    ? requestedFillMode
    : preferredFillMode;
  return {
    coverageMode: fillMode,
    fillMode,
  };
}

function resolveTextFillEdgeInsetMm(
  options: NormalizedOutlineTextTemplateOptions,
  coverageMode: TemplateCoverageMode,
): number | undefined {
  if (options.fillEdgeInsetMm !== undefined) return options.fillEdgeInsetMm;
  if (coverageMode !== 'fill' && coverageMode !== 'outline-fill') return undefined;
  if (options.fontId === LEGACY_OUTLINE_FONT_ID) return undefined;
  return 0;
}

function layoutLegacyVectorTextPolylines(options: NormalizedOutlineTextTemplateOptions): Polyline[] {
  const {
    text,
    fontSizeMm = 25,
    align = 'left',
    letterSpacingMm = 2,
    lineSpacingMm = 8,
  } = options;

  const font = BUILT_IN_VECTOR_FONT;
  const scale = fontSizeMm / font.unitsPerEm;
  const lines = text.split('\n');
  const lineAdvanceMm = fontSizeMm + lineSpacingMm;

  interface LineGroup {
    polylines: Polyline[];
    widthMm: number;
  }

  const lineGroups: LineGroup[] = [];

  for (const line of lines) {
    let curX = 0;
    const linePolylines: Polyline[] = [];
    const chars = [...line];

    for (let ci = 0; ci < chars.length; ci++) {
      const glyph = getVectorGlyph(chars[ci]);

      for (const pl of glyph.polylines) {
        linePolylines.push({
          points: pl.points.map((pt) => ({
            x: pt.x * scale + curX,
            y: pt.y * scale,
          })),
          closed: pl.closed,
        });
      }

      curX += glyph.advanceWidth * scale;
      if (ci < chars.length - 1) {
        curX += letterSpacingMm;
      }
    }

    lineGroups.push({ polylines: linePolylines, widthMm: curX });
  }

  const maxWidthMm = Math.max(...lineGroups.map((group) => group.widthMm), 0);
  const allPolylines: Polyline[] = [];

  for (let li = 0; li < lineGroups.length; li++) {
    const group = lineGroups[li]!;
    const lineOffsetY = li * lineAdvanceMm;
    let offsetX = 0;
    if (align === 'center') {
      offsetX = (maxWidthMm - group.widthMm) / 2;
    } else if (align === 'right') {
      offsetX = maxWidthMm - group.widthMm;
    }

    for (const pl of group.polylines) {
      allPolylines.push({
        points: pl.points.map((pt) => ({
          x: pt.x + offsetX,
          y: pt.y + lineOffsetY,
        })),
        closed: pl.closed,
      });
    }
  }

  return allPolylines.filter((pl) => pl.points.length >= 2);
}

/** The polylines where the text sits on the canvas: scaled to the target size, then bent by the curve. */
function finalizeOutlinePolylines(options: NormalizedOutlineTextTemplateOptions, polylines: Polyline[]): Polyline[] {
  let finalPolylines = polylines;
  if (options.targetWidthMm !== undefined || options.targetHeightMm !== undefined) {
    finalPolylines = scalePolylinesToFit(polylines, {
      targetWidthMm: options.targetWidthMm,
      targetHeightMm: options.targetHeightMm,
      preserveAspectRatio: options.preserveAspectRatio ?? true,
      originXmm: 10,
      originYmm: 10,
    });
  }
  if (typeof options.curveAmount === 'number' && isFinite(options.curveAmount)) {
    finalPolylines = warpPolylinesOnArc(finalPolylines, { curveAmount: options.curveAmount });
  }
  return finalPolylines;
}

function createOutlineTemplateFromPolylines(
  options: NormalizedOutlineTextTemplateOptions,
  validPolylines: Polyline[],
  metadataOverrides: Record<string, string | number | boolean>,
): RhinestoneTemplate {
  const {
    id,
    name,
    stoneSize,
    targetWidthMm,
    targetHeightMm,
    preserveAspectRatio = true,
    densityPreset,
    customSpacingMm,
    spacingMm,
    materialProfileId,
    coverageMode: requestedCoverageMode,
    fillMode: requestedFillMode,
    fillPattern = 'offset-grid',
    placementPattern = 'default',
    contourSettings,
    radialSettings,
  } = options;
  const { coverageMode, fillMode } = resolveTextCoverageModes({
    ...options,
    coverageMode: requestedCoverageMode,
    fillMode: requestedFillMode,
  });
  const fillEdgeInsetMm = resolveTextFillEdgeInsetMm(options, coverageMode);

  if (validPolylines.length === 0) {
    throw new Error(
      'createOutlineTextTemplate: text produced no drawable polylines. ' +
        'Ensure at least one character has visible strokes (not all whitespace).',
    );
  }

  const finalPolylines = finalizeOutlinePolylines(options, validPolylines);

  const metadata: Record<string, string | number | boolean> = {
    generatedBy: 'createOutlineTextTemplate',
    text: options.text,
    outlineTextStyle: inferOutlineTextStyle(coverageMode, fillMode),
    fontSizeMm: options.fontSizeMm ?? 25,
    preserveAspectRatio,
    align: options.align ?? 'left',
    letterSpacingMm: options.letterSpacingMm ?? 2,
    lineSpacingMm: options.lineSpacingMm ?? 8,
    curveAmount: options.curveAmount ?? 0,
    fontId: options.fontId,
    ...metadataOverrides,
  };
  if (targetWidthMm !== undefined) metadata['targetWidthMm'] = targetWidthMm;
  if (targetHeightMm !== undefined) metadata['targetHeightMm'] = targetHeightMm;
  if (densityPreset !== undefined) metadata['densityPreset'] = densityPreset;
  if (customSpacingMm !== undefined) metadata['customSpacingMm'] = customSpacingMm;
  metadata['coverageMode'] = coverageMode ?? fillMode;
  metadata['fillMode'] = fillMode;
  metadata['fillPattern'] = fillPattern;
  metadata['placementPattern'] = placementPattern;
  if (fillEdgeInsetMm !== undefined) metadata['fillEdgeInsetMm'] = fillEdgeInsetMm;

  const sortStonesForCollisionResolution = (stones: readonly Stone[]): Stone[] => [...stones].sort((left, right) => {
    const leftPriority = typeof left.metadata?.collisionPriority === 'number' ? left.metadata.collisionPriority : 0;
    const rightPriority = typeof right.metadata?.collisionPriority === 'number' ? right.metadata.collisionPriority : 0;
    const priorityDelta = rightPriority - leftPriority;
    if (priorityDelta !== 0) return priorityDelta;

    const yDelta = left.center.y - right.center.y;
    if (Math.abs(yDelta) > 0.0001) return yDelta;
    const xDelta = left.center.x - right.center.x;
    if (Math.abs(xDelta) > 0.0001) return xDelta;
    return left.id.localeCompare(right.id);
  });

  const sortStonesByGeometry = (stones: readonly Stone[]): Stone[] => [...stones].sort((left, right) => {
    const yDelta = left.center.y - right.center.y;
    if (Math.abs(yDelta) > 0.0001) return yDelta;
    const xDelta = left.center.x - right.center.x;
    if (Math.abs(xDelta) > 0.0001) return xDelta;
    return left.id.localeCompare(right.id);
  });

  const dedupeTemplateStones = (templateStones: readonly Stone[], templateMetadata: Record<string, string | number | boolean>): RhinestoneTemplate => {
    const sortedTemplateStones = sortStonesForCollisionResolution(templateStones);

    const withSourceCounts = (stones: readonly Stone[]) => {
      const outlineStoneCount = stones.filter((stone) => stone.metadata?.collisionSource === 'outline').length;
      const fillStoneCount = stones.filter((stone) => stone.metadata?.collisionSource === 'fill').length;
      return {
        ...templateMetadata,
        ...(outlineStoneCount > 0 && { outlineStoneCount }),
        ...(fillStoneCount > 0 && { fillStoneCount }),
      };
    };

    if (sortedTemplateStones.length < 2) {
      return createRhinestoneTemplate({
        id,
        name,
        stones: sortStonesByGeometry(sortedTemplateStones),
        metadata: withSourceCounts(sortStonesByGeometry(sortedTemplateStones)),
      });
    }

    const keptStones: Stone[] = [];
    for (const stone of sortedTemplateStones) {
      let tooClose = false;
      const minDist2 = stone.holeDiameterMm * stone.holeDiameterMm;
      for (const prev of keptStones) {
        const dx = stone.center.x - prev.center.x;
        const dy = stone.center.y - prev.center.y;
        if (dx * dx + dy * dy < minDist2) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) keptStones.push(stone);
    }

    return createRhinestoneTemplate({
      id,
      name,
      stones: sortStonesByGeometry(keptStones),
      metadata: withSourceCounts(sortStonesByGeometry(keptStones)),
    });
  };

  // Letters of a real font go through the same layout as artwork: rows of stones that follow the letter, one centre
  // row for thin strokes, nothing outside the letter, and one spacing rule. The older generators remain for the
  // built-in stroke font (its letters are lines, not shapes) and for the special placement patterns.
  if (options.fontId !== LEGACY_OUTLINE_FONT_ID && placementPattern === 'default' && fillPattern === 'offset-grid') {
    const look: ArtworkLook = coverageMode === 'fill' || coverageMode === 'outline-fill' ? 'solid' : coverageMode === 'contour' ? 'rows' : 'outline';
    const artwork = createArtworkTemplate({
      id,
      name,
      shapes: [
        {
          order: 0,
          element: 'path',
          polylines: finalPolylines.map((polyline) => ({ ...polyline, closed: true })),
          fill: '#000000',
          fillOpacity: 1,
          stroke: null,
          strokeWidth: 0,
          strokeOpacity: 1,
          opacity: 1,
          fillRule: 'nonzero',
        },
      ],
      stoneSize,
      look,
      rowCount: contourSettings?.rowCount,
      ...(look === 'solid' && options.edgeStoneSize ? { edgeStoneSize: options.edgeStoneSize } : {}),
      overhang: true,
      densityPreset,
      customSpacingMm: customSpacingMm ?? spacingMm,
      materialProfileId,
      metadata: { ...metadata, textPlacementStrategy: 'artwork-rows-v1' },
    });
    // The black fill above is only a mask for glyph geometry. It must not
    // become a user-selected stone colour when the cutter file is read back.
    return { ...artwork.template, stones: artwork.template.stones.map(stone => {
      const metadata = { ...stone.metadata };
      delete metadata.layerColour;
      return { ...stone, metadata };
    }) };
  }

  if (
    options.fontId !== LEGACY_OUTLINE_FONT_ID &&
    coverageMode === 'fill' &&
    placementPattern === 'default' &&
    fillPattern === 'offset-grid'
  ) {
    return createGlyphScanlineFillTemplate({
      id,
      name,
      polylines: finalPolylines,
      stoneSize,
      spacingMm,
      densityPreset,
      customSpacingMm,
      materialProfileId,
      metadata,
    });
  }

  if (
    options.fontId !== LEGACY_OUTLINE_FONT_ID &&
    coverageMode === 'outline-fill' &&
    placementPattern === 'default' &&
    fillPattern === 'offset-grid'
  ) {
    const outlineTemplate = createPolylineRhinestoneTemplate({
      id: `${id}-outline-pass`,
      name: `${name} outline pass`,
      polylines: finalPolylines,
      stoneSize,
      spacingMm,
      densityPreset,
      customSpacingMm,
      materialProfileId,
    });
    const fillTemplate = createGlyphScanlineFillTemplate({
      id: `${id}-fill-pass`,
      name: `${name} fill pass`,
      polylines: finalPolylines,
      stoneSize,
      spacingMm,
      densityPreset,
      customSpacingMm,
      materialProfileId,
      existingStones: outlineTemplate.stones,
      metadata,
    });
    const combinedMetadata = {
      ...metadata,
      textPlacementStrategy: 'glyph-scanline-outline-fill-v1',
    };
    return dedupeTemplateStones([...outlineTemplate.stones, ...fillTemplate.stones], combinedMetadata);
  }

  const template = createPolylineFilledRhinestoneTemplate({
    id,
    name,
    polylines: finalPolylines,
    stoneSize,
    coverageMode,
    fillMode,
    fillPattern,
    placementPattern,
    fillEdgeInsetMm,
    contourSettings,
    radialSettings,
    spacingMm,
    densityPreset,
    customSpacingMm,
    materialProfileId,
    metadata,
  });

  return dedupeTemplateStones(template.stones, template.metadata ?? metadata);
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Converts text to a rhinestone outline template using the built-in
 * vector font.
 *
 * @throws if id, name, or text is empty.
 * @throws if fontSizeMm, letterSpacingMm, lineSpacingMm, or target dimensions
 *   are invalid.
 * @throws if the text produces no drawable polylines (all whitespace).
 */
export function createOutlineTextTemplate(
  options: CreateOutlineTextTemplateOptions,
): RhinestoneTemplate {
  const normalized = normalizeOutlineOptions(options);
  validateOutlineOptions(normalized);

  const fontDefinition = getOutlineFontDefinition(normalized.fontId);
  if (!fontDefinition.isLegacy) {
    throw new Error(
      `createOutlineTextTemplate: fontId "${normalized.fontId}" requires the async outline font pipeline. ` +
        'Use createOutlineTextTemplateAsync for bundled OpenType fonts.',
    );
  }

  return createOutlineTemplateFromPolylines(normalized, layoutLegacyVectorTextPolylines(normalized), {
    fontMode: 'built-in-vector-outline-v1',
    fontFamily: fontDefinition.fontFamily,
    fontDisplayName: fontDefinition.displayName,
  });
}

export async function createOutlineTextTemplateAsync(
  options: CreateOutlineTextTemplateOptions,
): Promise<RhinestoneTemplate> {
  const normalized = normalizeOutlineOptions(options);
  validateOutlineOptions(normalized);

  const fontDefinition = getOutlineFontDefinition(normalized.fontId);
  if (fontDefinition.isLegacy) {
    return createOutlineTextTemplate(normalized);
  }

  // A font that lacks Å Ä Ö or punctuation is still fine for text that does not use them.
  const loadedFont = await loadOutlineFont(normalized.fontId, { allowMissingExtendedCharacters: true });
  if (!loadedFont.font) {
    return createOutlineTextTemplate({ ...normalized, fontId: LEGACY_OUTLINE_FONT_ID });
  }

  const unsupported = findUnsupportedCharacters(loadedFont.font, normalized.text);
  if (unsupported.length > 0) {
    throw new Error(
      `Font ${fontDefinition.displayName} has no glyph for: ${unsupported.join(' ')}. Remove ${unsupported.length === 1 ? 'it' : 'them'} from the text or choose another font.`,
    );
  }

  const polylines = layoutTextToOpenTypePolylines({
    text: normalized.text,
    font: loadedFont.font,
    fontSizeMm: normalized.fontSizeMm ?? 25,
    align: normalized.align ?? 'left',
    letterSpacingMm: normalized.letterSpacingMm ?? 2,
    lineSpacingMm: normalized.lineSpacingMm ?? 8,
  });

  return createOutlineTemplateFromPolylines(normalized, polylines, {
    fontMode: 'bundled-opentype-outline-v1',
    fontFamily: fontDefinition.fontFamily,
    fontDisplayName: fontDefinition.displayName,
    fontLicense: fontDefinition.license,
  });
}

/**
 * The closed outlines of the letters, where the text sits on the canvas (same layout, size and curve as
 * `createOutlineTextTemplateAsync`), for Combine. Only fonts with real letter shapes have outlines: the built-in stroke font is
 * made of lines, so it gives an empty list.
 */
export async function createOutlineTextOutlinesAsync(options: CreateOutlineTextTemplateOptions): Promise<{ x: number; y: number }[][]> {
  const normalized = normalizeOutlineOptions(options);
  validateOutlineOptions(normalized);
  const fontDefinition = getOutlineFontDefinition(normalized.fontId);
  if (fontDefinition.isLegacy) return [];
  const loadedFont = await loadOutlineFont(normalized.fontId, { allowMissingExtendedCharacters: true });
  if (!loadedFont.font) return [];
  if (findUnsupportedCharacters(loadedFont.font, normalized.text).length > 0) return [];
  const polylines = layoutTextToOpenTypePolylines({
    text: normalized.text,
    font: loadedFont.font,
    fontSizeMm: normalized.fontSizeMm ?? 25,
    align: normalized.align ?? 'left',
    letterSpacingMm: normalized.letterSpacingMm ?? 2,
    lineSpacingMm: normalized.lineSpacingMm ?? 8,
  });
  return finalizeOutlinePolylines(normalized, polylines)
    .filter((polyline) => polyline.closed !== false && polyline.points.length >= 3)
    .map((polyline) => polyline.points.map((point) => ({ x: point.x, y: point.y })));
}
