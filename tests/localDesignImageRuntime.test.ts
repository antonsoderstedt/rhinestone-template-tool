import { EventEmitter, once } from 'node:events';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { afterAll, afterEach, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { generateImage } from '../scripts/local-design/image.mjs';

// Exercise the transport without a model on CI. Simulate only the verified
// executable and its lifecycle. The actual PNG validation and cleanup run.
const { spawn, verifyImages } = vi.hoisted(() => ({ spawn: vi.fn(), verifyImages: vi.fn() }));
vi.mock('node:child_process', async (original) => ({ ...(await original<object>()), spawn }));
vi.mock('../scripts/local-design/setup-image.mjs', () => ({ imageModel: 'test.ckpt', verifyImages }));
const root = await mkdtemp(join(tmpdir(), 'atelier-draw-'));

function cli() {
  const mock = Object.assign(new EventEmitter(), { stdin: new PassThrough(), kill: vi.fn() });
  spawn.mockReturnValueOnce(mock);
  return mock;
}

const png = async (size: number) =>
  sharp({
    create: { width: size, height: size, channels: 3, background: '#ffffff' },
  })
    .withMetadata()
    .png()
    .toBuffer();

afterEach(async () => {
  expect(await readdir(root)).toEqual([]);
  vi.restoreAllMocks();
  vi.clearAllMocks();
});
afterAll(async () => rm(root, { recursive: true, force: true }));

it('sends prompts on stdin, pins offline options, strips metadata, and removes all working files', async () => {
  const child = cli();
  const ready = once(child.stdin, 'finish');
  const prompt = '--cloud-compute --remote --output /tmp/ignored';
  const reference = 'data:image/png;base64,' + (await png(512)).toString('base64');
  const generation = generateImage(root, { imagePrompt: prompt, seed: 130, reference });
  await ready;
  expect(verifyImages).toHaveBeenCalledWith(root, true, expect.anything());
  const [command, options, { cwd, env, shell }] = spawn.mock.calls[0];
  expect(command).toBe(join(root, 'draw-things-cli'));
  expect(options).toEqual(
    expect.arrayContaining([
      '--offline',
      '--local',
      '--no-download-missing',
      '--prompt-file',
      '-',
      '--image',
      'reference.png',
    ])
  );
  expect(options.join(' ')).not.toMatch(/--cloud|--remote|\/tmp\/ignored/);
  expect(shell).toBe(false);
  expect(env.DRAWTHINGS_API_KEY).toBeUndefined();
  expect(env.DRAWTHINGS_MODELS_DIR).toBe(join(root, 'models'));
  expect(cwd.startsWith(join(root, '.draw-'))).toBe(true);
  expect(child.stdin.read().toString()).toContain(prompt);
  const localImage = await readFile(join(cwd, 'reference.png'));
  expect((await sharp(localImage).metadata()).exif).toBeUndefined();
  await writeFile(join(cwd, 'motif.png'), await png(768));
  child.emit('close', 0);
  const result = await generation;
  expect(result).toMatch(/^data:image\/png;base64,/);
  expect((await sharp(Buffer.from(result.split(',')[1], 'base64')).metadata()).exif).toBeUndefined();
});

it('free rendering preserves visual prompts and never forces a stencil or negative style', async () => {
  const child = cli();
  const ready = once(child.stdin, 'finish');
  const imagePrompt = 'A purple neon cat on a black field';
  const generation = generateImage(root, {
    imagePrompt,
    seed: 0,
    render: 'free',
    strength: 80,
    reference: 'data:image/png;base64,' + (await png(512)).toString('base64'),
  });
  await ready;
  const [, args, { cwd }] = spawn.mock.calls[0];
  expect(args).toContain('--offline');
  expect(args).not.toContain('--negative-prompt');
  expect(args[args.indexOf('--strength') + 1]).toBe('0.8');
  expect(child.stdin.read().toString()).toBe(imagePrompt);
  await writeFile(join(cwd, 'motif.png'), await png(768));
  child.emit('close', 0);
  await generation;
});

it('rejects unknown presets and arbitrary command arguments', async () => {
  for (const bad of [{ render: '__proto__' }, { render: ['free'] }, { strength: '0.5' }, { strength: 101 }]) {
    await expect(generateImage(root, { ...bad, imagePrompt: 'A cat', seed: 1 })).rejects.toMatchObject({
      code: 'invalid_input',
    });
  }
  expect(spawn).not.toHaveBeenCalled();
});

it('serializes jobs, kills a running process on cancel, and releases the next request', async () => {
  const request = { imagePrompt: 'Heart', seed: 0 };
  const child = cli();
  const ready = once(child.stdin, 'finish');
  const controller = new AbortController();
  const job = generateImage(root, request, controller.signal);
  await ready;
  await expect(generateImage(root, request)).rejects.toThrow('redan');
  controller.abort();
  expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  child.emit('close', null);
  await expect(job).rejects.toMatchObject({ name: 'AbortError' });
  const failure = cli();
  const started = once(failure.stdin, 'finish');
  const retry = generateImage(root, request);
  await started;
  failure.emit('close', 1);
  await expect(retry).rejects.toThrow('Draw Things');
});

it('distinguishes the internal deadline from a cancelled request and stops the CLI', async () => {
  const deadline = new AbortController();
  vi.spyOn(AbortSignal, 'timeout').mockReturnValueOnce(deadline.signal);
  const child = cli();
  const ready = once(child.stdin, 'finish');
  const job = generateImage(root, { imagePrompt: 'Heart', seed: 1 });
  await ready;
  expect(AbortSignal.timeout).toHaveBeenCalledWith(180_000);
  deadline.abort(new DOMException('Timed out', 'TimeoutError'));
  expect(child.kill).toHaveBeenCalledWith('SIGTERM');
  child.emit('close', null);
  await expect(job).rejects.toMatchObject({ name: 'TimeoutError' });
});
