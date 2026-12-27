import { it, expect, vi } from 'vitest';
import { Readable } from 'node:stream';
import { analyse, visionModel, visionInput, visionResult } from '../scripts/local-design/vision.mjs';
import { createLocalBridge } from '../scripts/local-design/bridge.mjs';

const header = Buffer.alloc(32);
header.write('89504e470d0a1a0a', 'hex');
header.write('IHDR', 12);
header.writeUInt32BE(512, 16);
header.writeUInt32BE(512, 20);
const input = {
  mode: 'canvas',
  reference: 'data:image/png;base64,' + header.toString('base64'),
  choices: ['silver', 'fade'],
  prompt: 'Granska',
  project: 'SECRET',
};
const result = {
  observation: 'vit',
  advice: 'guld',
  style: 'metallic',
  palette: ['#aa7700', 'https://invalid.invalid'],
  picks: [-1, 2, 2, 20],
  source: 'discarded',
};
it('requires local origin, bounded rendered image and isolated port and strips metadata', async () => {
  const vision = vi.fn().mockResolvedValue({ analysis: result });
  async function send(body: object, port = 3033, origin = 'http://localhost:' + port) {
    const bridge = createLocalBridge({
      port,
      imageRoot: '',
      textStatus: vi.fn(),
      imageStatus: vi.fn(),
      interpret: vi.fn(),
      generateImage: vi.fn(),
      crystalVision: vision,
    });
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
      method: 'POST',
      url: '/_atelier/vision',
      headers: {
        host: 'localhost:' + port,
        origin,
        'x-studio-local': '1',
        'content-type': 'application/json',
      },
    });
    const res = Object.assign(new Readable({ read() {} }), { statusCode: 0, setHeader() {}, end() {} });
    await bridge(req, res);
    return res.statusCode;
  }
  expect(await send(input, 3031)).toBe(404);
  expect(await send(input, 3033, 'https://example.com')).toBe(403);
  expect(await send({ ...input, mode: 'delete' })).toBe(400);
  expect(await send({ ...input, reference: 'file:///something.png' })).toBe(400);
  expect(await send({ ...input, choices: ['Z'.repeat(121)] })).toBe(400);
  expect(vision).not.toHaveBeenCalled();
  expect(await send(input)).toBe(200);
  expect(vision.mock.calls[0][0]).toEqual({
    mode: 'canvas',
    reference: input.reference,
    choices: input.choices,
    prompt: input.prompt,
    context: '',
  });
});
it('sends an image and no project to the pinned model and keeps only index picks', async () => {
  const invoke = vi
    .fn()
    .mockResolvedValue({ done: true, model: visionModel, message: { content: JSON.stringify(result) } });
  const request = visionInput(input)!;
  const { analysis } = await analyse(invoke, request, new AbortController().signal);
  const [endpoint, opts] = invoke.mock.calls[0];
  expect(endpoint).toBe('chat');
  expect(opts.body).not.toContain('SECRET');
  const { messages } = JSON.parse(opts.body);
  expect(messages.find((m: { role: string }) => m.role === 'user').images).toEqual([
    input.reference.slice(22),
  ]);
  expect(messages.at(-1)).toEqual({ role: 'assistant', content: '<think>\n\n</think>\n\n' });
  invoke.mockResolvedValueOnce({
    done: true,
    done_reason: 'length',
    model: visionModel,
    message: { content: JSON.stringify(result) },
  });
  await expect(analyse(invoke, request, new AbortController().signal)).rejects.toThrow(/bildförslaget/);
  expect(analysis).toEqual({
    observation: 'vit',
    advice: 'guld',
    words: 'metallic',
    palette: ['#aa7700'],
    picks: [2],
  });
  expect(visionResult(request, { ...result, advice: 'Picks 1: Stjärnfall passar jeans.' }).advice).toBe(
    'Stjärnfall passar jeans.'
  );
  expect(() => visionResult(request, {})).toThrow();
  expect(
    visionResult(
      { mode: 'eyes' },
      {
        eyes: [
          { x: 340, y: 450, w: 90, h: 60 },
          { x: 2000, y: 400, w: 2, h: 10 },
        ],
      }
    )
  ).toEqual({ eyes: [{ x: 0.34, y: 0.45, rx: 0.045, ry: 0.03 }] });
});
