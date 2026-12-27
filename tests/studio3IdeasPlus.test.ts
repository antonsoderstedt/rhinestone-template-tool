import { expect, it, vi } from 'vitest';
import { prepareArtwork, trimArtwork } from '../app/studio3/ideas/artwork';
import { rasterItem, localCall } from '../app/studio3/ideas/ideas';
import { boardEntry, filterBoard, saveReference } from '../app/studio3/ideas/board';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

function picture(fg: number, bg: number, transparent = false) {
  const widthPx = 60,
    heightPx = 80;
  const rgba = new Uint8ClampedArray(widthPx * heightPx * 4);
  for (let y = 0; y < heightPx; y++)
    for (let x = 0; x < widthPx; x++) {
      const hit = x >= 10 && x < 50 && y >= 20 && y < 60;
      const tone = hit ? fg : bg;
      rgba.set([tone, tone, tone, !hit && transparent ? 0 : 255], 4 * (y * widthPx + x));
    }
  return { widthPx, heightPx, rgba };
}
it.each([
  [250, 0, true],
  [15, 250, false],
  [175, 140, true],
  [123, 139, false],
])('recognises ink at %i on a %i background', (fg, bg, inverted) => {
  const { image, invert, threshold } = prepareArtwork(picture(+fg, +bg));
  expect(invert).toBe(inverted);
  expect(threshold).toBeGreaterThan(Math.min(+fg, +bg));
  expect(threshold).toBeLessThan(Math.max(+fg, +bg));
  const trimmed = trimArtwork(image, threshold, invert);
  expect(trimmed).toMatchObject({ widthPx: 40, heightPx: 40 });
});
it.each([0, 255])('keeps transparent artwork visible at foreground %i', (tone) => {
  const raw = picture(tone, 0, true);
  const original = raw.rgba.slice();
  const { image, invert, threshold, transparent } = prepareArtwork(raw);
  expect(transparent).toBe(true);
  expect(invert).toBe(tone === 255);
  expect(raw.rgba).toEqual(original);
  const item = rasterItem(image, 'Fjäril', 156, 'SS6', threshold, invert, 'detail');
  expect(item.dots!.length).toBeGreaterThan(10);
  expect(item.width).toBeCloseTo(item.height!, -1);
  expect(collisions(item.dots!, 0.508)).toEqual([]);
});
it('offers different stone colours for the same safe centres', () => {
  const raw = picture(75, 240);
  for (let y = 20; y < 60; y++) for (let x = 10; x < 30; x++) raw.rgba.set([210, 0, 30, 255], 4 * (y * 60 + x));
  const mono = rasterItem(raw, 'Logo', 180, 'SS6', 165, false, false);
  const multi = rasterItem(raw, 'Logo', 180, 'SS6', 165, false, false, 40000, 3);
  expect(multi.dots!.map((p) => [p.x, p.y, p.d])).toEqual(mono.dots!.map((p) => [p.x, p.y, p.d]));
  expect(new Set(multi.dots!.map((p) => p.color)).size).toBeGreaterThan(1);
});
it('rejects blank selections and never edits the original', () => {
  const raw = picture(255, 255);
  expect(() => trimArtwork(raw, 125, false)).toThrow(/inga|tom/i);
});
it('filters local cards by name, collection, prompt, tags and favorites', () => {
  const reference = boardEntry(
    { name: 'Fjäril', group: 'Jeans', tags: 'Rosa,    Y2K, rosa', favorite: true },
    'data:image/webp;base64,AAAA',
  );
  const generated = boardEntry(
    { name: 'Stjärna', group: 'Tillbehör', tags: '', prompt: 'Svarta vingar' },
    'data:image/png;base64,AAAA',
  );
  expect(reference.tags).toEqual(['Rosa', 'Y2K']);
  const cards = [reference, generated];
  expect(filterBoard(cards, 'rosa fjaril', '', false)).toEqual([reference]);
  expect(filterBoard(cards, '', 'Tillbehör', true)).toEqual([]);
  expect(filterBoard(cards, 'Vingar', '', false)).toEqual([generated]);
  expect(filterBoard(cards, '', '', true)).toEqual([reference]);
  expect(() => boardEntry({ name: 'Rosa', group: '', tags: '' }, 'https://example.test/image.png')).toThrow();
  expect(() => boardEntry({ name: '  ', group: '', tags: '' }, reference.thumbnail)).toThrow();
});
it('has no remote fallback when local storage is unavailable', async () => {
  const fake = vi.fn();
  vi.stubGlobal('fetch', fake);
  vi.stubGlobal('indexedDB', undefined);
  try {
    const entry = boardEntry({ name: 'Motiv', group: '', tags: '' }, 'data:image/png;base64,AAAA');
    await expect(saveReference(entry, new File(['x'], 'a.png', { type: 'image/png' }))).rejects.toThrow(
      /lagring/i,
    );
    expect(fake).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
it('allows Crystal only on the same local bridge', async () => {
  const fake = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ intent: 'reference' }) });
  vi.stubGlobal('fetch', fake);
  vi.stubGlobal('location', { hostname: 'localhost' });
  try {
    await expect(localCall('crystal', new AbortController().signal, { prompt: 'Fjäril' })).resolves.toMatchObject(
      { intent: 'reference' },
    );
    expect(fake).toHaveBeenCalledWith(
      '/_atelier/crystal',
      expect.objectContaining({ mode: 'same-origin', redirect: 'error', credentials: 'omit' }),
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
