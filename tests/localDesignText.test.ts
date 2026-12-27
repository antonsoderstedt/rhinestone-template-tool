import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { spawn } from 'node:child_process';
import { suggestions } from '../app/studio3/crystal/intents.mjs';
import { crystalIntent, interpret, startText, startTextAtBoot, textStatus, QWEN_DIGEST } from '../scripts/local-design/text.mjs';

vi.mock('node:child_process', () => ({ spawn: vi.fn() }));

const base = {
  kind: 'butterfly',
  style: 'y2k',
  detail: 2,
  decoration: 'stars',
  fill: 'outline',
  width: 100,
  budget: 240,
  ss: 'SS10',
  hue: 'pink',
  wing: 'sharp',
};
const imagePrompt = 'butterfly with sharp wings and two small stars';

describe('local-only text planner', () => {
  let service: Awaited<ReturnType<typeof startText>>;
  let output: unknown;
  let disabled: boolean;
  let digest: string;
  const request = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.signal?.aborted) throw init.signal.reason;
    if (url.endsWith('/api/status')) return Response.json({ cloud: { disabled } });
    if (url.endsWith('/api/tags')) return Response.json({ models: [{ name: 'qwen3:4b', digest }] });
    if (url.endsWith('/api/chat'))
      return Response.json({ done: true, model: 'qwen3:4b', message: { content: JSON.stringify(output) } });
    throw Error('Unexpected request');
  });
  beforeEach(async () => {
    output = { recipe: {}, imagePrompt };
    disabled = true;
    digest = QWEN_DIGEST;
    request.mockClear();
    vi.stubGlobal('fetch', request);
    vi.mocked(spawn).mockImplementation(() => {
      const process = Object.assign(new EventEmitter(), {
        pid: 12345,
        stderr: new PassThrough(),
        exitCode: null,
        signalCode: null,
        killed: false,
        kill: () => process.emit('exit', 0),
      });
      queueMicrotask(() => process.stderr.write('Listening on 127.0.0.1:11574\n'));
      return process as unknown as ReturnType<typeof spawn>;
    });
    service = await startText('/test-root');
  });
  afterEach(async () => {
    await service?.stop();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('offers the local model a complete Swedish menu without sending layer contents and rejects invented actions', async () => {
    output = { intent: 'airy' };
    const prompt = 'Jag vill gärna ha lite mer luft';
    const signal = new AbortController().signal;
    await expect(crystalIntent({ prompt }, signal)).resolves.toEqual({ intent: 'airy' });
    const call = request.mock.calls.find(([url]) => url.endsWith('/api/chat'))!;
    const body = JSON.parse(call[1]!.body as string);
    expect(body.messages).toHaveLength(2);
    expect(body.messages[1]).toEqual({ role: 'user', content: prompt });
    const declared = body.messages[0].content.split('\n').slice(1).map((s: string) => s.split(' = ')[0]);
    expect(declared).toEqual(Object.keys(suggestions));
    expect(body.format.properties.intent.enum).toEqual(declared);
    output = { intent: 'deleteAll' };
    await expect(crystalIntent({ prompt }, signal)).rejects.toThrow(/ofullständigt/);
    disabled = false;
    await expect(crystalIntent({ prompt }, signal)).rejects.toThrow(/inte redo/);
  });

  it('keeps production instructions out of the picture without deleting visual counts', async () => {
    output = { recipe: {}, imagePrompt: 'A Y2K bow with 2 stars, 75 mm wide, up to 100 stones, SS6' };
    const plan = await interpret({
      prompt: 'Rosett med 2 stjärnor, 75 mm, max 100 stenar, SS6',
      recipe: base,
    });
    expect(plan.imagePrompt).toBe('A Y2K bow with 2 stars');
    expect(plan.recipe).toMatchObject({ width: 75, budget: 100, ss: 'SS6' });
  });

  it('applies the single-frame width limit only to the AI picture', async () => {
    const prompt = 'Två rosetter 75 mm, högst 100 stenar';
    output = { recipe: { kind: 'bow' }, imagePrompt: 'Two ribbon bows' };
    const image = await interpret({ prompt, recipe: base, imageOnly: true });
    expect(image.recipe).toMatchObject({ kind: 'bow', width: 75, budget: 100, pair: false });
    expect(image.imagePrompt).toBe('Two ribbon bows');
    await expect(interpret({ prompt, recipe: base })).rejects.toThrow('86');
  });

  it('translates free drawings without imposing a form, color, style, or decoration', async () => {
    output = { imagePrompt: 'Balloon dog with stars and hearts' };
    const result = await interpret({
      prompt: 'Ballonghund med stjärnor och hjärtan, 12 cm',
      recipe: { ...base, kind: 'butterfly', style: 'y2k', hue: 'pink' },
      imageOnly: true,
    });
    const last = JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body));
    expect(last.format.required).toEqual(['imagePrompt']);
    expect(JSON.stringify(last.messages)).not.toMatch(/butterfly|y2k|pink|base design/i);
    expect(result.imagePrompt).toBe('Balloon dog with stars and hearts');
    expect(result.recipe.width).toBe(120);
  });

  it('disambiguates a pocket bow without adding a flower or translating quoted lettering', async () => {
    output = { imagePrompt: 'A ribbon bow for a back pocket with the word "Fjäril"' };
    await interpret({ prompt: 'En rosett för en bakficka med ordet "Fjäril", 75 mm', imageOnly: true });
    const body = JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body));
    const phrase = body.messages.at(-1).content;
    expect(phrase).toContain('rosett = ribbon bow');
    expect(phrase).toContain('bakficka = back pocket');
    expect(phrase).not.toMatch(/butterfly|flower|75 mm/);
    expect(phrase).toContain('"Fjäril"');
  });

  it('pins the service, environment, model, schema and local request destination', async () => {
    expect(spawn).toHaveBeenCalledWith(
      '/test-root/bin/ollama',
      ['serve'],
      expect.objectContaining({
        env: expect.objectContaining({
          HOME: '/test-root/home',
          OLLAMA_HOST: '127.0.0.1:11574',
          OLLAMA_NO_CLOUD: '1',
          OLLAMA_MODELS: '/test-root/models',
        }),
      })
    );
    output = { recipe: { style: 'minimal' }, imagePrompt };
    const result = await interpret({
      prompt: 'Mer minimalistiskt',
      recipe: { ...base, secret: 'private junk' },
      profile: 'Y2K',
    });
    expect(result).toEqual({ recipe: { ...base, style: 'minimal' }, imagePrompt });
    expect(
      request.mock.calls.every(
        ([url, opts]) => url.startsWith('http://127.0.0.1:11574/api/') && opts?.redirect === 'error'
      )
    ).toBe(true);
    const last = JSON.parse(String(request.mock.calls.at(-1)?.[1]?.body));
    expect(last).toMatchObject({
      model: 'qwen3:4b',
      stream: false,
      think: false,
      format: { type: 'object' },
    });
    expect(last.messages[1].content).toContain('Y2K');
    expect(last.messages[1].content).not.toContain('private junk');
  });

  it('preserves dimensions by default and gives explicit millimetres, SS and stone budget priority', async () => {
    output = { recipe: { width: 50, budget: 900, ss: 'SS6' }, imagePrompt };
    const action = async (prompt: string) => (await interpret({ prompt, recipe: base })).recipe;
    expect(await action('Gör vingarna 20 procent större')).toMatchObject({
      width: 120,
      budget: 240,
      ss: 'SS10',
    });
    expect(await action('Minska bredden med 10 %')).toMatchObject({ width: 90 });
    expect(await action('Fjäril, 12,5 cm med max 175 stenar, SS16')).toMatchObject({
      width: 125,
      budget: 175,
      ss: 'SS16',
    });
    expect(await action('95 mm högst 200 SS6')).toMatchObject({ width: 95, budget: 200, ss: 'SS6' });
    expect(await action('Max 12 cm med SS10 stenar')).toMatchObject({ width: 120, budget: 240, ss: 'SS10' });
    expect(await action('Max 12,5 cm med SS 10 stenar')).toMatchObject({
      width: 125,
      budget: 240,
      ss: 'SS10',
    });
    expect(await action('Under 170 stenar')).toMatchObject({ budget: 169 });
    expect(await action('Använd 25% färre stenar')).toMatchObject({ width: 100, budget: 180 });
  });

  it('uses explicit Swedish controls over stale model choices', async () => {
    output = {
      recipe: { kind: 'butterfly', style: 'coquette', hue: 'blue', decoration: 'hearts' },
      imagePrompt,
    };
    const request = async (prompt: string) => (await interpret({ prompt, recipe: base })).recipe;
    expect(await request('En minimalistisk rosett i silver med små stjärnor')).toMatchObject({
      kind: 'bow',
      style: 'minimal',
      hue: 'silver',
      decoration: 'stars',
    });
    expect(await request('En röd dödskalle i tribalstil')).toMatchObject({
      kind: 'skull',
      style: 'tribal',
      hue: 'red',
    });
    expect(await request('Döskalle utan hjärtan')).toMatchObject({ kind: 'skull', decoration: 'none' });
    expect(await request('Byt hjärtat mot en planet')).toMatchObject({ kind: 'orbit' });
    expect(await request('Gör vingarna flammande')).toMatchObject({ kind: 'butterfly', wing: 'fire' });
    expect(await request('Fyra rader prickar i ett rutnät')).toMatchObject({ kind: 'grid', repeat: 4 });
    expect(await request('Lejonet som stjärntecken i guld')).toMatchObject({
      kind: 'zodiac',
      sign: 'leo',
      hue: 'gold',
    });
    expect(await request('Fickkant med silverstenar')).toMatchObject({ kind: 'pocket' });
  });

  it('respects paired subjects, negated accents and scoped arithmetic even when the model disagrees', async () => {
    output = {
      recipe: { kind: 'star', decoration: 'stars', hue: 'pink', width: 110, budget: 290 },
      imagePrompt,
    };
    const request = async (prompt: string, pair = false) =>
      (await interpret({ prompt, recipe: { ...base, hue: 'gold', width: 160, budget: 300, pair } })).recipe;
    expect(await request('Två rosa fjärilar, max 1 200 stenar')).toMatchObject({
      kind: 'butterfly',
      hue: 'pink',
      budget: 1200,
      pair: true,
    });
    expect(await request('Två flammor')).toMatchObject({ kind: 'flame', pair: true });
    expect(await request('En rosa fjäril utan rosa stjärnor', true)).toMatchObject({
      kind: 'butterfly',
      decoration: 'none',
      pair: false,
    });
    expect(await request('Ta bort rosa glitter', true)).toMatchObject({
      hue: 'gold',
      kind: 'butterfly',
      decoration: 'none',
      pair: true,
    });
    expect(await request('Lägg till två små hjärtan')).toMatchObject({
      kind: 'butterfly',
      decoration: 'hearts',
      pair: false,
    });
    expect(await request('Minska antalet stenar med 20 % men behåll bredden')).toMatchObject({
      width: 160,
      budget: 240,
    });
    expect(await request('Bredd 16 cm, 50 % färre stenar')).toMatchObject({ width: 160, budget: 150 });
  });

  it('does not silently exceed an impossible budget or size', async () => {
    request.mockClear();
    for (const prompt of [
      'Fjäril med max 20 stenar',
      'Drake 28 cm',
      'Stjärna SS12',
      'En eller två fjärilar',
    ]) {
      await expect(interpret({ prompt, recipe: base })).rejects.toMatchObject({ code: 'invalid_input' });
    }
    for (const recipe of [{ width: 300 }, { budget: 10 }, { ss: 'SS12' }, { width: 75, pair: true }]) {
      await expect(interpret({ prompt: 'Rosett', recipe })).rejects.toMatchObject({ code: 'invalid_input' });
    }
    expect(request).not.toHaveBeenCalled();
  });

  it('distinguishes a timeout and an interrupted generation from a missing service', async () => {
    request.mockRejectedValueOnce(new TypeError('/private/health'));
    await expect(interpret({ prompt: 'Rosett' })).rejects.toMatchObject({ code: 'unavailable' });
    for (const [failure, expected] of [
      [new TypeError('/private/model'), { code: 'model_error', message: expect.stringContaining('bröts') }],
      [new DOMException('/private/model', 'TimeoutError'), { name: 'TimeoutError' }],
    ] as const) {
      request.mockResolvedValueOnce(Response.json({ cloud: { disabled: true } }));
      request.mockResolvedValueOnce(Response.json({ models: [{ name: 'qwen3:4b', digest }] }));
      request.mockRejectedValueOnce(failure);
      await expect(interpret({ prompt: 'Rosett' })).rejects.toMatchObject(expected);
    }
  });

  it('rejects invalid local inputs and handles cancellation before transmission', async () => {
    await expect(interpret({ prompt: '   ' })).rejects.toThrow();
    await expect(interpret({ prompt: 'x'.repeat(601) })).rejects.toThrow();
    await expect(interpret({ prompt: 'Fjäril', profile: 'a'.repeat(301) })).rejects.toThrow();
    await expect(interpret({ prompt: 'Fjäril' }, AbortSignal.abort())).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(request.mock.calls.some(([url]) => url.endsWith('/api/chat'))).toBe(false);
  });

  it('rejects an untrusted model, disabled protection, and stopped backend', async () => {
    disabled = false;
    await expect(interpret({ prompt: 'Rosett' })).rejects.toThrow();
    disabled = true;
    digest = 'wrong';
    await expect(interpret({ prompt: 'Rosett' })).rejects.toThrow();
    digest = QWEN_DIGEST;
    await service.stop();
    expect(await textStatus()).toBe(false);
    await expect(interpret({ prompt: 'Rosett' })).rejects.toThrow();
    expect(request.mock.calls.some(([url]) => url.endsWith('/api/chat'))).toBe(false);
  });

  it('recovers from a transient first boot and rechecks the new process before accepting prompts', async () => {
    await service.stop();
    request.mockClear();
    vi.mocked(spawn).mockImplementationOnce(() => {
      const child = Object.assign(new EventEmitter(), { pid: 12347, stderr: new PassThrough() });
      queueMicrotask(() => child.emit('exit', 1));
      return child as unknown as ReturnType<typeof spawn>;
    });
    const restarted = await startTextAtBoot('/test-root', () => true);
    expect(restarted).toBeDefined();
    service = restarted!;
    expect(spawn).toHaveBeenCalledTimes(3);
    expect(request.mock.calls.map(([url]) => url.split('/').pop())).toEqual(['status', 'tags']);
    expect(await textStatus()).toBe(true);
  });

  it('does not spawn after shutdown or replace a running text model', async () => {
    await expect(startTextAtBoot('/second-root', () => true)).rejects.toThrow();
    await service.stop();
    await expect(startTextAtBoot('/test-root', () => false)).resolves.toBeUndefined();
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it('will not borrow an existing process on a conflicting port', async () => {
    await expect(startText('/second-root')).rejects.toThrow();
    await service.stop();
    request.mockClear();
    vi.mocked(spawn).mockImplementationOnce(() => {
      const child = Object.assign(new EventEmitter(), { pid: 12345, stderr: new PassThrough() });
      queueMicrotask(() => child.emit('exit', 1));
      return child as unknown as ReturnType<typeof spawn>;
    });
    await expect(startText('/second-root')).rejects.toThrow();
    expect(await textStatus()).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });

  it('propagates cancellation to running inference', async () => {
    const controller = new AbortController();
    request.mockImplementationOnce(async () => Response.json({ cloud: { disabled: true } }));
    request.mockImplementationOnce(async () => Response.json({ models: [{ name: 'qwen3:4b', digest }] }));
    request.mockImplementationOnce(async (_url, init) => {
      controller.abort();
      init?.signal?.throwIfAborted();
      return Response.json({});
    });
    await expect(interpret({ prompt: 'Rosett' }, controller.signal)).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('rejects malformed or out-of-policy model output', async () => {
    for (const invalid of [
      { recipe: { kind: 'alien' }, imagePrompt },
      { recipe: { width: 999 }, imagePrompt },
      { recipe: {}, imagePrompt: '' },
      { recipe: {}, imagePrompt: 'a'.repeat(601) },
      { recipe: { style: 'evil' }, imagePrompt },
    ]) {
      output = invalid;
      await expect(interpret({ prompt: 'Fjäril med hjärta' })).rejects.toThrow();
    }
  });
});
