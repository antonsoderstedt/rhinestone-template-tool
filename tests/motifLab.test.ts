import { describe, expect, it } from 'vitest';
import { generateMotif, type MotifOptions } from '../src/lib/rhinestone-engine/motifLab';
import {
  MAGIC_FLOCK_HOLE_PRESETS,
  getMinimumEdgeSpacingMm,
} from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { spacingScale } from '../src/lib/rhinestone-engine/project/studioGeometry';

const kinds = [
  'butterfly',
  'heart',
  'bow',
  'flame',
  'star',
  'flower',
  'orbit',
  'skull',
  'pocket',
  'dragon',
  'grid',
  'zodiac',
] as const;
const styles = ['y2k', 'tribal', 'coquette', 'gothic', 'minimal'] as const;
const fills = ['outline', 'solid', 'fade'] as const;
const decorations = ['none', 'stars', 'hearts', 'sparkles'] as const;
const base: MotifOptions = {
  kind: 'butterfly',
  style: 'y2k',
  detail: 2,
  decoration: 'stars',
  fill: 'outline',
  width: 120,
  hole: 3.43,
  gap: getMinimumEdgeSpacingMm(),
  budget: 350,
  seed: 1,
};
function check(options: MotifOptions) {
  const { stones, width, height } = generateMotif(options);
  expect(stones.length).toBeGreaterThan(8);
  expect(stones.length).toBeLessThanOrEqual(options.budget);
  expect(width).toBeCloseTo(options.width, 3);
  expect(width).toBeLessThanOrEqual(options.width + 1e-6);
  expect(height).toBeGreaterThan(options.hole);
  const x = stones.map((p) => p.x),
    y = stones.map((p) => p.y);
  expect(Math.min(...x)).toBeCloseTo(options.hole / 2, 4);
  expect(Math.min(...y)).toBeCloseTo(options.hole / 2, 4);
  expect(Math.max(...x)).toBeCloseTo(width - options.hole / 2, 4);
  expect(Math.max(...y)).toBeCloseTo(height - options.hole / 2, 4);
  // Match SVG rounding and verify against Studio's independent spatial checker.
  const svgHoles = stones.map((p) => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3), d: options.hole }));
  expect(spacingScale(svgHoles, options.gap)).toBe(1);
  if (
    options.kind !== 'orbit' &&
    options.kind !== 'dragon' &&
    options.kind !== 'zodiac' &&
    options.wing !== 'asymmetric'
  ) {
    const key = (x: number, y: number, accent: boolean) => [Math.round(x * 1e4), y, accent].join(',');
    const centres = new Set(stones.map((p) => key(p.x, p.y, p.accent)));
    expect(stones.every((p) => centres.has(key(width - p.x, p.y, p.accent)))).toBe(true);
  }
  return stones;
}
describe('parametric motifs', () => {
  for (const kind of kinds) {
    it(kind + ' responds to each control at the Studio defaults', () => {
      const recipe = { ...base, kind, width: 110, seed: 7, budget: 300 };
      for (const [key, values] of Object.entries({
        detail: [1, 2, 3],
        fill: fills,
        style: styles,
        decoration: decorations,
      })) {
        const variants = values.map((value) => JSON.stringify(generateMotif({ ...recipe, [key]: value }).stones));
        expect(new Set(variants).size, key).toBe(values.length);
      }
    });
    it(kind + ' responds to the seed and reproduces all ten previews exactly', () => {
      const designs = new Set<string>();
      for (let seed = 0; seed < 10; seed++) {
        const options = { ...base, kind, seed };
        const stones = check(options);
        expect(generateMotif(options).stones).toEqual(stones);
        designs.add(JSON.stringify(stones));
      }
      expect(designs.size).toBe(10);
    });
    it(kind + ' preserves spacing, fit and budget across materials, styles and fills', () => {
      for (const [i, style] of styles.entries()) {
        for (const [j, preset] of MAGIC_FLOCK_HOLE_PRESETS.entries()) {
          const index = i + j;
          check({
            ...base,
            kind,
            style,
            detail: ([1, 2, 3] as const)[index % 3],
            fill: fills[(i + 2 * j) % 3],
            decoration: decorations[index % 4],
            seed: i * 10 + j,
            width: [70, 120, 240][index % 3],
            budget: [70, 230, 1100][(2 * i + j) % 3],
            hole: preset.holeDiameterMm,
            gap: j % 2 ? 0.9 : base.gap,
          });
        }
      }
    });
  }
  it('distinguishes wing shapes, accents, fill gradients and level of detail', () => {
    const variants = (['round', 'sharp', 'fire', 'asymmetric'] as const).map((wing) =>
      JSON.stringify(check({ ...base, wing }))
    );
    expect(new Set(variants).size).toBe(4);
    const heart = { ...base, kind: 'heart' as const, budget: 2000, width: 165 };
    const [rim, full, fade] = fills.map((fill) => check({ ...heart, fill }));
    expect(full.length).toBeGreaterThan(fade.length);
    expect(fade.length).toBeGreaterThan(rim.length);
    expect(rim.some((p) => p.accent)).toBe(true);
    expect(check({ ...base, detail: 1 })).not.toEqual(check({ ...base, detail: 3 }));
  });
  it('handles a small budget without chopping off a wing or filling only one side', () => {
    const sparse = check({ ...base, budget: 40, width: 260, fill: 'solid', detail: 3 });
    expect(sparse.length).toBeGreaterThan(25);
    expect(Math.max(...sparse.map((p) => p.y))).toBeGreaterThan(120);
  });
  it('accepts all twelve sign glyphs and repeat counts', () => {
    const signs = [
      'aries',
      'taurus',
      'gemini',
      'cancer',
      'leo',
      'virgo',
      'libra',
      'scorpio',
      'sagittarius',
      'capricorn',
      'aquarius',
      'pisces',
    ] as const;
    const glyphs = signs.map((sign) => check({ ...base, kind: 'zodiac', sign }));
    expect(new Set(glyphs.map((d) => JSON.stringify(d))).size).toBe(12);
    for (const repeat of [2, 3, 4, 5] as const) check({ ...base, kind: 'grid', repeat });
  });
  it('retains the requested span on a small paired pocket design', () => {
    for (const kind of kinds)
      for (const [width, budget] of [
        [40, 20],
        [60, 30],
        [103, 45],
      ]) {
        check({ ...base, kind, budget, width, hole: 4.39, detail: 3 });
      }
  });
  it('rejects invalid requests before allocating geometry', () => {
    for (const bad of [
      { seed: NaN },
      { hole: -1 },
      { width: Infinity },
      { gap: -1 },
      { width: 1 },
      { budget: 0 },
      { width: 1e8 },
    ]) {
      expect(() => generateMotif({ ...base, ...bad })).toThrow();
    }
  });
});
