import { describe, expect, it } from 'vitest';
import { models, sizeFor } from '../studio2/wardrobe';
import { composeLook, lookLabels, lookSupports } from '../app/studio3/crystal/looks';
import {
  add,
  commit,
  createProject,
  historyOf,
  layerBase,
  moveToModel,
  parseProject,
  past,
  shape,
  type Project,
} from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

type Side = Project['garment']['side'];
function blank(model: string, size?: string, side: Side = 'back'): Project {
  return {
    ...createProject(),
    garment: { model, side, size: sizeFor(model, size), tone: models[model][4] },
    layers: [],
  };
}
function context(p: Project) {
  return { p, scene: assemble(p), id: p.layers[0]?.id ?? '' };
}
function on(p: Project, side: Side) {
  return assemble({ ...p, garment: { ...p.garment, side } });
}
const sides = ['back', 'front'] as const;

describe('Crystal · plaggförslag', () => {
  it('requires the appropriate garment, both full leg zones and a whole-garment prompt', () => {
    for (const model of ['tee', 'shorts', 'skirt', 'tote']) {
      expect(lookSupports(blank(model), 'legs')).toBe(false);
      expect(lookSupports(blank(model), 'hoodie')).toBe(false);
    }
    expect(() => composeLook(context(createProject()), 'hoodie')).toThrow(/hoodie/i);
    expect(() => composeLook(context(blank('hoodie')), 'legs')).toThrow(/byx/i);
    expect(() => composeLook(context(blank('hoodie')), 'hoodie', 5)).toThrow(/förslag/i);
    expect(() => composeLook({ ...context(createProject()), region: [] }, 'legs')).toThrow(/markering/i);
  });

  it('leaves Midnight Denim intact and snakes from the thigh past the knee down both legs', () => {
    const p = createProject(),
      original = JSON.stringify(p);
    const q = composeLook(context(p), 'legs');
    expect(q.blocked).toBeFalsy();
    expect(q.p.layers.slice(0, p.layers.length)).toEqual(p.layers);
    expect(q.p.layers.slice(p.layers.length).every((l) => l.pair && l.side === 'back')).toBe(true);
    const curve = q.scene.entries.find((e) => e.layer.id === q.id)!;
    expect(curve.layer.kind).toBe('stroke');
    expect(curve.height).toBeGreaterThan(500);
    expect(curve.width).toBeGreaterThan(55);
    const xs = curve.local.map(({ x }) => Math.sign(x));
    expect(xs.filter((x, i) => i && x !== xs[i - 1]).length).toBeGreaterThanOrEqual(3);
    const n = curve.local.length;
    expect(curve.dots).toHaveLength(2 * n);
    for (let i = 0; i < n; i++) {
      expect(curve.dots[i].x + curve.dots[n + i].x).toBeCloseTo(2 * q.scene.face.x);
      expect(curve.dots[i].y).toBe(curve.dots[n + i].y);
    }
    expect(q.scene.errors).toEqual([]);
    expect(JSON.stringify(p)).toBe(original);
    expect(parseProject(JSON.stringify(q.p))).toEqual(q.p);
    expect(past(commit(historyOf(p), q.p)).present).toBe(p);
  });

  it.each(['jeans', 'flare', 'wide', 'baggy', 'slim', 'cargo', 'jogger', 'sweat', 'jeansKids', 'joggerKids'])(
    'places five different linked paths on %s without clipping or conflicting holes',
    (model) => {
      const p = blank(model, model.endsWith('Kids') ? '98' : 'XS', 'front');
      const labels = lookLabels('legs');
      expect(lookSupports(p, 'legs')).toBe(true);
      expect(new Set(labels).size).toBe(5);
      const paths = labels.map((name, i) => {
        const q = composeLook(context(p), 'legs', i);
        expect(q.blocked, name).toBeFalsy();
        expect(q.scene.errors, name).toEqual([]);
        expect(q.p.layers.every((l) => l.side === 'front' && l.pair)).toBe(true);
        return JSON.stringify(q.p.layers.find((l) => l.id === q.id)?.rings);
      });
      expect(new Set(paths).size).toBe(5);
    }
  );

  it.each([
    ['hoodie', 'XS'],
    ['hoodie', 'M'],
    ['relaxed', 'XXL'],
    ['zip', 'XS'],
    ['zip', 'XL'],
    ['hoodieKids', '98'],
  ])('fits five complete, distinct designs on both faces of %s %s', (model, size) => {
    const p = blank(model, size, size === 'XS' ? 'front' : 'back');
    const labels = lookLabels('hoodie');
    expect(lookSupports(p, 'hoodie')).toBe(true);
    expect(new Set(labels).size).toBe(5);
    const looks = labels.map((name, i) => {
      const q = composeLook(context(p), 'hoodie', i);
      expect(q.blocked, name).toBeFalsy();
      expect(q.p.garment).toEqual(p.garment);
      expect(q.scene.entries.some((e) => e.layer.id === q.id)).toBe(true);
      expect(q.p.layers.every((l) => !l.dots && !l.locked && !l.hidden)).toBe(true);
      for (const side of sides) {
        const scene = on(q.p, side);
        expect(scene.errors, name + ' · ' + side).toEqual([]);
        expect(scene.entries.length).toBeGreaterThanOrEqual(3);
        expect(scene.entries.some((e) => e.layer.kind === 'recipe')).toBe(true);
        expect(
          scene.entries.some((e) => e.layer.pair && e.layer.x < scene.face.x - scene.face.w * 0.31)
        ).toBe(true);
      }
      return q.p;
    });
    for (const side of sides) {
      const signatures = looks.map((q) =>
        JSON.stringify(
          q.layers
            .filter((l) => l.side === side)
            .map((l) => [l.kind, l.recipe?.kind, l.x, l.y, l.width, l.pair])
        )
      );
      expect(new Set(signatures).size).toBe(5);
    }
  });

  it('keeps locks and hidden artwork, previews replacement once, and supports one-step undo', () => {
    const p = add(blank('hoodie'), [
      layerBase('shape', 'Skyddat', { x: 0, y: 653, locked: true, width: 20, rings: [shape('heart')] }),
      layerBase('shape', 'Dolt', { hidden: true, side: 'front', rings: [shape('star')] }),
      layerBase('shape', 'Ersätt', { y: 432, rings: [shape('flower')] }),
    ]);
    const original = JSON.stringify(p);
    const q = composeLook(context(p), 'hoodie');
    expect(q.blocked).toBeFalsy();
    expect(q.p.layers.slice(0, 2)).toEqual(p.layers.slice(0, 2));
    expect(q.p.layers.some((l) => l.id === p.layers[2].id)).toBe(false);
    expect(q.note).toMatch(/ersätt/i);
    expect(JSON.stringify(p)).toBe(original);
    expect(parseProject(JSON.stringify(q.p))).toEqual(q.p);
    expect(past(commit(historyOf(p), q.p)).present).toBe(p);
  });

  it('blocks a conflict on the unseen face and an automatic change to a locked fabric fill', () => {
    const hoodie = blank('hoodie');
    const design = composeLook(context(hoodie), 'hoodie');
    const duplicate = design.p.layers.find((l) => l.side === 'front')!;
    const p = add(hoodie, [{ ...duplicate, locked: true }]);
    const conflict = composeLook(context(p), 'hoodie');
    expect(conflict.scene.errors).toEqual([]);
    expect(conflict.blocked).toMatch(/fram/i);
    const base = blank('jeans');
    const fabric = layerBase('fabric', 'Låst', {
      locked: true,
      style: 'grid',
      width: 444,
      y: 514.5,
      limit: 1500,
    });
    const jeans = add(base, [fabric]);
    expect(composeLook(context(jeans), 'legs').blocked).toMatch(/låst/i);
  });

  it('leaves room between crescents and their glints on wide jeans with existing motifs', () => {
    const p = moveToModel(createProject(), blank('baggy', 'XXL').garment);
    const q = composeLook(context(p), 'legs', 2);
    expect(q.blocked).toBeFalsy();
    expect(q.scene.errors).toEqual([]);
    expect(q.p.layers.slice(0, p.layers.length)).toEqual(p.layers);
  });

  it('refuses to erase existing art or exceed the project limit to fit a new pattern', () => {
    const full = add(blank('jeans'), [
      layerBase('shape', 'Mitt motiv', { x: -120, y: 600, width: 250, rings: [shape('square')] }),
    ]);
    expect(() => composeLook(context(full), 'legs')).toThrow(/fri yta/);
    const p = add(
      blank('hoodie'),
      Array.from({ length: 159 }, () =>
        layerBase('shape', 'Dolt', { hidden: true, rings: [shape('square')] })
      )
    );
    expect(() => composeLook(context(p), 'hoodie')).toThrow(/160/);
    expect(p.layers).toHaveLength(159);
  });

  it('accepts only complete hex colours and yields repeatable projects independent of invalid input', () => {
    const ctx = context(blank('hoodie'));
    const a = composeLook(ctx, 'hoodie', 1);
    expect(composeLook(ctx, 'hoodie', 1, ['#fff', 'url(x)', '#ffffff00']).p).toEqual(a.p);
    const b = composeLook(ctx, 'hoodie', 1, ['#aa11ff', '#ffab00', '#FFFF00']);
    expect(b.p.layers.some((l) => l.color === '#aa11ff')).toBe(true);
    expect(b.scene.dots.map((d) => [d.x, d.y, d.d])).toEqual(a.scene.dots.map((d) => [d.x, d.y, d.d]));
    expect(composeLook(ctx, 'hoodie', 1).p).toEqual(a.p);
  });
});
