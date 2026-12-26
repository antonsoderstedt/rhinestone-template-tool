import { it, expect, vi } from 'vitest';
import { Readable } from 'node:stream';
import { createLocalBridge } from '../scripts/local-design/bridge.mjs';
import { composite, restore, featurePair, mapFace, openings } from '../app/studio3/ideas/detailTools';
import { rasterItem } from '../app/studio3/ideas/ideas';
import { trimArtwork } from '../app/studio3/ideas/artwork';
import { rectifiedImage, rectangle, unbow } from '../app/studio3/ideas/rectify';
import { collisions } from '../src/lib/rhinestone-engine/studio3/spacing';

function pixels(n: number, fn: (x: number, y: number) => number) {
  const rgba = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const value = fn(x, y);
      if (value >= 0) rgba.set([value, value, value, 255], 4 * (y * n + x));
    }
  return { widthPx: n, heightPx: n, rgba };
}

it('protects the transparent margin and interior in both polarities, even with an almost invisible border', () => {
  const source = pixels(120, (x, y) =>
    x > 0 && x < 119 && y > 0 && y < 119 && !(x >= 50 && x < 65 && y >= 43 && y <= 75)
      ? x < 50
        ? 0
        : 255
      : -1
  );
  const dark = composite(source, false),
    light = composite(source, true);
  expect(trimArtwork(dark, 170, false).widthPx).toBe(49);
  expect(trimArtwork(light, 170, true).widthPx).toBe(69);
  expect(dark.rgba[0]).toBe(255);
  expect(light.rgba[0]).toBe(0);
  expect(light.rgba[4 * (58 * 120 + 57)]).toBe(0);
  expect(source.rgba[3]).toBe(0);
  const loop = pixels(100, (x, y) => (x > 45 && x < 54 && y > 48 && y < 56 ? 255 : 0));
  expect(openings(loop, 160, false)).toEqual([0.07]);
  expect(openings(loop, 160, true)).toEqual([]);
});
it('enhances an observed low-resolution edge without altering the original or creating a blank-image pattern', () => {
  const low = pixels(32, (x) => (x < 16 ? 112 : 153));
  const copy = restore(low);
  expect(copy.widthPx).toBe(128);
  expect(copy.rgba[4 * 110] - copy.rgba[4 * 12]).toBeGreaterThan(135);
  expect(low.rgba[0]).toBe(112);
  const white = restore(pixels(12, () => 255));
  expect(white.rgba.every((v) => v === 255)).toBe(true);
});
it('suggests paired eyes and lips in a front-facing ink drawing and declines blank material', () => {
  const eyes = featurePair(
    pixels(200, (x, y) => {
      const dx = Math.min(Math.abs(x - 65), Math.abs(x - 135));
      if ((dx < 4 && Math.abs(y - 80) < 4) || (dx < 18 && Math.abs(y - 73) < 3)) return 0;
      if (Math.abs(x - 100) < 22 && Math.abs(y - 150) < 5) return 0;
      return 255;
    })
  );
  expect(eyes).toHaveLength(3);
  expect(eyes[0].x).toBeCloseTo(0.325, 1);
  expect(eyes[1].x).toBeCloseTo(0.675, 1);
  expect(eyes[2].y).toBeCloseTo(0.75, 1);
  expect(featurePair(pixels(100, () => 222))).toEqual([]);
  const mapped = mapFace(
    [
      { x: 0.375, y: 0.4, rx: 0.08, ry: 0.1 },
      { x: 0.625, y: 0.4, rx: 0.08, ry: 0.1 },
    ],
    150,
    300
  );
  expect(mapped.map((a) => a.x)).toEqual([0.25, 0.75]);
  expect(mapFace([null, null], 120, 120)).toEqual([]);
  expect(mapFace([mapped[0], { ...mapped[1], x: 0.93 }], 100, 400)).toEqual([]);
});
it('reserves detail under a strict per-layer budget, with the original hole spacing', () => {
  const image = pixels(220, () => 0);
  const focus = [{ x: 0.5, y: 0.5, rx: 0.23, ry: 0.23 }];
  const centerCount = (dots: Array<{ x: number; y: number }>) =>
    dots.filter((p) => Math.hypot(p.x - 70, p.y - 70) < 29).length;
  const plain = rasterItem(image, 'blank', 140, 'SS6', 160, false, 'detail', 300).dots!;
  const protectedDots = rasterItem(image, 'blank', 140, 'SS6', 160, false, 'detail', 300, 1, focus).dots!;
  expect(protectedDots).toHaveLength(300);
  expect(centerCount(protectedDots)).toBeGreaterThan(centerCount(plain) * 1.35);
  expect(collisions(protectedDots, 0.5)).toHaveLength(0);
});
it('straightens a bowed stroke in a copy, fixes edges and refuses a folded-over mesh', () => {
  const warp = { axis: 'y' as const, offset: 0.13 };
  const source = pixels(200, (x, y) => (Math.abs(y - 200 * unbow(x / 200, 0.5, warp).y) < 2 ? 0 : 255));
  const out = rectifiedImage(source, rectangle, undefined, warp);
  expect(source.rgba[4 * (100 * 200 + 100)]).toBe(255);
  for (const x of [20, 60, 100, 130, 176]) expect(out.rgba[4 * (100 * 200 + x)]).toBeLessThan(60);
  expect(unbow(0.7, 0, warp)).toEqual({ x: 0.7, y: 0 });
  expect(() => rectifiedImage(source, rectangle, undefined, { ...warp, offset: 0.5 })).toThrow();
});
it('keeps the landmark route local, limited to 512px square previews and independent of text and image models', async () => {
  const detect = vi.fn(async () => []),
    bad = vi.fn();
  const bytes = Buffer.alloc(32);
  bytes.write('89504e470d0a1a0a', 'hex');
  bytes.write('IHDR', 12);
  bytes.writeUInt32BE(512, 16);
  bytes.writeUInt32BE(512, 20);
  const reference = 'data:image/png;base64,' + bytes.toString('base64');
  async function send(port: number, content = reference, origin = 'http://localhost:' + port, unified = false) {
    const handler = createLocalBridge({
      port,
      unified,
      imageRoot: '',
      textStatus: bad,
      imageStatus: bad,
      generateImage: bad,
      interpret: bad,
      findLandmarks: detect,
    });
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify({ reference: content }))]), {
      method: 'POST',
      url: '/_atelier/landmarks',
      headers: {
        origin,
        host: 'localhost:' + port,
        'x-studio-local': '1',
        'content-type': 'application/json',
      },
    });
    const res = Object.assign(new Readable({ read() {} }), { statusCode: 0, setHeader() {}, end() {} });
    await handler(req, res);
    return res.statusCode;
  }
  expect(await send(3031)).toBe(404);
  expect(await send(3031, reference, 'https://example.org', true)).toBe(403);
  expect(await send(3033, reference, 'https://example.org')).toBe(403);
  expect(await send(3033, 'no')).toBe(400);
  expect(await send(3033, 'A'.repeat(1800001))).toBe(413);
  expect(detect).not.toHaveBeenCalled();
  expect(await send(3031, reference, 'http://localhost:3031', true)).toBe(200);
  expect(await send(3033)).toBe(200);
  expect(detect).toHaveBeenCalledWith(bytes, expect.any(AbortSignal));
  expect(bad).not.toHaveBeenCalled();
});

it('keeps a transparent one-pixel slot empty in filled layouts after trimming and enhancement', () => {
  for (const invert of [false, true]) {
    const raw = pixels(44, (x, y) =>
      x < 2 || y < 2 || x > 41 || y > 41 || (x === 22 && y >= 7 && y <= 36) ? -1 : invert ? 255 : 0
    );
    const base = composite(raw, invert);
    for (const sample of [base, restore(base)]) {
      const image = trimArtwork(sample, 128, invert);
      const item = rasterItem(image, 'hål', 240, 'SS6', 128, invert, false);
      const underSlot = item.dots!.filter(({ x, y }) => x > 121.5 && x < 124.5 && y > 55 && y < 188);
      expect(underSlot.length).toBe(0);
      expect(item.dots!.some(({ x, y }) => x > 111 && x < 118 && y > 55 && y < 188)).toBe(true);
    }
  }
});
