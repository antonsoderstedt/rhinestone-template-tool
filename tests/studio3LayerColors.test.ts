import { expect, it } from 'vitest';
import { materialRows } from '../app/studio3/layout/layerSelection';
import { add, createProject, crystal, holes, layerBase, shape } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';

it('uses real placed colours, separates vinyl from stones and includes mirrored copies in the count', () => {
  const d = holes.SS10;
  const gem = { x: 0, y: 0, color: crystal, d, ss: 'SS10' };
  const sample = layerBase('dots', 'Bokstäver', {
    x: -100,
    y: 200,
    width: 12 + d,
    pair: true,
    dots: [
      { ...gem, x: -6 },
      { ...gem, x: 6, color: '#ff0066' },
    ],
  });
  const p = add({ ...createProject(), layers: [] }, [
    sample,
    { ...sample, side: 'front' },
    { ...sample, hidden: true },
    {
      ...sample,
      y: 220,
      pair: false,
      locked: true,
      width: d,
      dots: [{ ...gem, color: crystal.toUpperCase() }],
    },
    layerBase('shape', 'Hjärta', {
      x: 100,
      y: 310,
      width: 45,
      material: 'vinyl',
      color: crystal,
      rings: [shape('heart')],
    }),
  ]);
  const rows = materialRows(p, assemble(p).entries);
  expect(rows).toHaveLength(3);
  const [first, , , locked, vinyl] = p.layers;
  expect(rows.find((r) => r.color === crystal && r.material === 'stone')).toMatchObject({
    count: 3,
    ids: [first.id, locked.id],
    movable: [first.id],
    sizes: ['SS10'],
  });
  expect(rows.find((r) => r.color === '#ff0066')).toMatchObject({ count: 2, ids: [first.id] });
  expect(rows.find((r) => r.material === 'vinyl')).toMatchObject({ color: crystal, ids: [vinyl.id] });
});
