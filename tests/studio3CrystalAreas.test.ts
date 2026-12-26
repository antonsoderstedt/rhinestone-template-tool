import { describe, expect, it } from 'vitest';
import { contains, models, sizeFor, sizes } from '../studio2/wardrobe';
import { add, createProject, layerBase, matrixPoint, type Project } from '../app/studio3/project';
import { ground, type Garment } from '../app/studio3/preview/ground';
import { protectedAreas, protects } from '../app/studio3/preview/mask';
import { assemble } from '../app/studio3/scene';
import type { Context } from '../app/studio3/crystal/propose';
import { resolveAreas, type AreaIntent, type Target } from '../app/studio3/crystal/free/areas';

function context(
  model: string,
  side: Garment['side'] = 'front',
  size = sizeFor(model),
  patch: Partial<Garment> = {}
): Context {
  const p: Project = {
    ...createProject(),
    garment: { model, side, size, tone: models[model][4], ...patch },
    layers: [],
  };
  return { p, id: '', scene: assemble(p) };
}
const choose = (ctx: Context, target: Target, options: Partial<AreaIntent> = {}) =>
  resolveAreas(ctx, { target, hand: 'both', ...options });
const guard = { seams: true, pockets: true, mm: 8 };

describe('Crystal drawings on the current side', () => {
  it('finds a usable default for every size and face, independent of selection and the previous zone', () => {
    for (const model of Object.keys(models))
      for (const size of Object.keys(sizes(model)))
        for (const side of ['front', 'back'] as const) {
          const ctx = context(model, side, size);
          const areas = choose({ ...ctx, zone: 'free' }, 'auto');
          expect(areas.length).toBeGreaterThan(0);
          for (const a of areas) {
            expect(a.accepts({ x: a.x, y: a.y, d: 3.5 }), [model, size, side, a.key].join('/')).toBe(true);
            expect(a.accepts({ x: a.x + a.w / 2 - 1, y: a.y, d: 3.5 })).toBe(false);
          }
        }
  });

  it('uses independent panels on both legs, shorts and a zip front, with screen-left first', () => {
    for (const id of ['jeans', 'shortsKids', 'cargo', 'zip']) {
      const ctx = context(id);
      const both = choose(ctx, 'auto');
      expect(both.map((a) => a.hand)).toEqual(['left', 'right']);
      expect(both[0].x).toBeLessThan(ctx.scene.face.x);
      expect(both[1].x).toBeGreaterThan(ctx.scene.face.x);
      expect(choose(ctx, id === 'zip' ? 'chest' : 'legs', { hand: 'right' }).map((a) => a.key)).toEqual([
        both[1].key,
      ]);
    }
    const back = context('hoodie', 'back');
    expect(choose(back, 'chest')[0].x).toBeCloseTo(back.scene.face.x);
    expect(choose(back, 'chest', { hand: 'left' })[0].x).toBeLessThan(back.scene.face.x);
  });

  it('keeps exact zone choices and does not silently relocate unsupported requests', () => {
    const ctx = context('jeans', 'back');
    const [a] = choose({ ...ctx, zone: 'pR' }, 'zone');
    expect(a).toMatchObject({ key: 'pR', hand: 'right', x: ground(ctx.p.garment).zones.pR[1] });
    expect(choose(ctx, 'pocket').map((b) => b.key)).toEqual(['pL', 'pR']);
    expect(choose(context('hoodie'), 'pocket')[0].key).toBe('pouch');
    expect(choose(context('zip'), 'pocket')).toHaveLength(2);
    expect(() => choose(ctx, 'zone')).toThrow();
    expect(() => choose({ ...ctx, zone: '__proto__' }, 'zone')).toThrow();
    expect(() => choose(context('skirt'), 'legs')).toThrow();
    expect(() => choose(context('tank'), 'sleeves')).toThrow();
    expect(() => choose(context('tote'), 'pocket')).toThrow();
  });

  it('keeps cutouts, guard distances, custom photos and full hole radii in whole-face areas', () => {
    const ctx = context('jeans', 'back');
    const [a] = choose(ctx, 'all', { guard });
    const mask = protectedAreas(ctx.p.garment, guard);
    for (let x = -220; x <= 220; x += 10)
      for (let y = 40; y < 960; y += 41) {
        const p = { x, y, d: 4 };
        expect(a.accepts(p)).toBe(contains(ctx.scene.face, x, y, 2) && !protects(mask, p));
      }
    const [cap] = choose(context('cap', 'back'), 'all');
    expect(cap.accepts({ x: 0, y: 100, d: 3 })).toBe(false);
    const [zip] = choose(context('zip'), 'all');
    expect(zip.accepts({ x: 14, y: 420, d: 4 })).toBe(false);
    const shot = context('tee', 'front', 'M', {
      photos: {
        front: {
          w: 400,
          h: 610,
          src: 'data:image/webp;base64,UklGRg==',
          aspect: 0.7,
          points: [
            [0, 0],
            [1, 0],
            [1, 1],
            [0.5, 1],
          ],
        },
      },
    });
    const [custom] = choose(shot, 'all');
    expect(custom).toMatchObject({ w: 400, h: 610 });
    expect(custom.accepts({ x: -175, y: custom.y + 260, d: 3 })).toBe(false);
    expect(custom.accepts({ x: 175, y: custom.y + 260, d: 3 })).toBe(true);
  });

  it('follows the tapered outside of each leg, including on a measured model', () => {
    const ctx = context('flare', 'back', 'M', { measurement: { w: 478, h: 990 } });
    const areas = choose(ctx, 'seam', { guard });
    expect(areas.map((a) => a.hand)).toEqual(['left', 'right']);
    for (const a of areas) {
      const line = a.guide!;
      expect(line.length).toBeGreaterThan(5);
      expect(line.at(-1)!.y - line[0].y).toBeGreaterThan(600);
      expect(Math.max(...line.map((p) => p.x)) - Math.min(...line.map((p) => p.x))).toBeGreaterThan(45);
      expect(line.every((p, i) => !i || p.y > line[i - 1].y)).toBe(true);
      expect(line.every((p) => a.accepts({ ...p, d: 4 }))).toBe(true);
      expect(a.accepts({ x: a.hand === 'left' ? -90 : 90, y: line.at(-1)!.y, d: 4 })).toBe(false);
    }
  });

  it('clips against a concave lasso, not just its bounding box, on an empty garment', () => {
    const region = [
      { x: -90, y: 200 },
      { x: 90, y: 200 },
      { x: 90, y: 355 },
      { x: 0, y: 355 },
      { x: 0, y: 280 },
      { x: -90, y: 280 },
    ];
    const ctx = { ...context('tee'), region };
    for (const a of [choose(ctx, 'lasso')[0], choose(context('tee'), 'lasso', { trace: region })[0]]) {
      expect(a.accepts({ x: -40, y: 320, d: 4 })).toBe(false);
      expect(a.accepts({ x: 1, y: 320, d: 4 })).toBe(false);
      expect(a.accepts({ x: 4, y: 320, d: 4 })).toBe(true);
      expect(a.accepts({ x: 1, y: 279, d: 4 })).toBe(false);
    }
    expect(() => choose(context('tee'), 'lasso')).toThrow();
    expect(() => choose(ctx, 'lasso', { trace: region.slice(0, 2) })).toThrow();
  });

  it('preserves a transformed freehand guide or an explicit trace and leaves the project untouched', () => {
    const trace = [
      { x: 0, y: 195 },
      { x: 38, y: 278 },
      { x: 5, y: 350 },
    ];
    const ctx = context('tee');
    expect(choose(ctx, 'sketch', { trace })[0].guide).toEqual(trace);
    const p = add(ctx.p, [
      layerBase('stroke', 'Penseldrag', {
        side: 'front',
        style: 'raw',
        width: 95,
        x: -36,
        y: 303,
        rotation: 48,
        flip: true,
        rings: [trace],
      }),
    ]);
    const scene = assemble(p),
      id = p.layers[0].id;
    const before = JSON.stringify(p);
    const [a] = choose({ p, id, scene }, 'sketch');
    expect(a.guide).toEqual(scene.entries[0].rings[0].map((point) => matrixPoint(p.layers[0], point)));
    expect(JSON.stringify(p)).toBe(before);
    expect(() => choose(ctx, 'sketch')).toThrow();
    expect(() => choose(ctx, 'sketch', { trace: [trace[0], trace[0]] })).toThrow();
  });
});

describe('Guides and guarded areas', () => {
  it('follows actual side edges on every model and keeps the cut on fabric', () => {
    for (const model of Object.keys(models))
      for (const side of ['front', 'back'] as const) {
        const ctx = context(model, side, Object.keys(sizes(model))[0]);
        for (const a of choose(ctx, 'seam', { guard })) {
          expect(
            a.guide!.every((p) => a.accepts({ ...p, d: 4.5 })),
            model + side
          ).toBe(true);
          expect(a.guide!.every((p) => p.x < ctx.scene.face.x === (a.hand === 'left'))).toBe(true);
        }
      }
  });

  it('resolves sleeves, necklines and hems across tops without bridging the zip front', () => {
    for (const [model, [, kind]] of Object.entries(models)) {
      if (kind !== 'tee' && kind !== 'hoodie') continue;
      for (const side of ['front', 'back'] as const) {
        const ctx = context(model, side);
        const neck = choose(ctx, 'neck', { guard });
        const hem = choose(ctx, 'hem', { guard });
        for (const band of [...neck, ...hem]) {
          const sample = band.guide ?? [{ x: band.x, y: band.y }];
          expect(
            sample.some((p) => band.accepts({ ...p, d: 3 })),
            model + side + band.key
          ).toBe(true);
        }
        if (model === 'zip' && side === 'front') {
          expect(neck).toHaveLength(2);
          expect(hem).toHaveLength(2);
        }
        if (!ground(ctx.p.garment).zones.armL) continue;
        const arms = choose(ctx, 'sleeves', { guard });
        expect(arms.map((a) => a.hand)).toEqual(['left', 'right']);
        expect(arms[0].x).toBeLessThan(ctx.scene.face.x);
        expect(arms[1].x).toBeGreaterThan(ctx.scene.face.x);
        for (const arm of arms) {
          expect(arm.accepts({ x: arm.x, y: arm.y, d: 3 }), model + side).toBe(true);
          if (arm.guide) expect(arm.guide.at(-1)!.y).toBeGreaterThan(arm.guide[0].y);
        }
      }
    }
  });

  it('refuses non-finite data, degenerate traces and invalid guard settings', () => {
    const ctx = context('hoodie', 'back');
    expect(() =>
      choose(ctx, 'lasso', {
        trace: [
          { x: 1, y: 2 },
          { x: 2, y: 4 },
          { x: 3, y: 6 },
        ],
      })
    ).toThrow();
    expect(() =>
      choose(ctx, 'sketch', {
        trace: [
          { x: 1, y: 2 },
          { x: NaN, y: 4 },
        ],
      })
    ).toThrow();
    expect(() => choose(ctx, 'all', { guard: { ...guard, mm: -1 } })).toThrow();
    const [a] = choose(ctx, 'all');
    expect(a.accepts({ x: a.x, y: a.y, d: -1 })).toBe(false);
    expect(a.accepts({ x: NaN, y: a.y, d: 3 })).toBe(false);
  });
});
