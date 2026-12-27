import { describe, it, expect } from 'vitest';
import { models, sizeFor } from '../studio2/wardrobe';
import { ground, type Garment } from '../app/studio3/preview/ground';
import {
  fitFor,
  detailBox,
  viewSide,
  wrap,
  mapPrint,
  fromModel,
  textile,
  studioModel,
} from '../app/studio3/preview/fit';

describe('Studio 3 turntable', () => {
  it('rotates continuously through the back and across the seam in either direction', () => {
    expect(wrap(-721)).toBe(-1);
    expect(wrap(363)).toBe(3);
    expect(viewSide('front', 180)).toBe('back');
    expect(viewSide('back', -135)).toBe('front');
    expect(viewSide('back', 360)).toBe('back');
  });
  it('maps both sides of all garments back to their own print coordinates', () => {
    for (const [model, m] of Object.entries(models))
      for (const side of ['front', 'back'] as const) {
        const g: Garment = { model, size: sizeFor(model), tone: m[4], side };
        const { zones } = ground(g);
        const fit = fitFor(g);
        expect(fit.height).toBeGreaterThan(0);
        expect(textile(g)).toMatch(/^(denim|jersey|fleece|rib|canvas)$/);
        for (const [key, [, x, y]] of Object.entries(zones)) {
          const at = mapPrint({ x, y }, fit);
          const flat = fromModel(at, fit);
          expect(flat.x, key).toBeCloseTo(x, 5);
          expect(flat.y, key).toBeCloseTo(y, 5);
          if (key.startsWith('arm') && fit.real) expect(at.sleeve).toBe(true);
        }
      }
  });
  it('keeps actual garment scans separate from the cut file and custom reference photos', () => {
    const g: Garment = { model: 'hoodieKids', size: '134', side: 'back', tone: '#123456' };
    expect(studioModel(g)).toBe('hoodie');
    expect(studioModel({ ...g, model: 'boxy' })).toBe('tee');
    expect(studioModel({ ...g, model: 'tank' })).toBeUndefined();
    expect(studioModel({ ...g, photo: 'custom' })).toBeUndefined();
    const f = fitFor(g);
    expect(mapPrint({ x: ground(g).face.x, y: 250 }, f).x).toBeCloseTo(0);
    expect(mapPrint({ x: ground(g).face.x + 12, y: 250 }, f).x).toBeCloseTo(-12);
  });
});

import { createProject, moveToModel } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
describe('Garment transfer', () => {
  it.each(['tee', 'boxy', 'hoodie', 'relaxed', 'crew', 'zip'])(
    'moves pocket art onto the %s torso, away from the sleeves',
    (model) => {
      const p = createProject();
      const q = moveToModel(p, { ...p.garment, model });
      const scene = assemble(q);
      expect(scene.errors).toEqual([]);
      expect(scene.dots).toHaveLength(assemble(p).dots.length);
      expect(q.layers.map((l) => l.width)).toEqual(p.layers.map((l) => l.width));
      expect(scene.dots.every((d) => !mapPrint(d, fitFor(q.garment)).sleeve)).toBe(true);
      const restored = moveToModel(q, p.garment);
      restored.layers.forEach((l, i) => {
        expect(l.x).toBeCloseTo(p.layers[i].x);
        expect(l.y).toBeCloseTo(p.layers[i].y);
      });
    }
  );
});

describe('Offline wardrobe', () => {
  it('keeps the hoodie cuffs while excluding the next row of the photo sheet on both sides', async () => {
    const { artwork, pictureKey } = await import('../app/studio3/preview/art');
    for (const side of ['front', 'back'] as const) {
      const g = { model: 'hoodie', side, size: 'M', tone: '#191a2c' };
      const svg = artwork(g, 'hood', { [pictureKey(g)]: 'data:image/png;base64,QUJD' });
      const box = svg.match(/viewBox="([^"]+)"/)?.[1].split(' ').map(Number);
      expect(box).toBeDefined();
      const row = 25 + ((box![1] + box![3]) * 627) / ground(g).h;
      expect(row).toBeGreaterThan(599);
      expect(row).toBeLessThan(624);
    }
  });

  it('has a self-contained material on each side of every garment even without the private library', async () => {
    const { readFile } = await import('node:fs/promises');
    const { default: sharp } = await import('sharp');
    const { artwork, pictureKey } = await import('../app/studio3/preview/art');
    const seen = new Set<string>();
    for (const [model, m] of Object.entries(models))
      for (const side of ['front', 'back'] as const) {
        const garment: Garment = { model, side, size: sizeFor(model), tone: m[4] };
        const key = pictureKey(garment);
        const local = key === 'jeans' || key === 'flare' ? 'cloth-wide-' + side : key;
        const file = local.startsWith('cloth-')
          ? 'public/studio3-cloth/' + local.slice(6) + '.webp'
          : 'public/press-studio-mockups/' + local + '.png';
        if (!seen.has(file)) {
          const data = await readFile(file);
          const meta = await sharp(data).metadata();
          expect(meta.hasAlpha, file).toBe(true);
          expect(data.byteLength).toBeLessThan(4000000);
          expect(meta.width).toBeGreaterThanOrEqual(512);
          if (local.startsWith('cloth-')) expect(meta.width).toBe(1136);
          seen.add(file);
        }
        const asset = 'data:image/webp;base64,QUJD';
        const svg = artwork(garment, 'a', { [local]: asset });
        expect(svg, model).toContain('href="' + asset + '"');
        expect(svg).not.toContain('https://');
      }
  });
});

it('frames the projected sleeve rather than its flat pattern on both sides', () => {
  for (const side of ['front', 'back'] as const)
    for (const model of ['tee', 'baby', 'hoodie']) {
      const g = { model, size: 'M', side, tone: '#56374a' };
      const f = fitFor(g);
      for (const key of ['armL', 'armR']) {
        const [, x, y] = ground(g).zones[key];
        const pos = mapPrint({ x, y }, f);
        const zoom = detailBox({ x, y, w: 12, h: 15 }, g);
        expect(zoom.x).toBeCloseTo(pos.x * f.side + f.origin);
        expect(zoom.y).toBeCloseTo(-pos.y);
        expect(zoom.w).toBeGreaterThan(10);
      }
    }
});
