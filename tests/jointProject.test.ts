import { expect, it } from 'vitest';
import { combinedLayout, emptyLayout, readLayout, stoneBox, cutVinyl } from '../app/combine/project';
import { checkedSheets } from '../studio2/combinedStones';
import { coversVinyl } from '../app/combine/garment';
import type { HtvLayer } from '../app/htv/HtvState';

const stone = stoneBox([
  { x: -14, y: 33, d: 3 },
  { x: 14, y: 55, d: 4 },
]);
const word = { w: 180, h: 42 };
it('allows only complete, static sheets with the expected total number of holes', () => {
  const sheet = { name: 'front.svg', svg: '<svg><g><circle cx="1" cy="3" r="1"/></g></svg>' };
  expect(checkedSheets([sheet, sheet], 2)).toBe(true);
  expect(checkedSheets([sheet], 2)).toBe(false);
  for (const injected of ['<path/>', '<script/>', '<g onload="1" />', '<use href="#a"/>'])
    expect(checkedSheets([{ ...sheet, svg: sheet.svg.replace('<g>', injected + '<g>') }], 1)).toBe(false);
});
it('detects a narrow notch in a garment between sampling columns', () => {
  const shape: import('../studio2/wardrobe').Face = {
    x: 50,
    y: 50,
    w: 100,
    h: 100,
    rings: [
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ],
      [
        [14, 5],
        [14.2, 5],
        [14.2, 40],
        [14, 40],
      ],
    ],
  };
  expect(coversVinyl(shape, { x: 10, y: 10, w: 80, h: 80 }, 0, 0)).toBe(false);
  expect(coversVinyl(shape, { x: 15, y: 10, w: 75, h: 80 }, 0, 0)).toBe(true);
});
it('uses outer hole edges, preserves offset and reference after storage', () => {
  expect(stone).toEqual({ x: -15.5, y: 31.5, w: 31.5, h: 25.5 });
  const layout = { ...emptyLayout(), gap: 8, x: 14.5, y: -2.5 };
  const copy = readLayout(
    JSON.parse(
      JSON.stringify({
        ...layout,
        id: 'copy',
        updatedAt: new Date().toISOString(),
        name: 'LUNA',
        photo: 'never',
      }),
    ),
  )!;
  expect(copy).not.toHaveProperty('photo');
  const result = combinedLayout(copy, word, stone);
  expect(result.overlap).toBe(false);
  expect(result.crystal.x - result.vinyl.x - word.w).toBeCloseTo(8, 9);
  expect(result.bounds.x + result.bounds.w / 2).toBeCloseTo(14.5);
  expect(result.bounds.y + result.bounds.h / 2).toBeCloseTo(-2.5);
  expect(result).toEqual(combinedLayout(layout, word, stone));
});
it('supports vertical layouts and flags an unsafe free offset', () => {
  const layout = emptyLayout();
  const below = combinedLayout({ ...layout, direction: 'below' }, word, stone);
  expect(below.crystal.y - below.vinyl.y - word.h).toBeCloseTo(8);
  expect(combinedLayout({ ...layout, direction: 'free', rx: 0, ry: 0 }, word, stone).overlap).toBe(true);
  expect(readLayout({ ...layout, gap: -1 })).toBeNull();
  expect(readLayout({ ...layout, x: Infinity })).toBeNull();
});
it('uses a readable vinyl preview and mirrors only cut data at 180 mm', async () => {
  const layer = {
    type: 'vector',
    visible: true,
    id: 'test',
    x: 15,
    y: 5,
    scale: 1,
    rotationDeg: 0,
    colorId: 'black',
    polylines: [
      {
        closed: true,
        points: [
          { x: 0, y: 0 },
          { x: 60, y: 0 },
          { x: 0, y: 15 },
        ],
      },
    ],
  } as HtvLayer;
  const v = await cutVinyl([layer], 180);
  if (layer.type !== 'vector') throw new Error('Expected vector');
  const excluded = { ...layer, id:'excluded', excludedContours:[0], x:220 };
  expect(await cutVinyl([excluded, layer], 180)).toEqual(v);
  await expect(cutVinyl([excluded], 180)).rejects.toThrow();
  expect(v.w).toBeCloseTo(180);
  expect(v.h).toBeCloseTo(45);
  expect(v.preview).not.toContain('data-mirrored');
  expect(v.files[0].svg).toContain('data-mirrored="true"');
  expect(v.files[0].svg).toContain('width="192mm"');
  expect(v.files[0].svg).toContain('scale(-3 3)');
  expect(v.files[0].svg).not.toContain('<circle');
  expect(layer.scale).toBe(1);
  const tiny = { ...layer, polylines: [{ closed:true, points:[
    {x:-0.1505, y:0}, {x:0.1505, y:0}, {x:0,y:0.301}
  ] }] };
  const file = (await cutVinyl([tiny],180)).files[0].svg;
  const dx = file.match(/M ([-.\d]+),\S+ L ([-.\d]+),/)!;
  expect((Number(dx[2])-Number(dx[1])) * Math.abs(Number(file.match(/scale\(([-.\d]+)/)![1]))).toBeCloseTo(180,5);
});
