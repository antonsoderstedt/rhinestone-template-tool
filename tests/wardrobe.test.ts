import { describe, expect, it } from 'vitest';
import { drapePoints } from '../studio2/fabricSurface';
import { patternSurface } from '../studio2/patternSurface';
import * as wardrobe from '../studio2/wardrobe';
import { silhouetteFill } from '../src/lib/rhinestone-engine/allOver/silhouetteFill';
import { isStudio2Project, STUDIO2_VERSION } from '../worker/studio2Format';

const ids = Object.keys(wardrobe.models);
describe('Garment catalogue', () => {
  it('can filter the same garment library by wearer and garment family', () => {
    const results = (viewer: string, category = '') => ids.filter((id) => wardrobe.fits(id, viewer, category));
    for (const viewer of ['Barn', 'Dam', 'Herr']) {
      for (const category of ['T-shirts', 'Jeans', 'Sweats', 'Hoodies'])
        expect(results(viewer, category).length, viewer + ' ' + category).toBeGreaterThan(0);
    }
    expect(results('Herr', 'T-shirts')).toContain('tee');
    expect(results('Barn')).not.toContain('tee');
    expect(results('Accessoarer', 'Väskor')).toContain('tote');
    expect(wardrobe.sizeFor('tote', 'XS')).toBe('Standard');
    expect(wardrobe.sizeFor('teeKids', 'XS')).toBe('134');
    expect(wardrobe.sizeFor('tee', '134')).toBe('M');
    expect(wardrobe.dimensions('teeKids', '98').h).toBeLessThan(wardrobe.dimensions('teeKids', '158').h);
    expect(wardrobe.dimensions('tee', 'M')).toEqual({ w: 870, h: 742 });
  });
  it('supports all model/size/face combinations through the project validator', () => {
    for (const id of ids)
      for (const size of Object.keys(wardrobe.sizes(id)))
        for (const side of ['front', 'back']) {
          const shape = wardrobe.silhouette(id, size, side)!;
          const back = wardrobe.silhouette(id, size, 'back')!;
          expect(back.w).toBeCloseTo(shape.w);
          expect(back.h).toBeCloseTo(shape.h);
          expect(Math.max(shape.w, shape.h), id + ' ' + size).toBeLessThanOrEqual(1200);
          expect(Math.min(shape.w, shape.h)).toBeGreaterThanOrEqual(40);
          const doc = {
            model: id,
            kind: wardrobe.models[id][1],
            garmentSize: size,
            side,
            w: shape.w,
            h: shape.h,
            zone: 'free',
            objects: [],
            dx: shape.x,
            dy: shape.y,
            name: 'Design',
            bg: '#191b32',
            tone: '#401222',
          };
          const data = { version: STUDIO2_VERSION, doc, assets: {}, fav: [] };
          expect(isStudio2Project(data), id).toBe(true);
          expect(isStudio2Project({ ...data, doc: { ...doc, kind: 'accessory', model: 'tee' } })).toBe(false);
        }
    expect(wardrobe.silhouette('photo')).toBeNull();
    expect(wardrobe.silhouette('blank')).toBeNull();
  });
  it('all illustrated placements land on a real piece of fabric', () => {
    const invalid: string[] = [];
    for (const id of ids.filter((key) => !wardrobe.photographic(key)))
      for (const back of [false, true]) {
        const smallest = Object.keys(wardrobe.sizes(id))[0],
          { w, h } = wardrobe.dimensions(id, smallest),
          shape = wardrobe.silhouette(id, smallest, back ? 'back' : 'front');
        const placements = wardrobe.placements(id, back, w, h);
        expect(Object.keys(placements).length).toBeGreaterThanOrEqual(3);
        for (const [key, [, x, y, a, b]] of Object.entries(placements)) {
          for (const i of [-0.5, 0, 0.5])
            for (const j of [-0.5, 0, 0.5])
              if (!wardrobe.contains(shape, x + a * i, y + b * j, 1.8)) invalid.push(id + ' ' + key + ' ' + back);
          expect(Math.min(a, b)).toBeGreaterThan(0);
        }
      }
    expect(invalid).toEqual([]);
  });
  it('keeps entered physical measurements, preview coordinates and the fill in sync', () => {
    const m = { w: 351.3, h: 412.44 },
      face = wardrobe.silhouette('tote', 'Standard', 'front', m)!;
    expect(face.w).toBe(m.w);
    expect(face.h).toBe(m.h);
    const { w, h } = wardrobe.dimensions('tote', 'Standard', 'front', m);
    expect(w).toBeCloseTo(m.w);
    expect(h * (1 - 0.368)).toBeCloseTo(m.h);
    expect(wardrobe.silhouette('tote', 'Standard', 'front', m)).toBe(face);
    expect(wardrobe.silhouette('tote', 'Standard', 'front', { w: 1, h: 99999 })!.w).toBe(380);
    const field = silhouetteFill({ rings: face.rings, style: 'grid', diameter: 3.43, gap: 9, margin: 12 });
    expect(field.w).toBeCloseTo(m.w);
    expect(field.h).toBeCloseTo(m.h);
    expect(field.pts.every((p) => wardrobe.contains(face, p.x, p.y, 13.71))).toBe(true);
  });
  it('can pick a safe insertion point even when the centre falls in a gap', () => {
    for (const id of ['wide', 'jogger', 'zip', 'cap', 'tote', 'skirt', 'slim', 'crewKids']) {
      const shape = wardrobe.silhouette(id)!;
      const { w, h } = wardrobe.dimensions(id);
      const placements = Object.values(wardrobe.placements(id, false, w, h));
      for (const fit of [true, false]) {
        const spot = wardrobe.fitSpot(shape, 60, 40, placements, fit);
        expect(spot.w, id).toBeGreaterThanOrEqual(60);
        for (let i = -5; i <= 5; i++)
          for (let j = -5; j <= 5; j++)
            expect(wardrobe.contains(shape, spot.x + (i * spot.w) / 10, spot.y + (j * spot.h) / 10, 1.9), id).toBe(
              true
            );
      }
    }
  });
  it('respects contours, open legs, zipper and cap opening when checking whole holes', () => {
    const pants = wardrobe.silhouette('wide')!,
      tote = wardrobe.silhouette('tote');
    expect(wardrobe.contains(pants, 0, 800, 3)).toBe(false);
    expect(wardrobe.contains(pants, 134, 800, 3)).toBe(true);
    expect(wardrobe.contains(wardrobe.silhouette('zip'), 0, 600, 3)).toBe(false);
    expect(wardrobe.contains(wardrobe.silhouette('zip', 'M', 'back'), 0, 600, 3)).toBe(true);
    expect(wardrobe.contains(wardrobe.silhouette('cap', 'Standard', 'back'), 0, 100, 2)).toBe(false);
    expect(wardrobe.contains(tote, 0, 101, 2)).toBe(false);
    expect(wardrobe.contains(tote, 0, 246, 2)).toBe(true);
    expect(wardrobe.contains(tote, 0, 246, 4)).toBe(false);
  });
  it('keeps the all-over engine, placement checker and 3D surfaces aligned', () => {
    const styles = new Set<string>();
    for (const id of ids) {
      const style = wardrobe.models[id][7];
      if (styles.has(style)) continue;
      styles.add(style);
      for (const side of [1, -1] as const) {
        const { w, h } = wardrobe.dimensions(id),
          shape = wardrobe.silhouette(id, undefined, side === 1 ? 'front' : 'back')!;
        const { pts } = silhouetteFill({ rings: shape.rings, style: 'hex', diameter: 3.43, gap: 12, margin: 5 });
        expect(pts.length, id).toBeGreaterThan(0);
        expect(
          pts.every((p) => wardrobe.contains(shape, p.x, p.y, 5 + 3.43 / 2)),
          id + ' ' + side
        ).toBe(true);
        if (wardrobe.photographic(id)) continue;
        const surface = patternSurface(style, side, w, h);
        expect(surface.positions.every(Number.isFinite), id).toBe(true);
        expect(surface.uv.length / 2).toEqual(surface.positions.length / 3);
        const marks = pts.map((p) => ({ x: p.x * side, y: -p.y }));
        const hits = drapePoints(marks, [{ ...surface, face: side }], side);
        expect(hits.filter(Boolean), id + ' ' + side).toHaveLength(pts.length);
      }
    }
  });
});
