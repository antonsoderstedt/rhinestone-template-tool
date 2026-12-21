import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it } from 'vitest';
import * as cutEngine4 from '../studio2/cutEngine';
import { createStudioPlanner } from '../studio2/planner';

const code = ['canvasGeometry', 'art', 'drawing']
  .map((name) => readFileSync('studio2/' + name + '.js', 'utf8'))
  .join('\n;\n');

const moved = () => ({
  id: 'A',
  name: 'Flytt',
  type: 'stroke',
  w: 20,
  h: 14,
  x: 0,
  y: 0,
  a: 0,
  ss: 'SS6',
  gap: 0.6,
  original: true,
  exact4: true,
  pts: [
    [-0.155, 0, '#ff0000'],
    [0, 0, '#0000ff'],
    [0.155, 0, '#00ff00'],
  ],
  stoneEdits20: [{ u: 0, v: 0, x: 0.5, y: 0 }],
});

function editor(o: object, radius: number) {
  const doc = { objects: [o] };
  const api = runInNewContext(code + '\n;({geometry, points, eraseAt, commitStroke})', {
    cutEngine4,
    sizes: { SS6: 2.54 },
    lib: {},
    doc,
    brush: { kind: 'eraser', radius },
    sel: [],
    visible: () => doc.objects,
    stoneColor: (_: unknown, c: string) => c,
    clearTimeout,
  });
  const erase = (x: number) => {
    const gesture = { line: [] };
    api.eraseAt(gesture, { x, y: 0 });
    api.commitStroke(gesture);
  };
  return { ...api, erase };
}

it.each([
  { x: 10, radius: 2, kept: [[-3.1, '#ff0000'], [3.1, '#00ff00']] },
  { x: -3.1, radius: 4, kept: [[10, '#0000ff'], [3.1, '#00ff00']] },
])('erases only visible hits at X $x and keeps the remaining centres and colours through SVG', ({ x, radius, kept }) => {
  const layer = moved();
  const api = editor(layer, radius);
  api.erase(x);
  const reopened = JSON.parse(JSON.stringify(layer));
  expect(api.geometry(reopened).pending20).toBe(0);
  const planner = createStudioPlanner();
  const plan = planner.prepare([reopened], api.points(reopened), planner.defaults({}), false, {});
  const svg = planner.createPage(plan, plan.pages[0], 0);
  const seen: unknown[] = [];
  planner.checkPage(plan, svg, 0, seen);
  planner.checkAll(plan, seen);
  const holes = [...svg.matchAll(/<circle\b[^>]* cx="([^"]+)"[^>]* data-stone-colour="([^"]+)"/g)];
  expect(holes.map(([, cx, color]) => [Number(cx), color])).toEqual(kept);
});

it('keeps an absent anchor pending in an older fixed layer with a neighbour within one pitch', () => {
  const layer = { ...moved(), edits: [[-0.155, 0, 4]] };
  const dots = editor(layer, 4).geometry(layer);
  expect(dots.unresolved20).toEqual(layer.stoneEdits20);
  expect(dots[0].slice(0, 3)).toEqual([3.1, 0, '#00ff00']);
});

it('keeps a conflicting move pending when erasing a different stone', () => {
  const layer = moved();
  const move = layer.stoneEdits20[0];
  move.x = 0.05;
  const api = editor(layer, 1);
  expect(api.geometry(layer).blocked20).toBe(true);
  api.erase(-3.1);
  expect(api.geometry(layer).unresolved20).toEqual([move]);
  expect(api.geometry(layer).blocked20).toBe(true);
  api.erase(3.1);
  expect(api.geometry(layer).pending20).toBe(0);
  expect(api.geometry(layer)[0].slice(0, 3)).toEqual([1, 0, '#0000ff']);
});

it('removes edits from an erased row sample while retaining the other edited sample', () => {
  const layer = {
    ...moved(),
    exact4: false,
    row4: true,
    path: [[0, 0], [0.4, 0]],
    more4: [],
    stoneEdits20: [0, 1].map((t) => ({
      u: 0.4 * t, v: 0, color: '#334455', row20: { row: 0, t, mirror: false },
    })),
  };
  const api = editor(layer, 1);
  api.erase(0);
  const dots = api.geometry(layer);
  expect(dots.pending20).toBe(0);
  expect(dots.at(-1).slice(0, 3)).toEqual([8, 0, '#334455']);
  expect(dots).toHaveLength(2);
});

it('keeps a mirrored row gap without leaving a stale edit on the opposite half', () => {
  const layer = {
    ...moved(),
    exact4: false,
    row4: true,
    reflect4: true,
    path: [[0.1, 0], [0.5, 0]],
    more4: [],
    stoneEdits20: [false, true].map((mirror) => ({
      u: mirror ? -0.3 : 0.3,
      v: 0,
      color: '#334455',
      row20: { row: 0, t: 0.5, mirror },
    })),
  };
  const api = editor(layer, 1);
  api.erase(6);
  expect(layer.stoneEdits20).toBeUndefined();
  expect(api.geometry(layer).map(([x]: number[]) => x)).toEqual([2, -2, 10, -10]);
});
