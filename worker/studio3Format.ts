// Shared by the browser, the private Worker and the nightly backup. Keep the
// first line small so the list can read names without retrieving project data.
export type Studio3Copy = { id: string; updatedAt: string; name: string; sha256: string };
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
// Local project files are deliberately extensible. A file import therefore
// cannot be treated as permission to upload unknown fields. Only these data
// shapes may leave the device, including fields nested in individual points.
// A new optional field is file-only until it is explicitly reviewed here.
type Field = 'string' | 'number' | 'boolean' | [Field] | { [key: string]: Field };
const s = 'string', n = 'number', b = 'boolean';
const point = { x: n, y: n } as const;
const stone = { ...point, d: n, ss: s, color: s } as const;
const mark = { ...point, side: s, label: s } as const;
const part: Field = {
  ...point, kind: s, w: n, h: n, tilt: n, count: n, turns: n, ink: n, fill: s, points: [[n]],
};
const layerFields: Field = {
  ...point, id: s, name: s, kind: s, side: s, material: s, width: n, rotation: n, pair: b,
  group: s, flip: b, locked: b, hidden: b, color: s, accent: s, ss: s, extra: n, style: s,
  limit: n, seed: n, text: s, textPath: [point], neckLabel: b, sleeveArc: b, font: s, curve: n,
  exclusions: [point], dots: [stone], rings: [[point]],
  recipe: {
    kind: s, style: s, sign: s, wing: s, decoration: s, fill: s, hue: s, ss: s, detail: n,
    repeat: n, width: n, budget: n, seed: n, pair: b,
  },
  pattern: {
    part, frame: { ...point, w: n, h: n, guide: [point] }, sizes: [s], seed: n, extra: n,
    fade: s, budget: n, mirror: b, mask: [part], boundary: [point],
    layout: { ringStep: n, centreStone: b, rows: n, rowStep: n, wave: n },
  },
  protection: { seams: b, pockets: b, mm: n },
  punch: { ...point, reach: n, rings: [[point]], disks: [{ ...point, d: n }] },
  repeat: {
    mode: s, route: s, layout: s, master: [stone], guide: [point], detached: [n],
    width: n, height: n, count: n, rows: n, phase: n, stagger: n, mirror: b, reverse: b,
    tangent: b, begin: n, end: n, spin: n, startSpread: n, endSpread: n, crossing: b,
    sizes: [{ at: n, ss: s }], colors: [{ at: n, color: s }], spaces: [{ at: n, gap: n }],
    cells: [{ ss: s, color: s, index: n }], mix: [{ ss: s, color: s, weight: n }], seed: n, extra: n,
  },
  letterDesign: {
    mode: s, word: s, second: s, paired: b, width: n, height: n, upper: n, lower: n, opening: n,
    face: s, variant: s, ss: s, color: s, source: s, layout: s, lineSpacing: n, factor: n,
    extraHeight: n, radius: n, minWidth: n, cardGap: n, pad: n, tracking: n, pairs: [n], bend: n,
    budget: n, widthOverride: n, glyphs: [{ character: s, points: [point] }],
    seam: { guide: [point], offset: n, start: n, reverse: b, tilt: n, anchor: s },
  },
  outlineLink: { source: s, geometry: s, gap: n },
  drawing: {
    tool: s, points: [point], original: [point], guards: [{ ...point, r: n }], smoothing: n,
    bend: n, rows: n, flank: n, edge: n, radius: n, heart: b, axis: n,
  },
};
const projectFields: Field = {
  format: s, name: s, layers: [layerFields],
  garment: {
    model: s, size: s, side: s, tone: s, label: { brand: s, name: s, size: s },
    measurement: { w: n, h: n }, photos: {},
  },
  panels: {
    stamp: s, legs: b, split: b, marks: [mark], keep: [{ ...mark, w: n, h: n, round: b }],
  },
  registration: { gap: n, sources: [{ designId: s, updatedAt: s, fingerprint: s, zone: s, side: s, ids: [s] }] },
  curved: {
    mode: s, top: n, bottom: n, height: n, opening: n, rim: n, depth: n, overlap: n, parts: n,
    ss: s, margin: n, grid: s, colors: [s], pitch: n,
  },
};

function knownFields(value: unknown, field: Field): boolean {
  if (typeof field === 'string') return typeof value === field;
  if (Array.isArray(field)) return Array.isArray(value) && value.every(item => knownFields(item, field[0]));
  if (!record(value)) return false;
  return Object.keys(value).every(k => Object.hasOwn(field, k) && knownFields(value[k], field[k]));
}

export function isStudio3Copy(v: unknown): v is Studio3Copy {
  return record(v) && Object.keys(v).length === 4 && typeof v.id === 'string' && uuid.test(v.id) &&
    typeof v.name === 'string' && v.name.length <= 72 && typeof v.sha256 === 'string' && /^[a-f0-9]{64}$/.test(v.sha256) &&
    typeof v.updatedAt === 'string' && Number.isFinite(Date.parse(v.updatedAt)) && new Date(v.updatedAt).toISOString() === v.updatedAt;
}

export function studio3Header(body: string, id: unknown, updatedAt: unknown): Studio3Copy | null {
  const end = body.indexOf('\n');
  if (end < 1 || end >= 1024) return null;
  try {
    const copy: unknown = JSON.parse(body.slice(0, end));
    return isStudio3Copy(copy) && copy.id === id && copy.updatedAt === updatedAt &&
      JSON.stringify(copy) === body.slice(0, end) ? copy : null;
  } catch {
    return null;
  }
}

export async function studio3Checksum(raw: string): Promise<string> {
  const bytes = new TextEncoder().encode(raw);
  if (bytes.length > 25_000_000) throw Error('Project too large');
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

// Editor-specific geometry and font checks run in parseProject before upload
// and before a restore. A file containing photos must travel by local file.
export async function validStudio3Copy(body: string, id: unknown, updatedAt: unknown) {
  const header = studio3Header(body, id, updatedAt);
  if (!header) return false;
  const raw = body.slice(body.indexOf('\n') + 1);
  if (raw.length >= 25_000_000) return false;
  try {
    const p: unknown = JSON.parse(raw);
    if (!record(p) || !knownFields(p, projectFields) ||
        p.format !== 'studio3.1' || p.name !== header.name || !record(p.garment) ||
        typeof p.garment.model !== 'string' || typeof p.garment.size !== 'string' ||
        (p.garment.side !== 'front' && p.garment.side !== 'back') ||
        !Array.isArray(p.layers) || p.layers.length > 160) return false;
    const ids = new Set<string>();
    for (const layer of p.layers) {
      if (!record(layer) || typeof layer.id !== 'string' || !/^l[0-9]{1,8}$/.test(layer.id) || ids.has(layer.id) ||
          typeof layer.kind !== 'string' || !['text', 'stroke', 'shape', 'dots', 'recipe', 'fabric'].includes(layer.kind) ||
          !Number.isFinite(layer.x) || !Number.isFinite(layer.y)) return false;
      ids.add(layer.id);
    }
    return JSON.stringify(p) === raw && !/data:image\//i.test(raw) && await studio3Checksum(raw) === header.sha256;
  } catch {
    return false;
  }
}
