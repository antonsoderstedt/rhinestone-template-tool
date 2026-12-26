import { findUnsafeSvgContent, lengthMm, parseColour } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { validateSafeSvgInput } from '@/src/lib/rhinestone-engine/svg/svgParser';
import { importRhinestoneTemplate } from '@/src/lib/rhinestone-engine/templateImport/templateImport';
import { getStoneSizeProfile } from '@/src/lib/rhinestone-engine/profiles/stoneSizes';
import { collisions } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { placementStats } from '@/src/lib/rhinestone-engine/studio3/quality';
import { crystal, gap, holes, profile, type Stone } from '../project';
import type { IdeaItem } from './ideas';

export const svgLimit = 12_000_000;
const malformed = 'SVG-filen är skadad. Exportera en ny SVG med runda hål.';
const unsupported = 'Välj en SVG med cirklar för stenhålen. Förenkla effekter, text och banor först.';
const invalidPage = 'Kontrollera sidmåtten och viewBox i SVG-filen.';
const numeric = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const lengths = new Set(['r', 'cx', 'cy', 'rx', 'ry']);
const extraTags = new Set(['rect', 'line', 'text']);
const transformations: Record<string, number[]> = {
  translate: [1, 2],
  scale: [1, 2],
  matrix: [6],
  rotate: [1, 3],
};

// The general artwork reader tolerates malformed transforms. A cut template
// cannot safely fall back to the identity matrix or interpret empty tokens as 0.
function checkTransform(raw: string) {
  const invalid = 'Förenkla rotation och skalning i SVG-filen. Hålen måste vara runda.';
  const rest = raw.replace(
    /(translate|scale|matrix|rotate)\s*\(([^()]*)\)/g,
    (_, type: string, values: string) => {
      const parts = values.trim().split(/[\s,]+/);
      if (
        /,\s*,/.test(values) ||
        !transformations[type].includes(parts.length) ||
        parts.some((v) => !numeric.test(v) || !Number.isFinite(+v) || (type === 'scale' && +v === 0))
      )
        throw Error(invalid);
      return '';
    }
  );
  if (rest.replace(/[\s,]+/g, '') || !raw.includes('(') || /^\s*,|,\s*$|,\s*,/.test(raw))
    throw Error(invalid);
}

function checkPaint(key: string, raw: string) {
  const value = raw.trim();
  if (key === 'fill' || key === 'stroke') {
    if (value === 'none' || value === 'inherit') return;
    if (/^rgb/i.test(value)) {
      const channels = /^rgb\(([^()]*)\)$/i
        .exec(value)?.[1]
        .trim()
        .split(/[\s,]+/);
      if (
        channels?.length !== 3 ||
        /,\s*,/.test(value) ||
        channels.some((c) => !numeric.test(c.replace(/%$/, '')))
      )
        throw Error(unsupported);
    }
    const colour = parseColour(value);
    if (
      typeof colour !== 'string' ||
      !/^#[\da-f]{6}$/.test(colour) ||
      /^(?:rgba|currentcolor|#[\da-f]{8})/i.test(value) ||
      value.includes('/')
    )
      throw Error(unsupported);
  } else if (key === 'stroke-width') {
    if (!((lengthMm(value) ?? 0) > 0)) throw Error(unsupported);
  } else if (key === 'opacity' || key === 'fill-opacity' || key === 'stroke-opacity') {
    if (Number(value) !== 1 && value !== '100%') throw Error(unsupported);
  } else if (key === 'visibility' && value !== 'visible') throw Error(unsupported);
  else if (key === 'display' && value !== 'inline' && value !== 'block') throw Error(unsupported);
}

function stripComments(text: string) {
  const parts: string[] = [];
  let start = 0;
  for (let i = text.indexOf('<!--'); i >= 0; i = text.indexOf('<!--', start)) {
    const end = text.indexOf('--', i + 4);
    if (end < 0 || text[end + 2] !== '>') throw Error(malformed);
    parts.push(text.slice(start, i));
    start = end + 3;
  }
  return parts.length ? [...parts, text.slice(start)].join(' ').trim() : text;
}

const styleKeys = new Set([
  'stroke',
  'fill',
  'stroke-width',
  'fill-rule',
  'stroke-linecap',
  'stroke-linejoin',
  'opacity',
  'fill-opacity',
  'stroke-opacity',
  'visibility',
  'display',
]);

function readAttributes(raw: string, name: string) {
  const attrs: Record<string, string> = Object.create(null);
  const attribute = /\s+([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  let pos = name.length;
  while (pos < raw.length) {
    attribute.lastIndex = pos;
    const pair = attribute.exec(raw);
    if (!pair) break;
    pos = attribute.lastIndex;
    const key = pair[1],
      value = pair[2] ?? pair[3];
    if (key === 'viewbox' || key === 'preserveaspectratio') throw Error(invalidPage);
    // The shared reader lowercases names. Reject ambiguous aliases before it
    // reads them, particularly viewBox, transform and circle coordinates.
    if (
      Object.hasOwn(attrs, key) ||
      (value.includes('&') && !key.startsWith('data-')) ||
      (/[A-Z]/.test(key) && key !== 'viewBox' && key !== 'preserveAspectRatio')
    )
      throw Error(malformed);
    attrs[key] = value;
    if (lengths.has(key) && !Number.isFinite(lengthMm(value)))
      throw Error('Ange hålens lägen och radier med tal.');
    if (key === 'transform') {
      if (name === 'svg') throw Error(unsupported);
      checkTransform(value);
    }
    if (
      /^(clip|mask|filter|marker|on|href|xlink:href|transform-|required|systemlanguage|stroke-dash)/.test(key)
    )
      throw Error(unsupported);
    if (key === 'style') {
      for (const decl of value.split(';').filter((v) => v.trim())) {
        const match = decl.trim().match(/^([a-z-]+)\s*:(.+)$/);
        if (!match || !styleKeys.has(match[1])) throw Error(unsupported);
        checkPaint(match[1], match[2]);
      }
    } else checkPaint(key, value);
  }
  if (raw.slice(pos).trim() !== (raw.endsWith('/') ? '/' : '')) throw Error(malformed);
  return attrs;
}

// Only a small, well-formed subset passes through to the common hole reader.
// Never insert the input into the DOM, create an image, or resolve external URLs.
function checkDocument(text: string) {
  if (text.length > svgLimit) throw Error('Välj en SVG på högst 12 MB.');
  const svg = stripComments(
    text
      .trim()
      .replace(/^<\?xml\s[^<>]*\?>/i, '')
      .trim()
  );
  if (/<!|<\?|\burl\s*\(/i.test(svg) || !validateSafeSvgInput(svg).safe || findUnsafeSvgContent(svg).length)
    throw Error(
      'SVG-filen har länkar, formatmallar eller aktivt innehåll. Exportera en enkel hålmall utan dem.'
    );
  let root: Record<string, string> | undefined;
  let end = 0,
    count = 0,
    extra = 0;
  const stack: string[] = [];
  for (const tag of svg.matchAll(/<([^<>]*)>/g)) {
    const parent = stack.at(-1);
    if (
      tag.index !== end &&
      svg.slice(end, tag.index).trim() &&
      !['title', 'desc', 'text'].includes(parent ?? '')
    )
      throw Error(malformed);
    end = tag.index! + tag[0].length;
    const raw = tag[1];
    if (raw.startsWith('/')) {
      if (!parent || stack.pop() !== raw.slice(1).trim()) throw Error(malformed);
      continue;
    }
    const name = raw.match(/^[a-z]+(?=\s|\/|$)/)?.[0];
    if (!name || (!parent && (root || name !== 'svg')) || (parent && !['svg', 'g'].includes(parent)))
      throw Error(malformed);
    if (extraTags.has(name)) extra++;
    else if (name === 'circle' || name === 'ellipse') {
      if (++count > 40000) throw Error('Högst 40 000 hål per lager. Dela upp SVG-filen.');
    } else if (parent && !['g', 'title', 'desc'].includes(name)) throw Error(unsupported);
    if (!raw.endsWith('/')) stack.push(name);
    if (stack.length > 128 || raw.length > 16384) throw Error(malformed);
    const attrs = readAttributes(raw, name);
    if (!parent) root = attrs;
  }
  if (stack.length || !root || end !== svg.length) throw Error(malformed);
  if (!count) throw Error(unsupported);
  return { svg, root, count, extra };
}

function pageFrame(
  root: Record<string, string>,
  bounds: NonNullable<ReturnType<typeof importRhinestoneTemplate>['sourceBounds']>
) {
  const units = root.viewBox?.trim().split(/[\s,]+/);
  if (units && (units.length !== 4 || units.some((v) => !numeric.test(v)) || /,\s*,/.test(root.viewBox)))
    throw Error(invalidPage);
  const box = units?.map(Number);
  const [x, y, w, h] = box ?? [0, 0, 0, 0];
  const s = bounds.scale;
  const mode = root.preserveAspectRatio?.trim() ?? 'xMidYMid meet';
  if (!/^(?:none|x(Min|Mid|Max)Y(Min|Mid|Max)(?:\s+(?:meet|slice))?)$/.test(mode)) throw Error(invalidPage);
  function dimension(raw: string | undefined, size: number) {
    if (raw === undefined || raw.trim() === '100%') return size * s;
    const result = lengthMm(raw);
    if (!result || !Number.isFinite(result) || result < 0) throw Error(invalidPage);
    return result;
  }
  const width = dimension(root.width, w),
    height = dimension(root.height, h);
  const offset = (axis: string) => (mode.includes(axis + 'Max') ? 1 : mode.includes(axis + 'Mid') ? 0.5 : 0);
  const left = x * s - (box ? (width - w * s) * offset('x') : 0);
  const top = y * s - (box ? (height - h * s) * offset('Y') : 0);
  if (![width, height, left, top].every(Number.isFinite)) throw Error(invalidPage);
  const epsilon = 0.00001;
  if (
    (width && (bounds.minX < left - epsilon || bounds.maxX > left + width + epsilon)) ||
    (height && (bounds.minY < top - epsilon || bounds.maxY > top + height + epsilon))
  )
    throw Error('Hål når utanför SVG-sidan. Anpassa sidan till alla hål före import.');
  return { width, height };
}

export function readSvgHoles(text: string) {
  const { svg, root, count, extra } = checkDocument(text);
  let raw;
  try {
    raw = importRhinestoneTemplate({
      svgText: svg,
      applyPageScale: true,
      deduplicateTolerance: 0,
      exactCirclesOnly: true,
    });
  } catch (error) {
    if (error instanceof Error && /page|viewBox/.test(error.message)) throw Error(invalidPage);
    throw Error('Kontrollera att alla hål är runda och att SVG-filen har en giltig skala.');
  }
  if (raw.duplicates.length)
    throw Error('Hål sammanfaller eller ligger för nära. Kontrollera dubbletter i originalet.');
  if (!raw.sourceBounds || count !== raw.stones.length || raw.ignoredElements)
    throw Error('Dolda eller oläsbara hål i SVG-filen. Exportera bara synliga cirklar.');
  const page = pageFrame(root, raw.sourceBounds);
  return { raw, page, needsWidth: raw.needsScaleConfirmation, extra };
}

export type HoleSource = ReturnType<typeof readSvgHoles>;
export type Measurement = { kind: 'page' | 'field'; width: number };
type Row = {
  key: string;
  diameter: number;
  count: number;
  ss: string;
  known: boolean;
  trial: boolean;
  allowed: string[];
};

// Match actual cut diameters. The general artwork importer's closest stone size
// can confuse the stone itself (e.g. 2.4) with a different SS's trial hole (2.44).
const presets = (profile.holePresets ?? []).map((p) => ({
  ss: p.stoneSize,
  stone: getStoneSizeProfile(p.stoneSize).stoneDiameterMm,
  holes: [p.holeDiameterMm, ...p.calibrationValuesMm],
}));

function findTrial(d: number) {
  const matches = presets.filter((p) => p.holes.some((h) => Math.abs(h - d) < 1e-6));
  return matches.length === 1 ? matches[0].ss : '';
}

// Same limits as studio2/planner.prepare for exact cuts.
const compatible = (d: number) => presets.filter((p) => d > p.stone && d <= p.stone + 2).map((p) => p.ss);

export function planSvgHoles(
  source: HoleSource,
  name: string,
  measurement?: Measurement,
  labels: Record<string, string> = {},
  usePaint = true
) {
  if (!measurement && source.needsWidth) throw Error('Ange ett känt breddmått i mm först.');
  const { raw, page } = source;
  const scale = measurement
    ? measurement.width / (measurement.kind === 'page' ? page.width : raw.widthMm)
    : 1;
  if (!(scale > 0 && Number.isFinite(scale))) throw Error('Ange ett giltigt breddmått i mm.');
  const width = raw.widthMm * scale,
    height = raw.heightMm * scale;
  if (
    !Number.isFinite(page.width * scale) ||
    !Number.isFinite(page.height * scale) ||
    !(width > 0 && height > 0)
  )
    throw Error(invalidPage);
  if (Math.max(width, height) > 1200 + 1e-8)
    throw Error('Hålfältet får vara högst 1 200 mm i varje riktning.');
  const groups = new Map<string, Row>();
  let minX = Infinity,
    minY = Infinity;
  const dots: Stone[] = raw.stones.map((p) => {
    const d = p.diameterMm * scale;
    if (!Number.isFinite(d) || d < 0.5 || d > 12)
      throw Error('Kontrollera skalan. Håldiametern ligger utanför området för studions stenstorlekar.');
    const declared =
      !p.unidentifiedDiameter && p.sourceLabel && Math.abs(d - p.sourceLabel.diameterMm) < 1e-6
        ? p.sourceLabel.ss
        : undefined;
    const key = d.toFixed(6) + '/' + (p.unidentifiedDiameter ? '?' : (declared ?? ''));
    let row = groups.get(key);
    if (!row) {
      const suggested = p.unidentifiedDiameter ? '' : findTrial(d);
      const ss = labels[key] ?? declared ?? suggested;
      if (ss && !Object.hasOwn(holes, ss)) throw Error('Välj en stenstorlek i listan.');
      row = {
        key,
        diameter: d,
        count: 0,
        ss,
        known: ss === declared,
        trial: !!ss && ss === suggested,
        allowed: compatible(d),
      };
      groups.set(key, row);
    } else if (row.diameter !== d) {
      // Near-identical radii may differ on either side of a strict size boundary.
      const sizes: string[] = compatible(d);
      row.allowed = row.allowed.filter((ss) => sizes.includes(ss));
    }
    row.count++;
    const x = p.center.x * scale,
      y = p.center.y * scale;
    minX = Math.min(minX, x - d / 2);
    minY = Math.min(minY, y - d / 2);
    const color = p.stoneColour || (usePaint && parseColour(p.fill || p.stroke || '')) || crystal;
    return { x, y, d, ss: row.ss, color };
  });
  // The outermost hole edge can belong to a different stone than the first centre.
  for (const dot of dots) {
    dot.x -= minX;
    dot.y -= minY;
  }
  const conflicts = collisions(dots, gap);
  const minimumGap = conflicts.length ? null : placementStats(dots).minimumGap;
  const rows = [...groups.values()];
  const item: IdeaItem = {
    name:
      name
        .replace(/\.svg$/i, '')
        .trim()
        .slice(0, 240) || 'SVG-mall',
    width,
    height,
    dots,
    showColors: true,
    displayHoles: true,
  };
  return {
    page: { width: page.width * scale, height: page.height * scale },
    item,
    rows,
    minimumGap,
    conflicts: conflicts.length,
    ready: !conflicts.length && rows.every((row) => row.allowed.includes(row.ss)),
    hasPaint: raw.stones.some((p) => !p.stoneColour && (p.fill || p.stroke)),
  };
}
