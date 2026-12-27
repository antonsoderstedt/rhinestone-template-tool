import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { fill } from './fill';
import { segmentDistance } from './quality';
import { collisions, type Point } from './spacing';

export type PaperPattern = {
  mode: 'heel' | 'brim' | 'beads' | 'mirror' | 'scale';
  top: number;
  bottom: number;
  height: number;
  opening: number;
  rim: number;
  depth: number;
  overlap: number;
  parts: number;
  ss: string;
  margin: number;
  grid: string;
  colors: string[];
  pitch: number;
};
export const defaultPattern: PaperPattern = {
  mode: 'heel',
  top: 190,
  bottom: 155,
  height: 76,
  opening: 30,
  rim: 560,
  depth: 65,
  overlap: 20,
  parts: 4,
  ss: 'SS6',
  margin: 3,
  grid: '..AA.AA..\n.ABBABBA.\n.ABBCBBA.\n..ABDBA..\n...ABA...\n....A....',
  colors: ['#5941c3', '#ed87b7', '#edb749', '#4ea693'],
  pitch: 6,
};
const profile = getDefaultMaterialProfile();
const valid = (n: number, a: number, b: number) => Number.isFinite(n) && n >= a && n <= b;
export function validatePattern(input: unknown): asserts input is PaperPattern {
  const p = input as PaperPattern;
  if (
    !p ||
    Array.isArray(p) ||
    Object.keys(p).some((k) => !Object.hasOwn(defaultPattern, k)) ||
    !['heel', 'brim', 'beads', 'mirror', 'scale'].includes(p.mode) ||
    !valid(p.top, 30, 500) ||
    !valid(p.bottom, 30, 500) ||
    !valid(p.opening, 0, Math.min(p.top, p.bottom) - 15) ||
    !valid(p.height, 15, 300) ||
    !valid(p.rim, 250, 850) ||
    !valid(p.depth, 10, 200) ||
    !valid(p.overlap, 0, 100) ||
    !Number.isInteger(p.parts) ||
    !valid(p.parts, 2, 16) ||
    !valid(p.margin, 1, 25) ||
    !profile.holePresets?.some((s) => s.stoneSize === p.ss) ||
    !valid(p.pitch, 2, 30) ||
    !Array.isArray(p.colors) ||
    p.colors.length !== 4 ||
    p.colors.some((c) => typeof c !== 'string' || !/^#[0-9a-f]{6}$/iu.test(c))
  )
    throw Error('Kontrollera måtten, antalet delar och materialvalen.');
  if (
    typeof p.grid !== 'string' ||
    p.grid.length > 4200 ||
    !/^[A-D.]{1,64}(\n[A-D.]{1,64}){0,63}$/u.test(p.grid) ||
    !/[A-D]/.test(p.grid) ||
    p.grid.split('\n').some((row) => row.length !== p.grid.split('\n', 1)[0].length)
  )
    throw Error('Använd lika långa rader med A–D och punkt för tom plats. Välj högst 64 × 64 rutor.');
}
export function beads(p: PaperPattern) {
  validatePattern(p);
  const rows = p.grid.split('\n');
  const counts = [0, 0, 0, 0];
  const tiles = rows.flatMap((row, y) =>
    Array.from(row, (v, x) => {
      const i = 'ABCD'.indexOf(v);
      if (i >= 0) counts[i]++;
      return { x: x * p.pitch, y: y * p.pitch, i, v };
    }),
  );
  return { w: rows[0].length * p.pitch, h: rows.length * p.pitch, counts, tiles };
}
// A heel uses measured surface lengths and straight edges as a paper approximation.
// The brim is an annular sector. Arc lengths remain analytic, its preview is sampled.
export function flatPattern(p: PaperPattern) {
  validatePattern(p);
  if (p.mode !== 'heel' && p.mode !== 'brim') throw Error('Monteringsritningen har inga skärhål.');
  const brim = p.mode === 'brim';
  const radius = p.rim / (Math.PI * 2);
  const hi = (brim ? p.rim + 2 * Math.PI * p.depth : p.top - p.opening) / p.parts;
  const lo = (brim ? p.rim : p.bottom - p.opening) / p.parts;
  const half = Math.PI / p.parts;
  const arc = (r: number): Point[] =>
    Array.from({ length: 129 }, (_, i) => {
      const angle = half * (i / 64 - 1);
      return { x: r * Math.sin(angle), y: -r * Math.cos(angle) };
    });
  const raw = brim
    ? [...arc(radius + p.depth), ...arc(radius).reverse()]
    : [
        { x: -hi / 2, y: 0 },
        { x: hi / 2, y: 0 },
        { x: lo / 2, y: p.height },
        { x: -lo / 2, y: p.height },
      ];
  const x0 = Math.min(...raw.map((v) => v.x)),
    y0 = Math.min(...raw.map((v) => v.y));
  const ring = raw.map((v) => ({ x: v.x - x0, y: v.y - y0 }));
  const w = Math.max(...ring.map((v) => v.x)),
    h = Math.max(...ring.map((v) => v.y));
  const joints = [0, ring.length / 2 - 1].map((i) => ({
    x: (ring[i].x + ring.at(-1 - i)!.x) / 2,
    y: (ring[i].y + ring.at(-1 - i)!.y) / 2,
  }));
  const gap = profile.minimumEdgeSpacingMm,
    d = profile.holePresets!.find((s) => s.stoneSize === p.ss)!.holeDiameterMm;
  const rawDots = fill([ring], {
    style: 'hex',
    ss: p.ss,
    d,
    gap,
    seed: 1,
    margin: p.margin,
    maxCount: 30000,
  });
  const centres = rawDots.filter((v) =>
    ring.every((a, i) => segmentDistance(v, a, ring[(i + 1) % ring.length]) >= p.margin + d / 2),
  );
  if (collisions(centres, gap).length) throw Error('Öka avståndet mellan hålen.');
  return { hi, lo, ring, w, h, joints, centres, band: brim ? p.rim + p.overlap : 0 };
}
