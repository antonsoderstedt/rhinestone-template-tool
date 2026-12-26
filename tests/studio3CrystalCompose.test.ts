import { Readable } from 'node:stream';
import { afterEach, expect, it, vi } from 'vitest';
import { marks } from '../src/lib/rhinestone-engine/studio3/composition';
import { composeDrawing, validateDrawing } from '../app/studio3/crystal/free/composeClient';
import { composeInput, kinds } from '../app/studio3/crystal/free/schema.mjs';
import { createLocalBridge } from '../scripts/local-design/bridge.mjs';
import { compose } from '../scripts/local-design/compose.mjs';
import { crystalCompose } from '../scripts/local-design/text.mjs';

const input = {
  prompt: 'Rita en blå fågel',
  context: 'Rygg, 230 mm',
  style: 'mjuka linjer',
  palette: ['#135789'],
  seed: 234,
  option: 2,
};
const points = [
  [0, 50],
  [23, 100],
  [50, 30],
  [100, 0],
];
const compact = {
  title: 'Vingar',
  palette: ['#135789', '#012345'],
  parts: [
    { kind: 'path', box: [45, 40, 60, 80], points },
    { kind: 'circle', box: [80, 20, 14, 14], ink: 1, fill: 'solid' },
  ],
};
const drawing = validateDrawing({
  title: compact.title,
  palette: compact.palette,
  parts: [
    {
      kind: 'path',
      x: 45,
      y: 40,
      w: 60,
      h: 80,
      points,
      ink: 0,
      fill: 'outline',
      tilt: 0,
      count: 1,
      turns: 5,
    },
    { kind: 'circle', x: 80, y: 20, w: 14, h: 14, ink: 1, fill: 'solid', tilt: 0, count: 1, turns: 5 },
  ],
});
const model = 'qwen3:4b';
const signal = new AbortController().signal;
const reply = (data: unknown) => ({ done: true, model, message: { content: JSON.stringify(data) } });
afterEach(() => vi.unstubAllGlobals());

it('does not use an unrelated service when this launcher does not own Ollama', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  await expect(crystalCompose(input, signal)).rejects.toMatchObject({ code: 'unavailable' });
  expect(fetch).not.toHaveBeenCalled();
});

it('shares the mark vocabulary, copies control points and rejects unsafe or incomplete drawings', () => {
  expect(kinds).toEqual(marks);
  expect(validateDrawing({ ...drawing, project: 'discard', html: 'discard' })).toEqual(drawing);
  expect(drawing.parts[0].points).not.toBe(points);
  for (const bad of [
    { x: -1 },
    { y: Infinity },
    { w: 0 },
    { h: 109 },
    { tilt: 181 },
    { count: 1.5 },
    { turns: 13 },
    { ink: 5 },
    { fill: 'code' },
    { kind: '__proto__' },
    {
      points: [
        [1, 1],
        [1, 1],
      ],
    },
    {
      points: [
        [0, 0],
        [1, 2, 3],
      ],
    },
    { points: null },
    {
      kind: 'loop',
      points: [
        [0, 0],
        [20, 30],
        [0, 0],
      ],
    },
    { points: Array(13).fill([1, 2]) },
  ]) {
    expect(() => validateDrawing({ ...drawing, parts: [{ ...drawing.parts[0], ...bad }] })).toThrow();
  }
  for (const bad of [
    { title: ' ' },
    { palette: ['url(script)'] },
    { palette: [] },
    { parts: [] },
    { parts: Array(11).fill(drawing.parts[1]) },
    { parts: [{ ...drawing.parts[1], kind: 'void' }] },
  ])
    expect(() => validateDrawing({ ...drawing, ...bad })).toThrow();
});

it('uses the previous control points for a bounded edit and only accepts complete responses', async () => {
  const local = vi.fn().mockResolvedValue(reply(compact));
  const previous = { ...drawing, layers: 'PRIVATE' };
  const request = composeInput({ ...input, previous, project: 'PRIVATE' });
  await expect(compose(local, model, request, signal)).resolves.toEqual({ drawing });
  const [endpoint, options] = local.mock.calls[0];
  expect(endpoint).toBe('chat');
  expect(options.signal).toBe(signal);
  expect(options.body).not.toContain('PRIVATE');
  const payload = JSON.parse(options.body);
  expect(payload).toMatchObject({ model, think: false, stream: false, options: { seed: input.seed } });
  expect(payload.format.additionalProperties).toBe(false);
  expect(JSON.parse(payload.messages[1].content)).toMatchObject({
    request: input.prompt,
    context: input.context,
    style: input.style,
    previous: compact,
  });
  for (const bad of [
    { ...reply(compact), done_reason: 'length' },
    { ...reply(compact), done: false },
    { ...reply(compact), model: 'other' },
    reply({ ...compact, parts: [null] }),
    reply({ ...compact, parts: [{ ...compact.parts[0], points: [] }] }),
    { ...reply(compact), message: { content: '/private/local/filename' } },
  ]) {
    local.mockResolvedValueOnce(bad);
    await expect(compose(local, model, request, signal)).rejects.toThrow(/komplett skiss/);
  }
});

it('sends only the current brief to the same origin and validates the result before preview', async () => {
  vi.stubGlobal('location', { hostname: 'localhost' });
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({ drawing }));
  vi.stubGlobal('fetch', fetch);
  await expect(composeDrawing({ ...input, ...{ project: 'PRIVATE' } }, signal)).resolves.toEqual(drawing);
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe('/_atelier/compose');
  expect(options).toMatchObject({ mode: 'same-origin', credentials: 'omit', redirect: 'error', signal });
  expect(JSON.parse(options.body)).toEqual(input);
  fetch.mockResolvedValueOnce(Response.json({ drawing: { ...drawing, parts: [] } }));
  await expect(composeDrawing(input, signal)).rejects.toThrow();
  await expect(composeDrawing(input, AbortSignal.abort())).rejects.toMatchObject({ name: 'AbortError' });
  vi.stubGlobal('location', { hostname: 'example.org' });
  await expect(composeDrawing(input, signal)).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('fits new shapes into the panel, preserves previous placements and rejects invalid raw bounds', async () => {
  const panel = (x: number) => ({
    ...compact,
    parts: [{ ...compact.parts[0], box: [x, 95, 80, 72] }],
  });
  const local = vi.fn().mockResolvedValue(reply(panel(0)));
  const result = await compose(local, model, input, signal);
  expect(result.drawing.parts[0]).toMatchObject({ x: 40, y: 64, points });
  const previous = { ...drawing, parts: [{ ...drawing.parts[0], x: 0, y: 95, w: 80, h: 72 }] };
  const edit = await compose(local, model, { ...input, previous }, signal);
  expect(edit.drawing.parts[0]).toEqual(previous.parts[0]);
  local.mockResolvedValueOnce(reply(panel(-1)));
  await expect(compose(local, model, input, signal)).rejects.toThrow();
});

function bridge(port = 3033) {
  const crystalCompose = vi.fn().mockResolvedValue({ drawing });
  const handler = createLocalBridge({
    port,
    imageRoot: '',
    imageStatus: vi.fn(),
    textStatus: vi.fn(),
    interpret: vi.fn(),
    generateImage: vi.fn(),
    crystalCompose,
  });
  const send = async (body: object, headers = {}, disconnect?: AbortSignal) => {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
      method: 'POST',
      url: '/_atelier/compose',
      headers: {
        host: 'localhost:' + port,
        origin: 'http://localhost:' + port,
        'x-studio-local': '1',
        'content-type': 'application/json',
        ...headers,
      },
    });
    let data;
    const res = Object.assign(new Readable({ read() {} }), {
      statusCode: 0,
      setHeader() {},
      end(s: string) {
        data = JSON.parse(s);
      },
    });
    disconnect?.addEventListener('abort', () => res.destroy(), { once: true });
    await handler(req, res);
    return { status: res.statusCode, data };
  };
  return { crystalCompose, send };
}

it('requires private Studio 3, caps the request and rebuilds the allowed inputs', async () => {
  const { send, crystalCompose } = bridge();
  expect((await bridge(3031).send(input)).status).toBe(404);
  expect((await send(input, { origin: 'https://example.com' })).status).toBe(403);
  expect((await send(input, { 'x-studio-local': '' })).status).toBe(403);
  expect((await send({ ...input, prompt: 'a'.repeat(16384) })).status).toBe(413);
  for (const bad of [
    { option: 0 },
    { option: 6 },
    { seed: 2 ** 32 },
    { seed: -1 },
    { seed: 1.1 },
    { prompt: ' ' },
    { prompt: 'a'.repeat(601) },
    { style: 'a'.repeat(301) },
    { context: 'a'.repeat(1501) },
    { palette: ['invalid'] },
    { palette: Array(6).fill('#ababab') },
    { previous: { parts: [] } },
  ])
    expect((await send({ ...input, ...bad })).status).toBe(400);
  expect(crystalCompose).not.toHaveBeenCalled();
  const result = await send({ ...input, model: 'other', reference: 'secret', project: 'secret' });
  expect(result).toEqual({ status: 200, data: { drawing } });
  expect(crystalCompose).toHaveBeenCalledWith(input, expect.any(AbortSignal));
});

it('releases the only model slot on cancellation and hides raw errors', async () => {
  const { send, crystalCompose } = bridge();
  const disconnect = new AbortController();
  crystalCompose.mockImplementationOnce(
    (_body, abort) => new Promise((_, reject) => abort.addEventListener('abort', () => reject(abort.reason)))
  );
  const pending = send(input, {}, disconnect.signal);
  await vi.waitFor(() => expect(crystalCompose).toHaveBeenCalledOnce());
  expect((await send(input)).status).toBe(409);
  disconnect.abort();
  expect((await pending).status).toBe(0);
  crystalCompose.mockRejectedValueOnce(Error('/private/local/file'));
  const error = await send(input);
  expect(error.status).toBe(503);
  expect(JSON.stringify(error)).not.toContain('/private');
  expect((await send(input)).status).toBe(200);
});

it('freehand limits the drawing grammar to new coordinates and rejects shape shortcuts', async () => {
  const local = vi.fn().mockResolvedValue(reply({ ...compact, parts: [compact.parts[0]] }));
  const request = composeInput({ ...input, freehand: true });
  expect(request?.freehand).toBe(true);
  await expect(compose(local, model, request, signal)).resolves.toMatchObject({
    drawing: { parts: [{ kind: 'path', points }] },
  });
  const schema = JSON.parse(local.mock.calls[0][1].body).format.properties.parts.items;
  expect(schema.properties.kind.enum).toEqual(['path', 'loop']);
  expect(schema.required).toContain('points');
  local.mockResolvedValueOnce(reply(compact));
  await expect(compose(local, model, request, signal)).rejects.toThrow(/komplett skiss/);
});
