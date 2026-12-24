import { describe, expect, it } from 'vitest';
import { contains, models, sizes } from '../studio2/wardrobe';
import { artwork, pictureKey } from '../app/studio3/preview/art';
import { ground, type Garment } from '../app/studio3/preview/ground';

import { dimensions, focus, frame, onImage } from '../app/studio3/preview/framing';

const g: Garment = { model: 'jeans', size: 'M', side: 'back', tone: '#365776' };
const src = 'data:image/webp;base64,UklGRg==';

describe('Studio 3 garment space', () => {
  it('uses mm anchors on each side, size and model, preserving holes in the free surface', () => {
    const invalid = [];
    for (const model of Object.keys(models))
      for (const size of Object.keys(sizes(model)))
        for (const side of ['front', 'back'] as const) {
          const { w, h, face, zones } = ground({ ...g, model, size, side });
          expect(face.w).toBeLessThanOrEqual(w + 1e-8);
          expect(face.h).toBeLessThanOrEqual(h + 1e-8);
          expect(zones.free).toEqual(['Hela ytan', face.x, face.y, face.w, face.h]);
          for (const [key, [, x, y, width, height]] of Object.entries(zones)) {
            if (key === 'free') continue;
            for (const i of [-0.5, 0, 0.5]) for (const j of [-0.5, 0, 0.5])
              if (!contains(face, x + i * width, y + j * height, 1.8) || width <= 0 || height <= 0)
                invalid.push([model, size, side, key]);
          }
        }
    expect(invalid).toEqual([]);
    expect(contains(ground(g).face, 0, 680)).toBe(false);
    expect(contains(ground({ ...g, model: 'zip', side: 'front' }).face, 0, 480)).toBe(false);
  });
  it('keeps the legacy pocket centres, side and calibrated scale', () => {
    const back = ground(g), front = ground({ ...g, side: 'front' });
    expect(back.zones.pL[1]).toBeCloseTo(-105.45);
    expect(back.zones.pR[2]).toBeCloseTo(182.7);
    expect(front.zones.pL[2]).toBeCloseTo(141.75);
    const measured = ground({ ...g, measurement: { w: 222, h: 966 } });
    expect(measured.zones.pR[1]).toBeCloseTo(105.45 / 2);
    expect(measured.zones.pR[2]).toBeCloseTo(182.7);
    expect(measured.face.w).toBe(222);
    expect(ground({ ...g, model: 'tote', measurement: { w: 360, h: 410 } }).h).toBeCloseTo(410 / 0.632);
    expect(() => ground({ ...g, model: '__proto__' })).toThrow();
  });
  it('uses the matching photo frame, crop, colour and illustration', () => {
    const denim = { jeans: src };
    const back = artwork(g, 'a', denim);
    expect(back).toContain('href="' + src + '"');
    expect(back).toContain('overflow="hidden"');
    expect(back).not.toContain('ColorMatrix');
    expect(artwork({ ...g, side: 'front' }, 'a', denim)).not.toEqual(back);
    expect(artwork({ ...g, tone: '#770044' }, 'a', denim)).toContain('feColorMatrix');
    expect(pictureKey({ ...g, model: 'teeKids' })).toBe('tee-back');
    expect(pictureKey({ ...g, model: 'hoodieKids' })).toBe('hoodie-back');
    expect(pictureKey({ ...g, model: 'jeansKids' })).toBe('jeans');
    expect(artwork({ ...g, model: 'baby' }, 'b', { 'tee-back': src }).match(/<use /g)).toHaveLength(2);
    expect(artwork({ ...g, model: 'tote' }, 't')).toContain('s3ftweave');
    expect(artwork({ ...g, photo: src, measurement: { w: 330, h: 700 } }, 'u')).toContain('width="330" height="700"');
  });
  it('accepts only local raster data in SVG markup and never injects user attributes', () => {
    const attack = '"><script>alert(1)</script>';
    for (const model of ['tote', 'jeans', 'hoodie']) {
      const body = artwork({ ...g, model, tone: attack, photo: attack }, attack, { jeans: src + attack, 'hoodie-back': src });
      expect(body).not.toContain('<script');
      expect(body).not.toContain('NaN');
    }
    expect(artwork({ ...g, photo: 'https://invalid.example/1.png' }, 'z')).not.toContain('https:');
    expect(artwork({ ...g, photo: 'data:image/svg+xml;base64,AAAA' }, 'z')).not.toContain('href');
  });
});

describe('Studio 3 optical framing', () => {
  it('frames every face without cropping printable mm or the selected pocket', () => {
    for (const model of Object.keys(models)) for (const side of ['front', 'back'] as const) {
      const garment = { ...g, model, side };
      const box = frame(garment);
      for (const [x, y] of ground(garment).face.rings.flat()) {
        const p = onImage(box, { x, y });
        expect(p.x >= 0 && p.y >= 0 && p.x <= box.w && p.y <= box.h).toBe(true);
      }
    }
    const a = frame(g);
    const p = focus(a, { x: -105.45, y: 182.7, w: 100, h: 70 }, 1.4);
    expect(p.panX).toBeGreaterThan(0);
    expect(p.panY).toBeGreaterThan(0);
    expect(p.zoom).toBeGreaterThan(1);
    expect(0.5 + p.panX - 105.45 * p.zoom / a.h / 1.4).toBeCloseTo(0.5);
    expect(0.5 + p.panY + (182.7 - a.y) * p.zoom / a.h).toBeCloseTo(0.5);
    expect(dimensions(0.75, 2048)).toEqual({ width: 1536, height: 2048 });
    expect(dimensions(2, 2048)).toEqual({ width: 2048, height: 1024 });
  });
});
