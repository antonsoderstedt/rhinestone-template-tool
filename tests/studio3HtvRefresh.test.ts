import { expect, it } from 'vitest';
import {
  add,
  alter,
  createProject,
  layerBase,
  shape,
  parseProject,
  commit,
  historyOf,
  past,
} from '../app/studio3/project';
import { DEFAULT_HTV_STATE, createHtvVectorLayer } from '../app/htv/HtvState';
import { buildHtvDesignEntry } from '../app/lib/workspaceVault';
import { refreshVinyl, vinylCopy, sourceWarnings } from '../app/studio3/registration/handoff';
import { registrationKit } from '../app/studio3/registration/kit';

const logo = createHtvVectorLayer({
  id: 'a',
  polylines: [{ points: shape('square').map((q) => ({ x: q.x * 10, y: q.y * 10 })), closed: true }],
  naturalWidthMm: 20,
  naturalHeightMm: 20,
  sourceKind: 'svg-upload',
});
const design = () => buildHtvDesignEntry({ ...DEFAULT_HTV_STATE, layers: [logo] });
async function fixture() {
  const d = design();
  const p = add(
    {
      ...createProject(),
      garment: { model: 'boxy', side: 'front', size: 'XL', tone: '#333333' },
      layers: [],
    },
    [layerBase('shape', 'Lokal', { width: 21, x: -145, y: 225, side: 'front', rings: [shape('round')] })],
  );
  const imported = await vinylCopy(p, d, 'full-front', 'front', 'free');
  return { d, p: alter(imported, 'l2', { x: 27, y: 242 }) };
}

it('updates only the reviewed HTV zone in place and survives undo and reopening', async () => {
  const { p, d } = await fixture();
  const before = structuredClone(p);
  const next = buildHtvDesignEntry(
    { ...DEFAULT_HTV_STATE, layers: [{ ...logo, scale: 1.5, colorId: 'white' }] },
    d,
  );
  expect(sourceWarnings(p, [next])).toHaveLength(1);
  const preview = await refreshVinyl(p, p.registration!.sources[0], next);
  expect(p).toEqual(before);
  const q = parseProject(JSON.stringify(preview));
  expect(q.layers[0]).toEqual(before.layers[0]);
  expect(q.layers[1]).toMatchObject({ id: 'l2', x: 27, y: 242 });
  expect(q.layers[1].width).toBeCloseTo(p.layers[1].width * 1.5);
  expect(sourceWarnings(q, [next])).toEqual([]);
  expect(registrationKit(q).errors).toEqual([]);
  expect(past(commit(historyOf(p), q)).present).toEqual(before);
});

it('preserves source identity on insertion, reordering and removal', async () => {
  const { p, d } = await fixture();
  const second = { ...logo, id: 'b', name: 'Ny', x: 121, colorId: 'white' };
  const larger = buildHtvDesignEntry({ ...DEFAULT_HTV_STATE, layers: [second, logo] }, d);
  const q = await refreshVinyl(p, p.registration!.sources[0], larger);
  expect(q.layers[1].id).toBe('l2');
  const r = await refreshVinyl(
    q,
    q.registration!.sources[0],
    buildHtvDesignEntry({ ...DEFAULT_HTV_STATE, layers: [second] }, larger),
  );
  expect(r.layers).toHaveLength(2);
  expect(r.layers[1].id).not.toBe('l2');
  expect(r.layers[0]).toEqual(p.layers[0]);
});
it('refuses an older, missing or locked source and reports broken local links', async () => {
  const { p, d } = await fixture();
  const s = p.registration!.sources[0];
  await expect(refreshVinyl(p, s, undefined)).rejects.toThrow(/saknas/);
  await expect(refreshVinyl(p, s, { ...d, updatedAt: new Date(0).toISOString() })).rejects.toThrow(/äldre/);
  await expect(refreshVinyl(alter(p, 'l2', { locked: true }), s, d)).rejects.toThrow(/Lås upp/);
  await expect(refreshVinyl({ ...p, layers: p.layers.slice(0, 1) }, s, d)).rejects.toThrow(/lager/);
});
