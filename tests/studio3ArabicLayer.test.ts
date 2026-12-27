import { expect, it } from 'vitest';
import { makeText } from '../app/studio3/lettering';
import { add, createProject, layerBase, parseProject, type Layer } from '../app/studio3/project';
import { assemble, reduceConflicts, renderLayer, toStoneLayer, type Entry } from '../app/studio3/scene';
import { exportTrial } from '../app/studio3/export';
import { normalizeClosedPolylines } from '../src/lib/rhinestone-engine/fill/compositeShape';
import { pointInPolygon } from '../src/lib/rhinestone-engine/fill/polygonFill';

function project(layer: Layer) {
  return add(
    { ...createProject(), layers: [], garment: { model: 'boxy', size: 'XL', side: 'back', tone: '#363348' } },
    [{ ...layer, y: 240 }],
  );
}

function components(e: Entry) {
  const list = normalizeClosedPolylines(e.rings.map((points) => ({ points, closed: true }))).filter(
    (l) => !l.isHole,
  );
  const parts = list.map((l) => e.local.flatMap((p, i) => (pointInPolygon(p, l.points) ? [i] : [])));
  return { marks: parts.filter((ids) => ids.length === 1).flat(), body: parts.find((ids) => ids.length > 1)! };
}

it('retains the six protected dots after a safe erasure, save, resize and another change', async () => {
  const p = project(await makeText('حبيبي', 95));
  const e = assemble(p).entries[0];
  const { marks, body } = components(e);
  expect(marks).toHaveLength(6);
  for (const remove of [[marks[0]], marks, body, e.local.map((_, i) => i)])
    expect(() => toStoneLayer(e, new Set(remove))).toThrow(/prickar/i);
  const changed = toStoneLayer(e, new Set([body[0]]));
  expect(changed.kind).toBe('dots');
  expect(changed.dots).toHaveLength(54);
  const reopen = (layer: Layer) => parseProject(JSON.stringify({ ...p, layers: [layer] }));
  for (const patch of [{ font: undefined }, { rings: undefined }, { text: undefined }, { rings: [[]] }])
    expect(() => reopen({ ...changed, ...patch })).toThrow();
  const scaled = reopen({ ...changed, width: 120, rotation: 25, flip: true });
  const scene = assemble(scaled);
  expect(scene.errors).toEqual([]);
  const next = scene.entries[0];
  const remaining = components(next).marks;
  expect(remaining).toHaveLength(6);
  expect(() => toStoneLayer(next, new Set([remaining[0]]))).toThrow(/prickar/i);
  expect(() => exportTrial(reopen({ ...changed, limit: 2 }))).toThrow(/prickar/i);
});

it('prevents automatic conflict repair from erasing Arabic dots or a whole Arabic layer', async () => {
  const p = project(await makeText('حبيبي', 95));
  const e = assemble(p).entries[0];
  const d = e.dots[components(e).marks[0]];
  const blocker = layerBase('dots', 'Punkt', {
    width: d.d,
    x: d.x,
    y: d.y,
    dots: [{ ...d, x: 0, y: 0 }],
    locked: true,
  });
  const blocked = add(p, [blocker]);
  const original = JSON.stringify(blocked);
  expect(() => reduceConflicts(blocked)).toThrow(/prickar/i);
  expect(JSON.stringify(blocked)).toBe(original);
  expect(() => reduceConflicts(add(p, [{ ...e.layer, locked: true }]))).toThrow(/prickar/i);
  const repaired = reduceConflicts({ ...p, layers: [{ ...blocker, id: 'l2', locked: false }, e.layer] });
  expect(repaired.layers).toEqual([e.layer]);
});

it('automatically picks Tajawal for an Arabic name and preserves every dot through save and trial export', async () => {
  const layer = await makeText('حبيبي', 160);
  expect(layer).toMatchObject({ text: 'حبيبي', name: 'حبيبي', font: 'tajawal-bold', kind: 'text', width: 160 });
  const p = parseProject(JSON.stringify(project(layer)));
  const { rings, local } = renderLayer(p.layers[0]);
  const visible = normalizeClosedPolylines(rings.map((points) => ({ points, closed: true }))).filter(
    (p) => !p.isHole,
  );
  expect(visible).toHaveLength(7);
  expect(visible.every((p) => local.some((d) => pointInPolygon(d, p.points)))).toBe(true);
  expect(assemble(p).errors).toEqual([]);
  expect(local).toHaveLength(246);
  const sheets = exportTrial(p).filter((f) => f.name.includes('strass/'));
  expect(sheets.flatMap((f) => f.data.match(/<circle\b/g) ?? [])).toHaveLength(local.length);
});

it('fits curved words and mirrors vinyl only at export', async () => {
  const text = await makeText('محمد', 122, 'archivo-black', 25);
  const p = project({ ...text, material: 'vinyl' });
  const original = JSON.stringify(p);
  expect(assemble(p).errors).toEqual([]);
  expect(exportTrial(p).filter((f) => f.name.includes('vinyl/PROV-speglad-'))).toHaveLength(1);
  expect(JSON.stringify(p)).toBe(original);
});

it('keeps all parts at 95 mm and blocks export if a smaller width erases essential points', async () => {
  const large = await makeText('حبيبي', 95);
  const safe = project(large);
  expect(assemble(safe).dots).toHaveLength(55);
  expect(assemble(safe).errors).toEqual([]);
  const tiny = project({ ...large, width: 70 });
  expect(assemble(tiny).issueIds.has('l1')).toBe(true);
  expect(() => exportTrial(tiny)).toThrow(/prickar.*vinyl/i);
  expect(assemble(project({ ...large, width: 70, material: 'vinyl' })).errors).toEqual([]);
});

it('keeps Latin fonts independent and rejects supported and unsupported scripts in a single run', async () => {
  const latin = await makeText('Habibi', 160, 'archivo-black');
  expect(latin.font).toBe('archivo-black');
  expect(await makeText('Habibi', 160, 'tajawal-bold')).toEqual(latin);
  await expect(makeText('Habibi حبيبي')).rejects.toThrow(/arabiska/);
  await expect(makeText('حبيبِي')).rejects.toThrow(/vokaltecken/);
});
