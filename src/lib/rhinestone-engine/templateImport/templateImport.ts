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
import { findUnsafeSvgContent, parsePath, pointsAttr, templatePaint } from '../svg/svgImport';
import type { Point, StoneSizeId } from '../types/index';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ImportedStone {
  center: Point;
  diameterMm: number;
  fill: string | null;
  stroke: string | null;
  group: string | null;
  originalIndex: number;
}

export interface TemplateImportResult {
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
  /**
   * Scale the drawing to the page width the file states (`width="300mm"` with a viewBox in other units, as CorelDRAW writes
   * it). Off by default: the alphabet readers are built on viewBox units being taken as mm. On for templates a user imports.
   */
  applyPageScale?: boolean;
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
  const parts = viewBoxAttr.trim().split(/\s+/);
  if (parts.length !== 4) return null;
  const [minX, minY, width, height] = parts.map(Number);
  if (parts.some((p) => !isFinite(Number(p)))) return null;
  return { minX: minX!, minY: minY!, width: width!, height: height! };
}

function svgLengthToMm(value: string, viewBoxDimension: number | null): number {
  const match = value.trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(px|pt|pc|mm|cm|in)?$/);
  if (!match) return 0;

  const num = parseFloat(match[1]!);
  const unit = match[2] || 'px';

  switch (unit) {
    case 'mm':
      return num;
    case 'cm':
      return num * 10;
    case 'in':
      return num * 25.4;
    case 'pt':
      return num * 0.352778;
    case 'pc':
      return num * 4.23333;
    case 'px':
    default:
      // Assume 96 DPI if no viewBox
      if (viewBoxDimension !== null) {
        return num;
      }
      return num * 0.264583; // 96 DPI to mm
  }
}

// ─── Circle Detection ─────────────────────────────────────────────────────────

function isCircularEllipse(rx: number, ry: number): boolean {
  if (rx <= 0 || ry <= 0) return false;
  const aspectRatio = Math.max(rx, ry) / Math.min(rx, ry);
  return aspectRatio <= 1 + ELLIPSE_CIRCULARITY_TOLERANCE;
}

// Singular values of the transformed radius vectors. A non-uniform transform
// can turn an ellipse into a circle, or a circle into an oval.
function diskDiameter(rx: number, ry: number, t: SvgTransform): number | null {
  if (!(rx > 0 && ry > 0)) return null;
  const u = Math.hypot(t.a * rx + t.d * ry, t.b * rx - t.c * ry);
  const v = Math.hypot(t.a * rx - t.d * ry, t.b * rx + t.c * ry);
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

  // Parse viewBox
  const viewBoxMatch = sanitizedSvgText.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  const viewBox = viewBoxMatch ? parseViewBox(viewBoxMatch[1]) : null;
  const viewBoxWidth = viewBox?.width ?? null;

  // A file that says how big the page is (width="300mm") and draws in other units (viewBox 0 0 30000 29700, as CorelDRAW
  // exports it) is scaled so one unit is what the page says it is. Without a real-world width the units are taken as mm.
  const rootTag = sanitizedSvgText.match(/<\s*svg\b[^>]*>/i)?.[0] ?? '';
  const rootWidth = rootTag.match(/\swidth\s*=\s*["']\s*([\d.]+)\s*(mm|cm|in)\s*["']/i);
  let rootScale = 1;
  if (applyPageScale && rootWidth && viewBox && viewBox.width > 0) {
    const widthMm = parseFloat(rootWidth[1]!) * (rootWidth[2]!.toLowerCase() === 'cm' ? 10 : rootWidth[2]!.toLowerCase() === 'in' ? 25.4 : 1);
    if (Number.isFinite(widthMm) && widthMm > 0) rootScale = widthMm / viewBox.width;
  }

  let elementIndex = 0;
  const transformStack: SvgTransform[] = [rootScale === 1 ? IDENTITY_TRANSFORM : { a: rootScale, b: 0, c: 0, d: rootScale, e: 0, f: 0 }];
  const paints = [resolvePaint('svg', parseSvgAttributes(rootTag), {})];
  const groupStack: string[] = [];
  const tagPattern = /<\s*(\/?)\s*(g|circle|ellipse|path|polygon)\b[^>]*>/gi;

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
      const groupTransform = attrs.transform ? parseSvgTransform(attrs.transform) : IDENTITY_TRANSFORM;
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
    const elementTransform = attrs.transform ? parseSvgTransform(attrs.transform) : IDENTITY_TRANSFORM;
    const parentTransform = transformStack[transformStack.length - 1]!;
    const combinedTransform = combineTransforms(parentTransform, elementTransform);
    const groupPath = groupStack.length > 0 ? groupStack.join('/') : null;

    const start = stones.length;
    if (attrs.fill === 'none' && (!attrs.stroke || attrs.stroke === 'none')) {
      ignoredElements++;
      continue;
    }
    const source = {
      originalIndex: elementIndex - 1, group: groupPath,
      fill: attrs.fill && attrs.fill !== 'none' ? attrs.fill : null,
      stroke: attrs.stroke && attrs.stroke !== 'none' ? attrs.stroke : null,
    };
    if (tag === 'circle' || tag === 'ellipse') {
      const length = (key: string) => svgLengthToMm(attrs[key] ?? '0', viewBoxWidth);
      const diameterMm = tag === 'circle' ? diskDiameter(length('r'), length('r'), combinedTransform)
        : diskDiameter(length('rx'), length('ry'), combinedTransform);
      const center = applySvgTransform({ x: length('cx'), y: length('cy') }, combinedTransform);
      if (diameterMm && [center.x, center.y, diameterMm].every(Number.isFinite)) stones.push({ ...source, center, diameterMm });
    } else {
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
      const conflict = (match.fill ?? match.stroke) !== (stone.fill ?? stone.stroke) ||
        Math.abs(match.diameterMm - stone.diameterMm) > 1e-6;
      const review = distanceMm >= deduplicateTolerance;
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
    const color = stone.fill || stone.stroke;
    if (color) colorSet.add(color);
  }

  return {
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
