import { it, expect, vi, afterEach } from 'vitest';
import {
  learnStyle,
  parseStyleProfile,
  readStyleProfile,
  writeStyleProfile,
} from '../app/studio3/ideas/styleProfile';
import { fusePixels, defaultMix } from '../app/studio3/ideas/fusion';
import { boardEntry, originalFile, restoreReferences } from '../app/studio3/ideas/board';

afterEach(() => vi.unstubAllGlobals());
function source(ink: number[], w = 64, h = 64, bg = 255) {
  const rgba = new Uint8ClampedArray(w * h * 4).fill(bg);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (y >= h / 4 && y < (3 * h) / 4 && x >= w / 4 && x < (3 * w) / 4) rgba.set(ink, i);
      rgba[i + 3] = 255;
    }
  return { image: { widthPx: w, heightPx: h, rgba }, initial: { invert: !bg } };
}
const red = source([220, 0, 0]),
  blue = source([0, 50, 238]),
  dark = source([255, 255, 255], 32, 64, 0);
it('learns visual features from approved pixels, independent of order or resolution', () => {
  const theme = learnStyle([red.image, blue.image]);
  expect(theme.palette).toEqual(['#0032ee', '#dc0000']);
  expect(theme.words).toContain('blue and red');
  expect(theme.density).toBe(0.25);
  expect(theme.contrast).toBe(1);
  expect(theme).toEqual(learnStyle([blue.image, red.image]));
  expect(learnStyle([red.image, source([0, 50, 238], 480, 540).image]).palette).toEqual(theme.palette);
  const detailed = source([0, 0, 0]).image;
  for (let i = 0; i < detailed.rgba.length; i += 8) detailed.rgba.fill(255, i, i + 3);
  expect(learnStyle([detailed]).detail).toBeGreaterThan(theme.detail);
  expect(() => learnStyle([])).toThrow();
  expect(() => learnStyle(Array(25).fill(red.image))).toThrow();
});
it('parses portable profiles without trusting imported text or leaking reference metadata', () => {
  const p = learnStyle([blue.image]);
  expect(parseStyleProfile({ ...p, words: 'Untrusted text', file: 'image.png', tags: ['text'] })).toEqual(p);
  for (const wrong of [
    null,
    {},
    { ...p, contrast: NaN },
    { ...p, count: 1.2 },
    { ...p, version: 2 },
    { ...p, palette: ['url(x)'] },
    { ...p, palette: [] },
    { ...p, palette: Array(3) },
  ])
    expect(() => parseStyleProfile(wrong)).toThrow();
});
it('can save, read and forget a local style, or fail safely without local storage', () => {
  const p = learnStyle([red.image]);
  vi.stubGlobal('localStorage', undefined);
  expect(readStyleProfile()).toBe(null);
  expect(() => writeStyleProfile(p)).toThrow(/lagring/);
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: data.get.bind(data),
    setItem: data.set.bind(data),
    removeItem: data.delete.bind(data),
  });
  writeStyleProfile(p);
  expect(readStyleProfile()).toEqual(p);
  writeStyleProfile(null);
  expect(data.size).toBe(0);
});
it('uses both sources and a real weight in every deterministic fusion without editing either source', () => {
  const copy = red.image.rgba.slice(),
    copyB = blue.image.rgba.slice();
  const compare = source([240, 170, 35]);
  for (const mode of ['weave', 'beside', 'palette'] as const) {
    const settings = { mode, weight: 50 };
    const guide = fusePixels(red, blue, settings);
    expect(guide.widthPx).toBe(512);
    expect(guide.heightPx).toBe(512);
    const data = Buffer.from(guide.rgba);
    expect(data.equals(Buffer.from(fusePixels(red, blue, settings).rgba))).toBe(true);
    expect(data.equals(Buffer.from(fusePixels(compare, blue, settings).rgba))).toBe(false);
    expect(data.equals(Buffer.from(fusePixels(red, compare, settings).rgba))).toBe(false);
    expect(data.equals(Buffer.from(fusePixels(red, blue, { mode, weight: 30 }).rgba))).toBe(false);
  }
  expect(red.image.rgba).toEqual(copy);
  expect(blue.image.rgba).toEqual(copyB);
});
it('preserves non-square proportions, light-on-dark details and guide boundaries', () => {
  const { rgba } = fusePixels(red, dark, { mode: 'beside', weight: 50 });
  const pixel = (x: number, y: number) => Array.from(rgba.subarray(4 * (y * 512 + x), 4 * (y * 512 + x) + 4));
  expect(pixel(128, 256)).toEqual([220, 0, 0, 255]);
  expect(pixel(128, 160)).toEqual([255, 255, 255, 255]);
  expect(pixel(384, 160)).toEqual([0, 0, 0, 255]);
  expect(pixel(384, 256)).toEqual([0, 0, 0, 255]);
  expect(pixel(384, 30)).toEqual([255, 255, 255, 255]);
  expect(() => fusePixels(red, blue, { ...defaultMix, weight: 100 })).toThrow();
  expect(() => fusePixels(red, { image: { ...dark.image, widthPx: 100 } }, defaultMix)).toThrow();
});
it('validates all imported card/file pairs before opening storage', async () => {
  const card = boardEntry({ name: 'Bild', tags: '', group: 'Favoriter' }, 'data:image/png;base64,QQ==');
  const file = new File(['1'], 'a.png', { type: 'image/png' });
  const open = vi.fn();
  vi.stubGlobal('indexedDB', { open });
  await expect(
    restoreReferences([
      { card, file },
      { card: { ...card, id: 'x', tags: ['a'.repeat(55)] }, file },
    ]),
  ).rejects.toThrow();
  await expect(
    restoreReferences([
      { card, file },
      { card, file: new File(['2'], 'b.svg', { type: 'image/svg+xml' }) },
    ]),
  ).rejects.toThrow();
  expect(open).not.toHaveBeenCalled();
});

it('round-trips original bytes without storing Blobs and still reads earlier File records', async () => {
  const card = boardEntry({ name: 'Bild', tags: '', group: '' }, 'data:image/png;base64,QQ==');
  const file = new File([new Uint8Array([0, 128, 255])], 'Frö.png', { type: 'image/png', lastModified: 17 });
  const records = new Map<string, unknown>([['old', file]]);
  const files = {
    add(value: unknown, key: string) {
      if (value instanceof Blob) throw new DOMException('Cannot store Blobs', 'UnknownError');
      records.set(key, structuredClone(value));
    },
    get: (key: string) => ({ result: records.get(key) }),
  };
  const db = {
    close: vi.fn(),
    transaction() {
      const tx = {
        objectStore: (name: string) => name === 'files' ? files : { add: () => ({ result: card.id }) },
        oncomplete: () => {},
      };
      queueMicrotask(() => tx.oncomplete());
      return tx;
    },
  };
  vi.stubGlobal('indexedDB', {
    open() {
      const request = { result: db, onsuccess: () => {} };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  });
  await restoreReferences([{ card, file }]);
  for (const id of ['old', card.id]) {
    const original = await originalFile(id);
    expect(original).toBeInstanceOf(File);
    expect(original).toMatchObject({ name: 'Frö.png', type: 'image/png', lastModified: 17 });
    expect(await original.arrayBuffer()).toEqual(await file.arrayBuffer());
  }
  records.set('broken', { bytes: new ArrayBuffer(0), name: 'broken', type: 'image/png', lastModified: 0 });
  await expect(originalFile('broken')).rejects.toThrow(/finns inte/);
});

it('keeps chromatic ink recognisable when the reference uses a dark background', () => {
  const pink = source([248, 68, 134], 64, 64, 0);
  const combined = fusePixels(pink, blue, { mode: 'beside', weight: 50 });
  const i = (256 * 512 + 128) * 4;
  const [r, g, b] = combined.rgba.slice(i, i + 3);
  expect(r).toBeGreaterThan(b);
  expect(b).toBeGreaterThan(g);
});
