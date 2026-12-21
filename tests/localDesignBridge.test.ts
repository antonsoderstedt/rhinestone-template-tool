import { describe, expect, it, vi } from 'vitest';
import { Readable } from 'node:stream';
import { createLocalBridge } from '../scripts/local-design/bridge.mjs';
import { interpret as plan } from '../scripts/local-design/text.mjs';
import { ModelError } from '../scripts/local-design/errors.mjs';

function local() {
  const interpret = vi.fn(async ({ recipe }) => ({ recipe, imagePrompt: 'a rose' }));
  const generateImage = vi.fn(async () => 'data:image/png;base64,abc');
  const handler = createLocalBridge({
    port: 3031,
    imageRoot: '/test',
    textStatus: async () => true,
    imageStatus: async () => true,
    interpret,
    generateImage,
  });
  const call = async (path: string, body?: unknown, extra = {}, disconnect?: AbortSignal) => {
    const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
      url: '/_atelier/' + path,
      method: body ? 'POST' : 'GET',
      headers: {
        host: 'localhost:3031',
        origin: 'http://localhost:3031',
        'content-type': 'application/json',
        'x-studio-local': '1',
        ...extra,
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
    return { code: res.statusCode, data };
  };
  return { call, interpret, generateImage };
}
describe('Mac-only Studio assistant', () => {
  it('distinguishes invalid Swedish inputs from a missing local service before inference', async () => {
    const { call, interpret } = local();
    interpret.mockImplementation((input) => plan(input));
    for (const [prompt, reason] of [
      ['Rosett 24 cm', '220 mm'],
      ['Rosett SS12', 'SS6, SS10 eller SS16'],
      ['Drake 1 501 stenar', '1 500'],
      ['Två fjärilar, 50 mm', '86'],
      ['Ta bort glitter och lägg till glitter', 'dekoration'],
    ]) {
      expect(await call('text', { prompt })).toMatchObject({
        code: 400,
        data: { code: 'invalid_input', error: expect.stringContaining(reason) },
      });
    }
    expect(await call('text', { prompt: 'Rosett 20 cm' })).toMatchObject({
      code: 503,
      data: { code: 'unavailable' },
    });
  });
  it('reports timeouts, interruptions and model failures separately and releases each job', async () => {
    const { call, interpret, generateImage } = local();
    const image = { imagePrompt: 'rose', seed: 1 };
    for (const [name, status, code] of [
      ['TimeoutError', 504, 'timeout'],
      ['AbortError', 408, 'aborted'],
    ] as const) {
      const fault = new DOMException('/private/local/machine', name);
      interpret.mockRejectedValueOnce(fault);
      generateImage.mockRejectedValueOnce(fault);
      for (const result of [await call('text', { prompt: 'Ros' }), await call('image', image)]) {
        expect(result).toMatchObject({ code: status, data: { code } });
        expect(JSON.stringify(result.data)).not.toContain('private');
      }
    }
    interpret.mockRejectedValueOnce(new ModelError('Ofullständigt förslag.'));
    expect(await call('text', { prompt: 'Ros' })).toMatchObject({ code: 502, data: { code: 'model_error' } });
    expect((await call('image', image)).code).toBe(200);
  });
  it('only accepts same-origin local commands, rejects remote or oversized inputs', async () => {
    const { call, interpret, generateImage } = local();
    const text = { prompt: 'En fjäril', recipe: {} };
    for (const headers of [
      { origin: 'https://example.org' },
      { host: 'example.org:3031' },
      { origin: '' },
      { 'content-type': 'text/plain' },
      { 'x-studio-local': '' },
    ]) {
      expect((await call('text', text, headers)).code).toBe(403);
    }
    expect((await call('text', { prompt: 'x'.repeat(601) })).code).toBe(400);
    expect((await call('text', { prompt: 'x'.repeat(25000) })).code).toBe(413);
    expect((await call('text', text, { 'content-length': '32768' })).code).toBe(413);
    expect(
      (await call('image', { imagePrompt: 'ok', seed: 123, reference: 'https://example.org/image.png' })).code
    ).toBe(400);
    expect(
      (await call('image', { imagePrompt: 'ok', seed: 123, reference: 'data:image/png;base64,YQ==' })).code
    ).toBe(400);
    expect(interpret).not.toHaveBeenCalled();
    expect(generateImage).not.toHaveBeenCalled();
  });
  it('returns capabilities and only passes expected inputs to fixed local adapters', async () => {
    const { call, interpret, generateImage } = local();
    expect((await call('status')).data).toEqual({ text: true, image: true });
    const recipe = { kind: 'rose' };
    expect(
      (await call('text', { recipe, prompt: 'En ros', model: 'other', reference: 'never sent' })).data
    ).toEqual({ recipe, imagePrompt: 'a rose' });
    expect(interpret).toHaveBeenCalledWith(
      { recipe, prompt: 'En ros', profile: '', imageOnly: false },
      expect.any(AbortSignal)
    );
    expect((await call('image', { imagePrompt: 'a rose', seed: 2 })).code).toBe(200);
    expect(generateImage).toHaveBeenCalledOnce();
  });
  it('cancels work on disconnect and releases the next request', async () => {
    const { call, interpret } = local();
    const disconnect = new AbortController();
    let active!: AbortSignal;
    interpret.mockImplementationOnce(
      (...args: unknown[]) =>
        new Promise((_, no) => {
          active = args[1] as AbortSignal;
          active.addEventListener('abort', () => no(new Error('cancelled')), { once: true });
        })
    );
    const pending = call('text', { prompt: 'Ros' }, {}, disconnect.signal);
    await vi.waitFor(() => expect(interpret).toHaveBeenCalled());
    disconnect.abort();
    expect((await pending).code).toBe(0);
    expect(active.aborted).toBe(true);
    expect((await call('image', { imagePrompt: 'rose', seed: 1 })).code).toBe(200);
  });
  it('permits only one generation at a time and never exposes raw errors', async () => {
    const { call, interpret } = local();
    let fail!: (e: Error) => void;
    interpret.mockImplementationOnce(
      () =>
        new Promise((_, no) => {
          fail = no;
        })
    );
    const pending = call('text', { prompt: 'Ros' });
    await vi.waitFor(() => expect(interpret).toHaveBeenCalled());
    expect((await call('image', { imagePrompt: 'rose', seed: 1 })).code).toBe(409);
    fail(new Error('/private/local/machine'));
    const res = await pending;
    expect(res.code).toBe(503);
    expect(JSON.stringify(res.data)).not.toContain('private');
    expect((await call('text', { prompt: 'En ros' })).code).toBe(200);
  });
});
