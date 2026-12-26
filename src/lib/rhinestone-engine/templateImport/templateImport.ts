/**
 * Rhinestone Template Import
 *
 * Imports SVG files containing pre-placed rhinestones as individual editable stones.
 * This is NOT the SVG shape-to-rhinestones converter — this imports existing templates
 * where each stone is already represented as a circle, ellipse, or circular path.
 *
 * Preserves:
 * - Stone positions
 * - Stone sizes (diameters)
 * - Colors (fill/stroke)
 * - Groups (as metadata)
 * - Import order
 *
 * Security: Uses the same safe SVG parser as SVG upload.
 * No scripts, no external resources, no DOM rendering.
 */

import { parseSvgAttributes, validateSafeSvgInput, stripSvgStyleElements } from '../svg/svgParser';
import { applySvgTransform, parseSvgTransform, type SvgTransform } from '../svg/svgTransform';
import { findUnsafeSvgContent, parsePath, pointsAttr, templatePaint, lengthMm, parseColour } from '../svg/svgImport';
import type { Point, StoneSizeId } from '../types/index';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ImportedStone {
  center: Point;
  diameterMm: number;
  declaredSize?: StoneSizeId;
  /** Untrusted until it matches the hole after the user's final calibration. */
  sourceLabel?: { ss: StoneSizeId; diameterMm: number };
  unidentifiedDiameter?: boolean;
  /** Physical colour, independent of the paint used for a cut line. */
  stoneColour?: string;
  fill: string | null;
  stroke: string | null;
  group: string | null;
  originalIndex: number;
}

export interface TemplateImportResult {
  /** Drawing coordinates before normalization, for checking a source page. */
  sourceBounds?: { minX: number; minY: number; maxX: number; maxY: number; scale: number };
  needsScaleConfirmation: boolean;
  duplicates: Array<{
    kind: 'exact' | 'near' | 'conflict' | 'review';
    distanceMm: number;
    sources: [number, number];
    groups: [string | null, string | null];
  }>;
  stones: ImportedStone[];
  widthMm: number;
  heightMm: number;
  detectedDiameters: number[];
  detectedColors: string[];
  ignoredElements: number;
  warnings: string[];
}

export interface TemplateImportOptions {
  svgText: string;
  deduplicateTolerance?: number;
  /** An exact hole sheet must not approximate ovals or artwork as round holes. */
  exactCirclesOnly?: boolean;
  /**
   * Scale the drawing to the page width the file states (`width="300mm"` with a viewBox in other units, as CorelDRAW writes
   * it). Off by default: the alphabet readers are built on viewBox units being taken as mm. On for templates a user imports.
   */
  applyPageScale?: boolean;
  /** Opt-in for external artwork that uses its paint as the stone colour. */
  usePaintAsColour?: boolean;
}

// ─── Configuration ────────────────────────────────────────────────────────────

const DEFAULT_DEDUPLICATE_TOLERANCE = 0.01; // mm
const ELLIPSE_CIRCULARITY_TOLERANCE = 0.15; // Max deviation from 1.0 aspect ratio (was 0.1)
const PATH_CIRCULARITY_TOLERANCE = 0.15;
const MAX_STONES = 50000;

// ─── Stone Size Estimation ────────────────────────────────────────────────────

/**
 * A circle in an imported template can be drawn at the size of the stone or at the size of the hole cut for it (a little
 * larger). Each stone size is matched against both, and the nearest wins; the result is only a fallback label, the circle
 * itself keeps its diameter. Holes are the Magic Flock values; stones the typical sizes.
 */
const STONE_SIZE_TARGETS: Array<{ id: StoneSizeId; stoneMm: number; holeMm: number }> = [
  { id: 'SS6', stoneMm: 2.0, holeMm: 2.54 },
  { id: 'SS8', stoneMm: 2.4, holeMm: 3.0 },
  { id: 'SS10', stoneMm: 2.8, holeMm: 3.43 },
  { id: 'SS12', stoneMm: 3.1, holeMm: 3.8 },
  { id: 'SS16', stoneMm: 3.9, holeMm: 4.394 },
  { id: 'SS20', stoneMm: 4.7, holeMm: 5.283 },
];
const STONE_SIZE_MATCH_TOLERANCE_MM = 0.3;

export function estimateStoneSizeId(diameterMm: number): StoneSizeId | null {
  let bestMatch: StoneSizeId | null = null;
  let minDistance = Infinity;

  for (const { id, stoneMm, holeMm } of STONE_SIZE_TARGETS) {
    const distance = Math.min(Math.abs(diameterMm - stoneMm), Math.abs(diameterMm - holeMm));
    if (distance <= STONE_SIZE_MATCH_TOLERANCE_MM && distance < minDistance) {
      bestMatch = id;
      minDistance = distance;
    }
  }

  return bestMatch;
}

// ─── SVG Unit Conversion ──────────────────────────────────────────────────────

function parseViewBox(viewBoxAttr: string | undefined): { width: number; height: number; minX: number; minY: number } | null {
  if (!viewBoxAttr) return null;
  const parts = viewBoxAttr.trim().split(/[\s,]+/);
  if (parts.length !== 4) return null;
  const [minX, minY, width, height] = parts.map(Number);
  if (parts.some((p) => !isFinite(Number(p)))) return null;
  return { minX: minX!, minY: minY!, width: width!, height: height! };
}

const CSS_MM = 25.4 / 96;

// Relative positions are normalised after import, so the page's translation
// cancels out. Apply its scale to paths, circles and group translations alike.
function pageScale(root: Record<string, string>, box: ReturnType<typeof parseViewBox>, exact = false) {
  const dimension = (value: string | undefined) => {
    // Unitless page dimensions are CSS lengths. They affect the aspect ratio,
    // but cannot independently confirm a physical width for cutting.
    if (!value || (!exact && !/[a-z]\s*$/i.test(value))) return null;
    const mm = lengthMm(value);
    if (mm !== null && (!Number.isFinite(mm) || mm <= 0)) throw new Error('Invalid SVG page size.');
    return mm;
  };
  const w = dimension(root.width);
  const h = dimension(root.height);
  const needsScaleConfirmation = exact
    ? ![root.width, root.height].some(value => /(?:mm|cm|in|pt|pc|q)\s*$/i.test(value ?? ''))
    : w === null && h === null;
  if (!box) return { scale: CSS_MM, needsScaleConfirmation };
  if (box.width <= 0 || box.height <= 0) throw new Error('Invalid SVG viewBox.');
  const sx = w === null ? null : w / box.width;
  const sy = h === null ? null : h / box.height;
  // Ambiguous legacy templates use mm per viewBox unit until confirmed.
  if (sx === null || sy === null) return { scale: sx ?? sy ?? 1, needsScaleConfirmation };
  const mode = root.preserveaspectratio ?? '';
  if (/\bnone\b/i.test(mode) && Math.abs(sx - sy) > Math.max(sx, sy) * 1e-8) {
    throw new Error('Non-uniform page scaling would distort the holes.');
  }
  return { scale: /\bslice\b/i.test(mode) ? Math.max(sx, sy) : Math.min(sx, sy), needsScaleConfirmation };
}

function localLength(value: string) {
  // A coordinate is expressed in the current user space. Physical units here
  // become CSS units first, before the enclosing transforms are applied.
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim())) return Number(value);
  return (lengthMm(value) ?? 0) / CSS_MM;
}

// ─── Circle Detection ─────────────────────────────────────────────────────────

function isCircularEllipse(rx: number, ry: number): boolean {
  if (rx <= 0 || ry <= 0) return false;
  const aspectRatio = Math.max(rx, ry) / Math.min(rx, ry);
  return aspectRatio <= 1 + ELLIPSE_CIRCULARITY_TOLERANCE;
}

// Singular values of the transformed radius vectors. A non-uniform transform
// can turn an ellipse into a circle, or a circle into an oval.
function diskDiameter(rx: number, ry: number, t: SvgTransform, exact = false): number | null {
  if (!(rx > 0 && ry > 0)) return null;
  const u = Math.hypot(t.a * rx + t.d * ry, t.b * rx - t.c * ry);
  const v = Math.hypot(t.a * rx - t.d * ry, t.b * rx + t.c * ry);
  if (exact && Math.min(u, v) > Math.max(u, v) * 1e-8) return null;
  return isCircularEllipse((u + v) / 2, Math.abs(u - v) / 2) ? Math.max(u, v) : null;
}

// The bounding box alone also accepts squares. Check radius, area and every edge
// after transforming the contour, including the closing edge.
function roundContour(points: Point[], transform: SvgTransform): { center: Point; diameterMm: number } | null {
  if (points.length < 10 || points.length > 4096) return null;
  const pts = points.map(p => applySvgTransform(p, transform));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rx = Math.max(...xs) - x, ry = Math.max(...ys) - y;
  const r = (rx + ry) / 2;
  if (!isCircularEllipse(rx, ry) || !Number.isFinite(r)) return null;
  let area = 0;
  for (const [i, p] of pts.entries()) {
    const q = pts[(i + 1) % pts.length]!;
    if (Math.abs(Math.hypot(p.x - x, p.y - y) / r - 1) > PATH_CIRCULARITY_TOLERANCE ||
      Math.hypot(q.x - p.x, q.y - p.y) > 0.72 * r) return null;
    area += (p.x - x) * (q.y - y) - (q.x - x) * (p.y - y);
  }
  if (Math.abs(Math.abs(area) / (2 * Math.PI * r * r) - 1) > 0.12) return null;
  return { center: { x, y }, diameterMm: 2 * r };
}

// ─── Main Import Function ─────────────────────────────────────────────────────

const IDENTITY_TRANSFORM: SvgTransform = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

function combineTransforms(parent: SvgTransform, local: SvgTransform): SvgTransform {
  return {
    a: parent.a * local.a + parent.c * local.b,
    b: parent.b * local.a + parent.d * local.b,
    c: parent.a * local.c + parent.c * local.d,
    d: parent.b * local.c + parent.d * local.d,
    e: parent.a * local.e + parent.c * local.f + parent.e,
    f: parent.b * local.e + parent.d * local.f + parent.f,
  };
}

export function importRhinestoneTemplate(options: TemplateImportOptions): TemplateImportResult {
  const { svgText, deduplicateTolerance = DEFAULT_DEDUPLICATE_TOLERANCE, applyPageScale = false } = options;
  if (svgText.length > 12_000_000) throw new Error('SVG too large');
  const unsafe = findUnsafeSvgContent(svgText);
  if (unsafe.length) throw new Error('Unsafe SVG: ' + unsafe.join(', '));
  const sanitizedSvgText = stripSvgStyleElements(svgText).replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<defs\b[^>]*>[\s\S]*?<\/defs>/gi, '');
  if (!/<svg\b/i.test(sanitizedSvgText) || !/<\/svg\s*>|<svg\b[^>]*\/>/i.test(sanitizedSvgText)) throw new Error('Invalid SVG document');

  const safety = validateSafeSvgInput(sanitizedSvgText);
  if (!safety.safe) {
    throw new Error(`Unsafe SVG: ${safety.issues.join(', ')}`);
  }

  const warnings: string[] = [];
  const paintWarnings = new Set<string>();
  const resolvePaint = templatePaint(svgText, paintWarnings);
  const stones: ImportedStone[] = [];
  let ignoredElements = 0;

  const root = parseSvgAttributes(sanitizedSvgText.match(/<\s*svg\b[^>]*>/i)?.[0] ?? '');
  const viewBox = parseViewBox(root.viewbox);
  if (applyPageScale && root.viewbox && !viewBox) throw new Error('Invalid SVG viewBox.');
  const { scale: rootScale, needsScaleConfirmation } = applyPageScale
    ? pageScale(root, viewBox, options.exactCirclesOnly)
    : { scale: viewBox ? 1 : CSS_MM, needsScaleConfirmation: false };
  if (needsScaleConfirmation) warnings.push('Confirm the physical size. This SVG has no explicit page scale.');

  let elementIndex = 0;
  const transformStack: SvgTransform[] = [rootScale === 1 ? IDENTITY_TRANSFORM : { a: rootScale, b: 0, c: 0, d: rootScale, e: 0, f: 0 }];
  const paints = [resolvePaint('svg', root, {})];
  const groupStack: string[] = [];
  const tagPattern = /<\s*(\/?)\s*(g|circle|ellipse|path|polygon)\b[^>]*>/gi;
  const transformOf = (raw: string | undefined) => !raw ? IDENTITY_TRANSFORM
    : parseSvgTransform(options.exactCirclesOnly ? raw.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')') : raw);

  for (const match of sanitizedSvgText.matchAll(tagPattern)) {
    const rawTag = match[0]!;
    const closing = match[1] === '/';
    const tag = match[2]!.toLowerCase();

    if (tag === 'g') {
      if (closing) {
        if (transformStack.length > 1) {
          transformStack.pop();
          groupStack.pop();
          paints.pop();
        }
        continue;
      }

      if (/\/\s*>$/.test(rawTag)) {
        continue;
      }

      const attrs = parseSvgAttributes(rawTag);
      if (groupStack.length >= 128) throw new Error('Too many nested groups');
      paints.push(resolvePaint(tag, attrs, paints.at(-1)!));
      const groupTransform = transformOf(attrs.transform);
      const parentTransform = transformStack[transformStack.length - 1]!;
      transformStack.push(combineTransforms(parentTransform, groupTransform));
      groupStack.push(attrs.id || `group-${groupStack.length}`);
      continue;
    }

    const attrs = parseSvgAttributes(rawTag);
    if (closing) continue;
    if (++elementIndex > 200000) throw new Error('Too many elements');
    const paint = resolvePaint(tag, attrs, paints.at(-1)!);
    if (paint.hidden) { ignoredElements++; continue; }
    delete attrs.fill;
    delete attrs.stroke;
    Object.assign(attrs, paint);
    const elementTransform = transformOf(attrs.transform);
    const parentTransform = transformStack[transformStack.length - 1]!;
    const combinedTransform = combineTransforms(parentTransform, elementTransform);
    // Exact sheets flatten groups onto one layer. Avoid duplicating potentially
    // very long, user-supplied group paths for every circle on that sheet.
    const groupPath = !options.exactCirclesOnly && groupStack.length > 0 ? groupStack.join('/') : null;

    const start = stones.length;
    if (attrs.fill === 'none' && (!attrs.stroke || attrs.stroke === 'none')) {
      ignoredElements++;
      continue;
    }
    const explicit = attrs['data-stone-colour'] ?? attrs['data-stone-color'];
    const paintColour = options.usePaintAsColour ? parseColour((attrs.fill && attrs.fill !== 'none' ? attrs.fill : attrs.stroke) ?? '') : null;
    const stoneColour = explicit && /^#[a-f0-9]{6}$/i.test(explicit) ? explicit.toLowerCase() : paintColour;
    // A calibrated cut can be closer to a neighbouring stock size. Keep the
    // recorded label only when the physical circle matches its declared hole.
    const declared = attrs['data-stone-size'];
    const source = {
      ...(stoneColour && /^#[a-f0-9]{6}$/i.test(stoneColour) ? { stoneColour } : {}),
      originalIndex: elementIndex - 1, group: groupPath,
      fill: attrs.fill && attrs.fill !== 'none' ? attrs.fill : null,
      stroke: attrs.stroke && attrs.stroke !== 'none' ? attrs.stroke : null,
    };
    if (tag === 'circle' || tag === 'ellipse') {
      const length = (key: string) => localLength(attrs[key] ?? '0');
      const diameterMm = tag === 'circle' ? diskDiameter(length('r'), length('r'), combinedTransform, options.exactCirclesOnly)
        : diskDiameter(length('rx'), length('ry'), combinedTransform, options.exactCirclesOnly);
      const center = applySvgTransform({ x: length('cx'), y: length('cy') }, combinedTransform);
      if (diameterMm && [center.x, center.y, diameterMm].every(Number.isFinite)) {
        const label = STONE_SIZE_TARGETS.find(t => t.id === declared);
        const sourceDiameter = Number(attrs['data-hole-diameter-mm']);
        const exact = Math.abs(sourceDiameter - diameterMm) < 1e-6;
        stones.push({ ...source, center, diameterMm,
          ...(label && exact ? {declaredSize:label.id} : {}),
          ...(options.exactCirclesOnly && label && Number.isFinite(sourceDiameter) && sourceDiameter > 0
            ? { sourceLabel: { ss: label.id, diameterMm: sourceDiameter } }
            : {}),
          ...(attrs['data-stone-unidentified'] === 'true' ? {unidentifiedDiameter:true} : {}) });
      } else if (options.exactCirclesOnly) throw new Error('Invalid or non-circular hole.');
    } else if (!options.exactCirclesOnly) {
      const path = attrs.d ?? '';
      if (path.length > 2_000_000 || (path.match(/[a-z]/gi)?.length ?? 0) > 100_000) throw new Error('Path too complex');
      const contours = tag === 'polygon' ? [{ points: pointsAttr(attrs.points), closed: true }] : parsePath(path, 6, 6);
      for (const contour of contours) {
        const first = contour.points[0]!, last = contour.points.at(-1)!;
        if (!contour.closed && Math.hypot(last.x - first.x, last.y - first.y) > 1e-6) continue;
        const disk = roundContour(contour.points, combinedTransform);
        if (disk) stones.push({ ...disk, ...source });
      }
    }
    if (stones.length === start) ignoredElements++;
    if (stones.length > MAX_STONES) throw new Error('Maximum stone count exceeded');
  }
  warnings.push(...paintWarnings);

  if (groupStack.length) throw new Error('Unclosed group');
  if (stones.length === 0) {
    warnings.push('No supported circular stone shapes were found in this SVG.');
  }

  // Compare only nearby centres. A colour or diameter conflict needs a decision.
  const duplicates: TemplateImportResult['duplicates'] = [];
  const uniqueStones: ImportedStone[] = [];
  const cells = new Map<string, ImportedStone[]>();
  // The reference library clusters centres within 10% of the typical diameter.
  // Flag those pairs for inspection but never delete at that broader tolerance.
  const typical = stones.map(s => s.diameterMm).sort((a, b) => a - b)[Math.floor(stones.length / 2)] ?? 0;
  const step = Math.max(1e-8, deduplicateTolerance, typical * 0.1);
  for (const stone of stones) {
    const x = Math.floor(stone.center.x / step), y = Math.floor(stone.center.y / step);
    let match: ImportedStone | undefined;
    let distanceMm = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      for (const other of cells.get([x + i, y + j].join()) ?? []) {
        const distance = Math.hypot(stone.center.x - other.center.x, stone.center.y - other.center.y);
        if (distance < step && distance < distanceMm) {
          match = other;
          distanceMm = distance;
        }
      }
    }
    if (match) {
      const conflict = match.stoneColour !== stone.stoneColour || (match.fill ?? match.stroke) !== (stone.fill ?? stone.stroke) ||
        Math.abs(match.diameterMm - stone.diameterMm) > 1e-6;
      // A pair at the boundary (75.49 - 75.48) is a real pair even when
      // subtraction rounds just below 0.01 mm. Bias towards preserving it.
      const review = distanceMm + 1e-10 >= deduplicateTolerance;
      duplicates.push({
        kind: conflict ? 'conflict' : review ? 'review' : distanceMm < 1e-8 ? 'exact' : 'near', distanceMm,
        sources: [match.originalIndex, stone.originalIndex], groups: [match.group, stone.group]
      });
      if (!conflict && !review) continue;
    }
    const key = [x, y].join();
    const bucket = cells.get(key) ?? [];
    if (bucket.length > 128) throw new Error('Too many coincident stones');
    bucket.push(stone);
    cells.set(key, bucket);
    uniqueStones.push(stone);
  }
  const review = duplicates.filter(d => d.kind === 'review').length;
  if (review) warnings.push(review + ' close pairs retained for review');
  for (const kind of ['exact', 'near', 'conflict'] as const) {
    const count = duplicates.filter(d => d.kind === kind).length;
    if (count) warnings.push(kind === 'conflict' ? count + ' conflicting stones retained for review' : 'Removed ' + count + ' ' + kind + ' duplicate stones');
  }

  // Calculate bounds
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  let minCenterX = Infinity, minCenterY = Infinity;

  for (const stone of uniqueStones) {
    const r = stone.diameterMm / 2;
    minX = Math.min(minX, stone.center.x - r);
    minY = Math.min(minY, stone.center.y - r);
    maxX = Math.max(maxX, stone.center.x + r);
    maxY = Math.max(maxY, stone.center.y + r);
    minCenterX = Math.min(minCenterX, stone.center.x);
    minCenterY = Math.min(minCenterY, stone.center.y);
  }

  const widthMm = uniqueStones.length > 0 ? maxX - minX : 0;
  const heightMm = uniqueStones.length > 0 ? maxY - minY : 0;

  // Normalize to origin (move leftmost stone center to x=0, topmost to y=0)
  for (const stone of uniqueStones) {
    stone.center.x -= minCenterX;
    stone.center.y -= minCenterY;
  }

  // Collect unique diameters and colors
  const diameterSet = new Set<number>();
  const colorSet = new Set<string>();
  for (const stone of uniqueStones) {
    diameterSet.add(Math.round(stone.diameterMm * 100) / 100);
    const color = stone.stoneColour || stone.fill || stone.stroke;
    if (color) colorSet.add(color);
  }

  return {
    ...(options.exactCirclesOnly && uniqueStones.length
      ? { sourceBounds: { minX, minY, maxX, maxY, scale: rootScale } }
      : {}),
    needsScaleConfirmation,
    stones: uniqueStones,
    duplicates,
    widthMm,
    heightMm,
    detectedDiameters: Array.from(diameterSet).sort((a, b) => a - b),
    detectedColors: Array.from(colorSet),
    ignoredElements,
    warnings,
  };
}
