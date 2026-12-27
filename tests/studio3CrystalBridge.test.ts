import { it, expect, vi } from 'vitest';
import { Readable } from 'node:stream';
import { createLocalBridge } from '../scripts/local-design/bridge.mjs';
import { applyIdeas } from '../app/studio3/apply';
import { assemble } from '../app/studio3/scene';
import { createProject, holes, layerBase, add } from '../app/studio3/project';

it('accepts bounded Crystal requests only at the local prototype and passes no extra document data', async () => {
  const intent = vi.fn(async () => ({ intent: 'airy' }));
  async function send(port: number, prompt: string, kind = 'shape', origin = 'http://localhost:' + port) {
    const handler = createLocalBridge({
      port,
      imageRoot: '',
      imageStatus: vi.fn(),
      textStatus: vi.fn(),
      interpret: vi.fn(),
      generateImage: vi.fn(),
      crystalIntent: intent,
    });
    const body = { prompt, kind, project: { name: 'not sent' }, user: 'not sent' };
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
      method: 'POST',
      url: '/_atelier/crystal',
      headers: {
        origin,
        host: 'localhost:' + port,
        'x-studio-local': '1',
        'content-type': 'application/json',
      },
    });
    let result;
    const res = Object.assign(new Readable({ read() {} }), {
      statusCode: 0,
      setHeader() {},
      end(s: string) {
        result = JSON.parse(s);
      },
    });
    await handler(req, res);
    return [res.statusCode, result];
  }
  expect((await send(3031, 'luft'))[0]).toBe(404);
  expect((await send(3033, 'luft', 'shape', 'https://example.org'))[0]).toBe(403);
  expect((await send(3033, 'a'.repeat(601)))[0]).toBe(400);
  expect((await send(3033, 'tätare', 'unknown'))[0]).toBe(400);
  expect(intent).not.toHaveBeenCalled();
  expect(await send(3033, 'mer luft')).toEqual([200, { intent: 'airy' }]);
  expect(intent).toHaveBeenCalledWith({ prompt: 'mer luft' }, expect.any(AbortSignal));
});

it('does not reflow a locked all-over design or insert more layers than a project can reopen', async () => {
  const original = {
    ...createProject(),
    garment: { model: 'boxy', tone: '#111111', side: 'back' as const, size: 'XL' },
    layers: [],
  };
  const fabric = layerBase('fabric', 'Låst tyg', {
    locked: true,
    side: 'back',
    style: 'infill',
    ss: 'SS10',
    extra: 4,
    limit: 2000,
  });
  const p = add(original, [fabric]);
  const dots = Array.from({ length: 121 }, (_, i) => ({
    x: (i % 11) * 4,
    y: Math.floor(i / 11) * 4,
    d: holes.SS6,
    ss: 'SS6',
    color: '#ffffff',
  }));
  const a = { name: 'A', dots },
    b = { name: 'B', dots: dots.slice(0, -10) };
  const pair = [{ ...a, pairLayout: 'row' as const }, b];
  for (const items of [[a], pair]) {
    await expect(applyIdeas(p, items)).rejects.toThrow(/låst heltäckande/);
    await expect(
      applyIdeas(
        add(
          original,
          Array.from({ length: 160 }, () => ({ ...fabric, hidden: true }))
        ),
        items
      )
    ).rejects.toThrow(/160 lager/);
  }
  const many = layerBase('dots', 'Tidigare motiv', {
    side: 'back',
    hidden: true,
    dots: Array.from({ length: 39960 }, (_, i) => dots[i % dots.length]),
  });
  const existing = add(original, [many, many, many, many]);
  await expect(applyIdeas(existing, [a])).resolves.toHaveProperty('layers.length', 5);
  await expect(applyIdeas(existing, pair)).rejects.toThrow(/spara/);
  expect(p.layers).toHaveLength(1);
});

it('places two unequal references as independent layers, with 10 mm between the actual edges', async () => {
  const original = {
    ...createProject(),
    garment: { model: 'boxy', tone: '#111111', side: 'back' as const, size: 'XL' },
    layers: [],
  };
  const point = { x: 0, y: 0, ss: 'SS6', d: holes.SS6, color: '#ffcc00' };
  for (const pairLayout of ['row', 'stack'] as const) {
    const a = { name: 'A', dots: [point, { ...point, x: 20, y: 12 }], pairLayout };
    const b = { name: 'B', dots: [point, { ...point, x: 8, y: 15 }] };
    const check = assemble(await applyIdeas(original, [a, b], undefined, 'mid'));
    expect(check.errors).toEqual([]);
    const [u, v] = check.entries;
    expect(u.layer.pair || v.layer.pair).toBe(false);
    const distance =
      pairLayout === 'row'
        ? v.layer.x - u.layer.x - (u.width + v.width) / 2
        : v.layer.y - u.layer.y - (u.height + v.height) / 2;
    expect(distance).toBeCloseTo(10, 6);
    await expect(applyIdeas(original, [a])).rejects.toThrow();
    await expect(applyIdeas(original, [a, b], u.layer)).rejects.toThrow();
    expect(original.layers).toEqual([]);
  }
});
