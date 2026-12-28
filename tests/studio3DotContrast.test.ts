import { expect, it } from 'vitest';
import { analyzeDotPattern, type DotBackground } from '../src/lib/rhinestone-engine/studio3/dotPattern';

const cases = ['light', 'dark', 'frame', 'uneven', 'pale', 'fold', 'cloth', 'crop', 'empty'] as const;
function source(mode: (typeof cases)[number]) {
  const w = 176,
    h = 176;
  const rgba = new Uint8ClampedArray(w * h * 4);
  const expected: { x: number; y: number }[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const level =
        mode === 'dark'
          ? 255
          : mode === 'uneven'
            ? Math.round((155 * x) / w + (34 * y) / h)
            : mode === 'pale'
              ? 94
              : mode === 'fold'
                ? Math.round(43 + 28 * Math.cos((x + y * 0.1) * 0.12))
                : mode === 'cloth'
                  ? Math.round(54 + 6 * Math.cos(x * 0.4) + 6 * Math.sin(y * 0.34) + ((x + y * 3) % 5))
                  : mode === 'frame' && Math.min(x, y, w - 1 - x, h - 1 - y) < 8
                    ? 255
                    : 0;
      rgba.set([level, level, level, 255], 4 * (y * w + x));
    }
  if (mode !== 'empty')
    for (let i = 0; i < 100; i++) {
      const cx = (mode === 'crop' ? 1 : 16) + (i % 10) * 16,
        cy = 16 + Math.floor(i / 10) * 16;
      expected.push({ x: cx + 0.5, y: cy + 0.5 });
      const v = mode === 'dark' ? 0 : mode === 'pale' ? 121 : 255;
      for (let y = -2; y <= 2; y++)
        for (let x = -2; x <= 2; x++)
          if (cx + x >= 0 && x * x + y * y <= 4) rgba.set([v, v, v, 255], 4 * ((cy + y) * w + cx + x));
    }
  return { image: { widthPx: w, heightPx: h, rgba }, expected };
}
it.each(cases)(
  'F13 · %s compares eight sensitivities under three backgrounds against unique source centres',
  (mode) => {
    const { image, expected } = source(mode);
    const methods: DotBackground[] = ['edge', 'inside', 'local'];
    const successes: DotBackground[] = [];
    for (const background of methods)
      for (const sensitivity of [0, 10, 20, 35, 50, 65, 80, 100]) {
        const result = analyzeDotPattern(image, sensitivity, background);
        if (mode === 'empty') {
          expect(result.pattern).toBeNull();
          expect(result.candidates).toHaveLength(0);
          continue;
        }
        const unmatched = expected.slice();
        let extra = 0;
        for (const hit of result.pattern?.points ?? []) {
          const i = unmatched.findIndex((q) => Math.hypot(hit.x - q.x, hit.y - q.y) <= 1);
          if (i >= 0) unmatched.splice(i, 1);
          else extra++;
        }
        if (!unmatched.length && !extra) successes.push(background);
      }
    if (mode === 'empty') return;
    expect(successes.length).toBeGreaterThan(0);
    if (mode === 'uneven' || mode === 'cloth' || mode === 'fold') expect(successes).toContain('local');
    if (mode === 'frame') {
      expect(successes).toContain('inside');
      expect(analyzeDotPattern(image).pattern?.points).toHaveLength(100);
    }
  }
);

it('uses alpha instead of hidden RGB for transparent backgrounds', () => {
  const { image, expected } = source('light');
  for (let i = 0; i < image.rgba.length; i += 4)
    if (image.rgba[i] === 0) {
      image.rgba[i] = image.rgba[i + 1] = image.rgba[i + 2] = (i * 123) % 255;
      image.rgba[i + 3] = 0;
    }
  for (const method of ['auto', 'edge', 'inside', 'local'] as const) {
    const points = analyzeDotPattern(image, 50, method).pattern?.points;
    expect(points).toHaveLength(100);
    for (const p of expected) expect(points?.some((q) => Math.hypot(p.x - q.x, p.y - q.y) <= 1)).toBe(true);
  }
});

it('separates missed corner probes from fine lines and open gaps', async () => {
  const { portraitStudy } = await import('../src/lib/rhinestone-engine/studio3/portraitStudy');
  const widthPx = 120,
    heightPx = 100;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4).fill(255);
  for (let y = 20; y < 80; y++)
    for (let x = 20; x < 100; x++) rgba.fill(0, 4 * (y * widthPx + x), 4 * (y * widthPx + x) + 3);
  const study = portraitStudy(
    { widthPx, heightPx, rgba },
    { width: 120, d: 2.54, threshold: 140, invert: false }
  );
  const before = study.inspect([]);
  expect(before.corners?.samples).toBe(4);
  expect(before.corners?.lost).toBe(4);
  expect(study.inspect([{ x: 20.5, y: 20.5, d: 2.54, ss: 'SS6' }]).corners?.lost).toBe(3);
});

it.each([
  'knitted_fleece',
  'denim_fabric_03',
  'rough_linen',
  'ribbed_corduroy',
  'crepe_satin',
  'cotton_jersey',
])('recovers 100 test centres over measured %s texture and a lighting fold', async (name) => {
  const { default: sharp } = await import('sharp');
  const pixels = await sharp('public/studio3-fabric/' + name + '.jpg')
    .resize(176, 176)
    .greyscale()
    .raw()
    .toBuffer();
  const { image, expected } = source('light');
  for (let i = 0; i < pixels.length; i++) {
    if (image.rgba[i * 4] === 255) continue;
    const background = Math.round(10 + 0.48 * pixels[i] + 22 * (1 + Math.cos((i % 176) * 0.13)));
    image.rgba.fill(background, i * 4, i * 4 + 3);
  }
  const candidates = analyzeDotPattern(image, 35, 'local').pattern?.points ?? [];
  expect(candidates).toHaveLength(100);
  const remaining = expected.slice();
  for (const p of candidates) {
    const index = remaining.findIndex((q) => Math.hypot(p.x - q.x, p.y - q.y) <= 1);
    expect(index).toBeGreaterThanOrEqual(0);
    remaining.splice(index, 1);
  }
  expect(remaining).toHaveLength(0);
});

it('aligns all three illustration previews to the complete source frame independently from output cropping', async () => {
  const { rasterVariant } = await import('../app/studio3/ideas/ideas');
  const { portraitStudy } = await import('../src/lib/rhinestone-engine/studio3/portraitStudy');
  const widthPx = 200,
    heightPx = 100;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4).fill(255);
  for (let y = 10; y < 50; y++)
    for (let x = 10; x < 80; x++) rgba.fill(0, 4 * (y * widthPx + x), 4 * (y * widthPx + x) + 3);
  const image = { widthPx, heightPx, rgba };
  const study = portraitStudy(image, { width: 200, d: 2.54, threshold: 140, invert: false });
  for (const contour of ['detail', true, false] as const) {
    const result = rasterVariant({
      image,
      width: 200,
      ss: 'SS6',
      threshold: 140,
      invert: false,
      contour,
      colors: 1,
      name: 'Prov',
      study,
    });
    expect(result.comparison).toMatchObject({ width: 200, height: 100 });
    expect(result.comparison?.dots.every((dot) => dot.x < 90 && dot.y < 60)).toBe(true);
    expect(result.item.width).toBeLessThan(90);
    expect(result.item).not.toHaveProperty('comparison');
  }
});
