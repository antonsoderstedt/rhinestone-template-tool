// Shared by the browser and the private Node launcher. Rebuild every nested
// object so no model options, project data or editor commands cross the bridge.
export const kinds = [
  'path',
  'loop',
  'flow',
  'scatter',
  'spiral',
  'radial',
  'field',
  'flower',
  'leaf',
  'star',
  'cross',
  'diamond',
  'heart',
  'butterfly',
  'circle',
  'moon',
  'polygon',
  'void',
];
export const fills = ['outline', 'solid', 'double'];
export const maxParts = 10;
export const maxPoints = 12;
const record = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const between = (v, lo, hi) => Number.isFinite(v) && lo <= v && v <= hi;
const whole = (v, lo, hi) => Number.isInteger(v) && between(v, lo, hi);
const coordinate = (v) => between(v, 0, 100);
const colors = (v) =>
  Array.isArray(v) &&
  v.length <= 5 &&
  Array.from(v).every((x) => typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x));
const words = (v, max) =>
  typeof v === 'string' && v.length <= max
    ? v
        .normalize('NFC')
        .replace(/[\p{Cc}\p{Cf}\p{Cs}<>]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim()
    : undefined;

function partData(value) {
  if (!record(value)) return;
  const { kind, x, y, w, h, tilt, count, turns, ink, fill, points } = value;
  if (
    !kinds.includes(kind) ||
    !coordinate(x) ||
    !coordinate(y) ||
    !between(w, 1, 100) ||
    !between(h, 1, 100) ||
    !between(tilt, -180, 180) ||
    !whole(count, 1, 12) ||
    !whole(turns, 1, 12) ||
    !whole(ink, 0, 4) ||
    !fills.includes(fill)
  )
    return;
  const part = { kind, x, y, w, h, tilt, count, turns, ink, fill };
  if (kind !== 'path' && kind !== 'loop') return points === undefined ? part : undefined;
  const min = kind === 'path' ? 2 : 3;
  if (!Array.isArray(points) || points.length < min || points.length > maxPoints) return;
  const controls = [];
  for (const point of points) {
    if (!Array.isArray(point) || point.length !== 2 || !coordinate(point[0]) || !coordinate(point[1])) return;
    controls.push([point[0], point[1]]);
  }
  if (new Set(controls.map((p) => p.join(','))).size < min) return;
  return { ...part, points: controls };
}

export function drawingData(value) {
  if (!record(value)) return;
  const title = words(value.title, 64);
  if (!title || /:\/\//.test(title) || !colors(value.palette) || !value.palette.length) return;
  if (!Array.isArray(value.parts) || !value.parts.length || value.parts.length > maxParts) return;
  const parts = [];
  for (const raw of value.parts) {
    const part = partData(raw);
    if (!part) return;
    parts.push(part);
  }
  if (parts.every((part) => part.kind === 'void')) return;
  return { title, palette: [...value.palette], parts };
}

export function composeInput(input) {
  if (!record(input)) return;
  const { seed, option, palette = [] } = input;
  const prompt = words(input.prompt, 600);
  const context = words(input.context === undefined ? '' : input.context, 1500);
  const style = words(input.style === undefined ? '' : input.style, 300);
  const previous = drawingData(input.previous);
  if (
    !prompt ||
    context === undefined ||
    style === undefined ||
    !colors(palette) ||
    (input.freehand !== undefined && typeof input.freehand !== 'boolean') ||
    !whole(seed, 0, 0xffffffff) ||
    !whole(option, 1, 5) ||
    (input.previous !== undefined && !previous)
  )
    return;
  return {
    prompt,
    context,
    style,
    palette: [...palette],
    ...(previous && { previous }),
    ...(input.freehand && { freehand: true }),
    seed,
    option,
  };
}
