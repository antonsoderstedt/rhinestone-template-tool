/**
 * Cricut-safe SVG export for rhinestone templates.
 *
 * Rules enforced here:
 * - Physical dimensions are always in mm — never px.
 * - Every hole is a <circle> element — never rasterized.
 * - No <image>, no <use>, no nested <svg>.
 * - Output is a plain UTF-8 string — no DOM, no canvas.
 * - Output is deterministic: same template + options → byte-identical SVG.
 */

import type { RhinestoneTemplate, ExportOptions, Stone, CutShape } from '../types/index';
import { circleToStoneCircle } from '../geometry/circle';
import { calculateBounds, expandBounds } from '../geometry/bounds';
import { roundMm } from '../geometry/rounding';

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Escapes characters that would break SVG/XML: &, <, >, ", '
 * Must be applied to every user-supplied string written into the SVG.
 */
function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Formats a number to `decimalPlaces` decimal places using roundMm,
 * then converts to a string. Suitable for SVG coordinate output.
 */
function formatNumber(value: number, decimalPlaces: number): string {
  return roundMm(value, decimalPlaces).toString();
}

/** Resolves ExportOptions to fully-populated values with defaults applied. */
interface ResolvedOptions {
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
  decimalPlaces: number;
  uncalibratedOverride: boolean;
}

function resolveOptions(options: ExportOptions): ResolvedOptions {
  return {
    includeGuideBox: options.includeGuideBox ?? false,
    includeLabels: options.includeLabels ?? false,
    paddingMm: options.paddingMm ?? 5,
    decimalPlaces: options.decimalPlaces ?? 3,
    uncalibratedOverride: options.uncalibratedOverride ?? false,
  };
}

// ─── Stone rendering ──────────────────────────────────────────────────────────

/**
 * The colour the stone will be, as a data attribute. Not the stroke: a different stroke colour would make Design Space
 * split the template into colour layers, and the whole template is cut as one.
 */
function stoneColourAttribute(stone: Stone): string {
  const colour = stone.metadata?.stoneColour ?? stone.metadata?.layerColour;
  return typeof colour === 'string' && /^#[0-9a-f]{6}$/i.test(colour) ? ` data-stone-colour="${colour.toLowerCase()}"` : '';
}

function renderStoneCircle(stone: Stone, dp: number): string {
  const cx = formatNumber(stone.center.x, dp);
  const cy = formatNumber(stone.center.y, dp);
  const r = formatNumber(stone.holeDiameterMm / 2, dp);
  const safeId = escapeXml(stone.id);
  const safeSize = escapeXml(stone.stoneSize);
  const holeDiameter = formatNumber(stone.holeDiameterMm, dp);
  const importedColor =
    typeof stone.metadata?.fill === 'string'
      ? stone.metadata.fill
      : typeof stone.metadata?.stroke === 'string'
        ? stone.metadata.stroke
        : '#000000';
  const safeStroke = escapeXml(importedColor);

  return (
    `    <circle` +
    ` id="stone-${safeId}"` +
    ` cx="${cx}"` +
    ` cy="${cy}"` +
    ` r="${r}"` +
    ` fill="none"` +
    ` stroke="${safeStroke}"` +
    ` stroke-width="0.05"` +
    ` data-stone-id="${safeId}"` +
    ` data-stone-size="${safeSize}"` +
    ` data-hole-diameter-mm="${holeDiameter}"` +
    (stone.metadata?.unidentifiedDiameter ? ' data-stone-unidentified="true"' : '') +
    stoneColourAttribute(stone) +
    ` />`
  );
}

function renderStoneLabel(stone: Stone, dp: number): string {
  const cx = formatNumber(stone.center.x, dp);
  const cy = formatNumber(stone.center.y, dp);
  const safeSize = escapeXml(stone.stoneSize);
  // Font size: 30 % of hole diameter so it fits inside the circle
  const fontSize = formatNumber(stone.holeDiameterMm * 0.3, dp);
  return (
    `    <text` +
    ` x="${cx}"` +
    ` y="${cy}"` +
    ` text-anchor="middle"` +
    ` dominant-baseline="middle"` +
    ` font-size="${fontSize}mm"` +
    ` fill="#666666"` +
    `>${safeSize}</text>`
  );
}

// ─── Cut-shape rendering ──────────────────────────────────────────────────────

function renderCutShape(shape: CutShape, dp: number): string {
  const x = formatNumber(shape.x, dp);
  const y = formatNumber(shape.y, dp);
  const width = formatNumber(shape.widthMm, dp);
  const height = formatNumber(shape.heightMm, dp);
  const safeId = shape.id ? escapeXml(shape.id) : `cut-${x}-${y}`;
  const cornerAttr = (shape.cornerRadiusMm && shape.cornerRadiusMm > 0)
    ? ` rx="${formatNumber(shape.cornerRadiusMm, dp)}" ry="${formatNumber(shape.cornerRadiusMm, dp)}"`
    : '';

  return (
    `    <rect` +
    ` id="cut-${safeId}"` +
    ` x="${x}"` +
    ` y="${y}"` +
    ` width="${width}"` +
    ` height="${height}"` +
    cornerAttr +
    ` fill="none"` +
    ` stroke="#000000"` +
    ` stroke-width="0.1"` +
    ` data-cut-shape="${escapeXml(shape.type)}"` +
    ` />`
  );
}

function cutShapeBounds(shape: CutShape): { minX: number; minY: number; maxX: number; maxY: number } {
  return {
    minX: shape.x,
    minY: shape.y,
    maxX: shape.x + shape.widthMm,
    maxY: shape.y + shape.heightMm,
  };
}

// ─── Grouping ─────────────────────────────────────────────────────────────────

/**
 * Which letter or shape a stone belongs to, so that it arrives in the cutting program as one group: a stencil card,
 * a letter, a motif, or a kept part of the design. Null for stones that belong to no such piece.
 */
export function pieceOfStone(stone: Stone): string | null {
  const metadata = stone.metadata ?? {};
  if (typeof metadata.cardId === 'string') return `card:${metadata.cardId}`;
  if (typeof metadata.piece === 'string') return metadata.piece;
  if (typeof metadata.motif === 'number') return `motif:${metadata.motif}`;
  return null;
}

/** The group key of a stone: its piece, kept apart from the same piece in another part of the design. */
function pieceKey(stone: Stone): string | null {
  const part = typeof stone.metadata?.partId === 'string' ? stone.metadata.partId : '';
  const piece = pieceOfStone(stone);
  if (piece === null) return part ? `${part}|` : null;
  return `${part}|${piece}`;
}

interface Piece {
  stones: Stone[];
  frames: CutShape[];
}

/** The pieces in the order their first stone comes; a stencil card's frame goes into the card's own group. */
function splitIntoPieces(stones: readonly Stone[], cutShapes: readonly CutShape[]): { pieces: Piece[]; loose: Stone[]; frames: CutShape[] } {
  const byKey = new Map<string, Piece>();
  const loose: Stone[] = [];
  for (const stone of stones) {
    const key = pieceKey(stone);
    if (key === null) {
      loose.push(stone);
      continue;
    }
    const piece = byKey.get(key);
    if (piece) piece.stones.push(stone);
    else byKey.set(key, { stones: [stone], frames: [] });
  }
  const frames: CutShape[] = [];
  for (const shape of cutShapes) {
    const piece = shape.id ? byKey.get(`|card:${shape.id}`) : undefined;
    if (piece) piece.frames.push(shape);
    else frames.push(shape);
  }
  return { pieces: [...byKey.values()], loose, frames };
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Serialises a RhinestoneTemplate to a Cricut-safe SVG string.
 *
 * Physical rules:
 * - `width` and `height` are expressed in mm units on the root <svg> element.
 * - `viewBox` uses the same mm coordinate space.
 * - Every stone is a `<circle>` — never a path, rect, or raster image.
 *
 * @throws {Error} if `template.unit` is not `"mm"`.
 */
export function createBasicSvgExport(
  template: RhinestoneTemplate,
  options: ExportOptions = {},
): string {
  // ── Guard ──────────────────────────────────────────────────────────────────
  if (template.unit !== 'mm') {
    throw new Error(
      `createBasicSvgExport requires template.unit === "mm", got "${template.unit}". ` +
        `All internal measurements must be in millimeters.`,
    );
  }

  const opts = resolveOptions(options);
  const dp = opts.decimalPlaces;

  // ── Determine canvas size ──────────────────────────────────────────────────
  let minX: number;
  let minY: number;
  let canvasWidth: number;
  let canvasHeight: number;

  const cutShapes = template.cutShapes ?? [];

  if (template.stones.length === 0 && cutShapes.length === 0) {
    // Empty template — use declared dimensions if available, otherwise 0×0
    minX = 0;
    minY = 0;
    canvasWidth = template.widthMm ?? 0;
    canvasHeight = template.heightMm ?? 0;
  } else {
    const stoneCircles = template.stones.map(circleToStoneCircle);
    const stoneBounds = template.stones.length > 0 ? calculateBounds(stoneCircles) : null;

    // Include cut shapes in the bounds so the viewBox covers frames too.
    let rawMinX = stoneBounds ? stoneBounds.minX : Infinity;
    let rawMinY = stoneBounds ? stoneBounds.minY : Infinity;
    let rawMaxX = stoneBounds ? stoneBounds.maxX : -Infinity;
    let rawMaxY = stoneBounds ? stoneBounds.maxY : -Infinity;
    for (const shape of cutShapes) {
      const b = cutShapeBounds(shape);
      rawMinX = Math.min(rawMinX, b.minX);
      rawMinY = Math.min(rawMinY, b.minY);
      rawMaxX = Math.max(rawMaxX, b.maxX);
      rawMaxY = Math.max(rawMaxY, b.maxY);
    }

    const padded = expandBounds(
      { minX: rawMinX, minY: rawMinY, maxX: rawMaxX, maxY: rawMaxY, width: rawMaxX - rawMinX, height: rawMaxY - rawMinY },
      opts.paddingMm,
    );
    minX = padded.minX;
    minY = padded.minY;
    canvasWidth = padded.width;
    canvasHeight = padded.height;
  }

  const fMinX = formatNumber(minX, dp);
  const fMinY = formatNumber(minY, dp);
  const fWidth = formatNumber(canvasWidth, dp);
  const fHeight = formatNumber(canvasHeight, dp);

  const safeTemplateId = escapeXml(template.id);
  const safeTemplateName = escapeXml(template.name);

  // ── Layers ─────────────────────────────────────────────────────────────────
  const lines: string[] = [];

  // Guide box layer
  if (opts.includeGuideBox && template.stones.length > 0) {
    lines.push(`  <g id="guide">`);
    lines.push(
      `    <rect` +
        ` x="${fMinX}"` +
        ` y="${fMinY}"` +
        ` width="${fWidth}"` +
        ` height="${fHeight}"` +
        ` fill="none"` +
        ` stroke="#cccccc"` +
        ` stroke-width="0.1"` +
        ` />`,
    );
    lines.push(`  </g>`);
  } else {
    lines.push(`  <g id="guide" />`);
  }

  // Every letter or shape is a group of its own (frame and holes together), so it can be moved and arranged by
  // itself in Design Space. What belongs to no piece stays in the "cuts" and "stones" layers.
  const { pieces, loose, frames } = splitIntoPieces(template.stones, cutShapes);

  // Cut-shapes layer (frames that belong to no piece)
  if (frames.length > 0) {
    lines.push(`  <g id="cuts">`);
    for (const shape of frames) {
      lines.push(renderCutShape(shape, dp));
    }
    lines.push(`  </g>`);
  } else {
    lines.push(`  <g id="cuts" />`);
  }

  pieces.forEach((piece, index) => {
    lines.push(`  <g id="piece-${index + 1}">`);
    for (const shape of piece.frames) lines.push(renderCutShape(shape, dp));
    for (const stone of piece.stones) lines.push(renderStoneCircle(stone, dp));
    lines.push(`  </g>`);
  });

  // Stones layer
  if (loose.length > 0 || pieces.length === 0) {
    lines.push(`  <g id="stones">`);
    for (const stone of loose) {
      lines.push(renderStoneCircle(stone, dp));
    }
    lines.push(`  </g>`);
  }

  // Labels layer
  if (opts.includeLabels && template.stones.length > 0) {
    lines.push(`  <g id="labels">`);
    for (const stone of template.stones) {
      lines.push(renderStoneLabel(stone, dp));
    }
    lines.push(`  </g>`);
  } else {
    lines.push(`  <g id="labels" />`);
  }

  // ── Assemble SVG ───────────────────────────────────────────────────────────
  const svgLines: string[] = [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg`,
    `  xmlns="http://www.w3.org/2000/svg"`,
    `  width="${fWidth}mm"`,
    `  height="${fHeight}mm"`,
    `  viewBox="${fMinX} ${fMinY} ${fWidth} ${fHeight}"`,
    `  data-template-id="${safeTemplateId}"`,
    `  data-template-name="${safeTemplateName}"`,
    `  data-unit="mm"`,
    ...(opts.uncalibratedOverride ? [`  data-calibration="uncalibrated-override"`] : []),
    `>`,
    `  <title>${safeTemplateName}</title>`,
    `  <desc>Rhinestone template — ${safeTemplateName} — ${template.stones.length} stone(s)${
      opts.uncalibratedOverride
        ? ' — exported WITHOUT an approved calibration profile (user override); hole sizes are unverified defaults'
        : ''
    }</desc>`,
    ...lines,
    `</svg>`,
  ];

  return svgLines.join('\n');
}
