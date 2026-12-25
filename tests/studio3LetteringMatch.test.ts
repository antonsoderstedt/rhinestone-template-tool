import { it, expect } from 'vitest';
import sharp from 'sharp';
import { makeText } from '../app/studio3/lettering';
import { bounds } from '../app/studio3/project';
import { fonts } from '../app/studio3/lettering/fonts';
import { compareFonts, photoSample, outlineSample, similarity } from '../app/studio3/lettering/match';

async function sample(id: string, ink: string, background: string) {
  const rings = (await makeText('Habibi', 160, id)).rings!;
  const { w, h } = bounds(rings.flat());
  const d = rings.map((r) => 'M' + r.map((p) => p.x + ',' + p.y).join(' ') + 'Z').join(' ');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="660" height="300" viewBox="' +
    [-w / 2 - 13, -h / 2 - 6, w + 26, h + 12].join(' ') +
    '"><rect x="-200" y="-150" width="400" height="300" fill="' +
    background +
    '"/><path d="' +
    d +
    '" fill="' +
    ink +
    '" fill-rule="evenodd"/></svg>';
  const { data, info } = await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return photoSample({ widthPx: info.width, heightPx: info.height, rgba: new Uint8ClampedArray(data) });
}
it('finds each reference among all local styles, including light and transparent text', async () => {
  for (const [id, ink, base] of [
    ['archivo-black', 'black', 'white'],
    ['pacifico', '#ffeecc', '#181823'],
    ['greatvibes', 'white', 'none'],
  ]) {
    const photo = await sample(id, ink, base);
    const result = await compareFonts(photo, 'Habibi', Object.keys(fonts), new AbortController().signal);
    expect(result.best.map((r) => r.id)[0]).toBe(id);
    expect(result.best).toHaveLength(3);
    expect(result.checked).toBe(Object.keys(fonts).length);
    expect(result.best[0].score).toBeGreaterThan(0.85);
  }
});
it('is deterministic, ignores unsupported fonts, and stops when cancelled', async () => {
  const ref = outlineSample((await makeText('Habibi', 160, 'allura')).rings!);
  expect(similarity(ref, ref)).toBeCloseTo(1);
  const ac = new AbortController();
  const result = await compareFonts(ref, 'Habibi', ['local:no-file', 'allura'], ac.signal);
  expect(result).toMatchObject({ checked: 1, skipped: 1 });
  ac.abort();
  await expect(compareFonts(ref, 'Habibi', ['allura'], ac.signal)).rejects.toThrow();
  await expect(compareFonts(ref, ' ', ['allura'], new AbortController().signal)).rejects.toThrow(/skriv/i);
});
it('does not rank blank or tiny images as a confident match', () => {
  for (const val of [0, 255])
    expect(() =>
      photoSample({ widthPx: 100, heightPx: 50, rgba: new Uint8ClampedArray(20000).fill(val) }),
    ).toThrow();
  expect(() => photoSample({ widthPx: 3, heightPx: 12, rgba: new Uint8ClampedArray(144) })).toThrow();
});
