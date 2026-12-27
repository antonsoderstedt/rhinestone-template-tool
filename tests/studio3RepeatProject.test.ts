import { expect, it } from 'vitest';
import { defaultRepeat } from '../src/lib/rhinestone-engine/studio3/repeat';
import { assemble } from '../app/studio3/scene';
import { productionPlan } from '../app/studio3/export';
import {
  add,
  alter,
  checkEditableProject,
  createProject,
  layerBase,
  parseProject,
  type Project,
} from '../app/studio3/project';
import { captureMaster, detachSlot, previewRepeat, previewSpacing } from '../app/studio3/repeat/model';
import { needsCopy, stoneChange } from '../app/studio3/layout/stoneEdit';

const empty: Project = {
  ...createProject(),
  garment: { model: 'boxy', size: 'XL', tone: '#ffffff', side: 'back' },
  layers: [],
};
const origin = { x: 0, y: 250 };
const seed = defaultRepeat();
const plan = () => previewRepeat(empty, seed, origin);
it('round trips a linked V, straightens it and bends it again', () => {
  const { p, id, scene, blocked } = plan();
  expect(blocked).toBeUndefined();
  checkEditableProject(p);
  const opened = parseProject(JSON.stringify(p));
  const straight = previewRepeat(opened, { ...opened.layers[0].repeat!, route: 'line' }, origin, id);
  expect(straight.blocked).toBeUndefined();
  expect(straight.scene.dots).not.toEqual(scene.dots);
  const again = previewRepeat(straight.p, { ...straight.p.layers[0].repeat!, route: 'neck' }, origin, id);
  expect(again.scene.dots).toEqual(scene.dots);
  const files = productionPlan(again.p);
  expect(files.errors).toEqual([]);
  expect(
    files.files
      .filter((f) => f.name.includes('/strass/'))
      .reduce((n, f) => n + (f.data.match(/<circle\b/g)?.length ?? 0), 0),
  ).toBe(35);
  expect(() =>
    parseProject(JSON.stringify({ ...p, layers: [{ ...p.layers[0], repeat: { ...seed, guide: null } }] })),
  ).toThrow();
});
it('reads multiple visible layers in physical space and keeps originals intact', () => {
  const make = (x: number, color: string) =>
    layerBase('dots', 'Prick', { x, y: 120, width: 2.54, dots: [{ x: 0, y: 0, ss: 'SS6', d: 2.54, color }] });
  const p = add(empty, [make(-3, '#00ff00'), make(3, '#ff0000')]);
  const group = captureMaster(p, ['l1', 'l2']);
  expect(group.map((d) => d.x)).toEqual([-3, 3]);
  expect(group.map((d) => d.color)).toEqual(['#00ff00', '#ff0000']);
  const next = previewRepeat(p, { ...seed, master: group }, origin);
  expect(next.scene.dots).toHaveLength(16);
  expect(next.p.layers.slice(0, 2)).toEqual(p.layers);
  expect(() => captureMaster(alter(p, 'l2', { hidden: true }), ['l1', 'l2'])).toThrow();
});
it('detaches a selected transformed copy without moving neighbouring stones, remains independent after editing', () => {
  const { p, id } = plan();
  const rotated = alter(p, id, { rotation: 27, flip: true });
  const coords = (project: Project) =>
    assemble(project)
      .dots.map((d) => [d.x.toFixed(4), d.y.toFixed(4)].join(','))
      .sort();
  const next = detachSlot(rotated, id, 0);
  expect(next.blocked).toBeUndefined();
  expect(coords(next.p)).toEqual(coords(rotated));
  expect(next.p.layers[0].repeat?.detached).toEqual([0]);
  expect(next.p.layers[1].repeat).toBeUndefined();
  const source = next.p.layers[0];
  const changed = previewRepeat(
    next.p,
    { ...source.repeat!, master: seed.master.map((p) => ({ ...p, color: '#cc00ff' })) },
    source,
    id,
  );
  expect(changed.p.layers[1]).toEqual(next.p.layers[1]);
  expect(changed.scene.dots.filter((d) => d.color === '#cc00ff')).toHaveLength(30);
  const edited = alter(p, id, { width: p.layers[0].width * 1.1 });
  expect(() => detachSlot(edited, id, 0)).toThrow();
});
it('protects recipes when editing stones, respects locks, and carries the before/after comparison', () => {
  const original = plan();
  expect(needsCopy(original.scene.entries[0])).toBe(true);
  const edit = stoneChange(original.p, original.scene, original.id, new Set([0]), { color: '#009933' });
  expect(edit.p.layers[0].hidden).toBe(true);
  expect(edit.p.layers[0].repeat).toEqual(seed);
  expect(edit.p.layers[1].repeat).toBeUndefined();
  const locked = alter(original.p, original.id, { locked: true });
  expect(() => detachSlot(locked, original.id, 1)).toThrow();
  expect(() => previewRepeat(locked, seed, origin, original.id)).toThrow();
  const input = add(empty, [
    layerBase('dots', 'Rad', {
      ...origin,
      width: 64.54,
      dots: Array.from({ length: 21 }, (_, i) => ({
        x: 3.1 * (i - 10),
        y: 0,
        ss: 'SS6',
        d: 2.54,
        color: '#ffffff',
      })),
    }),
  ]);
  const before = structuredClone(input);
  const review = previewSpacing(input, 'l1', 'SS10');
  expect(review.bad).toHaveLength(21);
  expect(review.scene.errors).toEqual([]);
  expect(input).toEqual(before);
  expect(review.p.layers.find((l) => l.id === review.id)?.width).toBeGreaterThan(64.54);
});
it('never accepts an internal conflict or a conflict with an existing layer', () => {
  expect(previewRepeat(empty, { ...seed, width: 20, height: 4 }, origin).blocked).toBeTruthy();
  expect(previewRepeat(plan().p, seed, origin).blocked).toBeTruthy();
});
it('can align either end of a rotated row to an exact pocket anchor', () => {
  const source = previewRepeat(empty, { ...seed, route: 'line' }, origin);
  const rotated = alter(source.p, source.id, { rotation: 24, flip: true });
  for (const anchor of ['first', 'last'] as const) {
    const p = previewRepeat(
      rotated,
      { ...seed, route: 'line', count: 3, width: 90 },
      origin,
      source.id,
      undefined,
      anchor,
    );
    const chosen = p.scene.dots[anchor === 'first' ? 0 : 2 * seed.master.length];
    expect(chosen.x).toBeCloseTo(origin.x);
    expect(chosen.y).toBeCloseTo(origin.y);
  }
});
it('keeps a neck label on a resized copy and a released motif', () => {
  const { p, id } = plan();
  const source = alter(p, id, { neckLabel: true });
  const review = previewSpacing(source, id, 'SS8');
  expect(review.p.layers.find((layer) => layer.id === review.id)?.neckLabel).toBe(true);
  const released = detachSlot(source, id, 0);
  expect(released.p.layers.every((layer) => layer.neckLabel)).toBe(true);
});
