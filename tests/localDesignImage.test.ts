import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { imageStatus, generateImage } from '../scripts/local-design/image.mjs';

const directory = await mkdtemp(join(tmpdir(), 'studio-image-tests-'));
const imagePrompt = 'butterfly';
const seed = 116;
const uri = 'data:image/png;base64,';
const data = async (width: number) =>
  uri +
  (
    await sharp({
      create: { width, height: 512, channels: 3, background: '#ffffff' },
    })
      .png()
      .toBuffer()
  ).toString('base64');

afterEach(async () => {
  expect(await readdir(directory)).toEqual([]);
  vi.restoreAllMocks();
});

describe('offline image generation', () => {
  it('is unavailable when the pinned downloads are missing', async () => {
    expect(await imageStatus(directory)).toBe(false);
    await expect(generateImage(directory, { imagePrompt, seed })).rejects.toThrow(/Draw Things/);
  });
  it('rejects invalid prompts or seeds before any execution', async () => {
    for (const prompt of ['', ' ', 'a'.repeat(1001), 'a\0b', 42]) {
      await expect(generateImage(directory, { imagePrompt: prompt, seed })).rejects.toThrow(/beskrivning/);
    }
    for (const bad of [1.5, '123', -1, 2 ** 32, NaN, '--cloud-compute']) {
      await expect(generateImage(directory, { imagePrompt, seed: bad })).rejects.toThrow(/frö/);
    }
  });
  it('only accepts local, bounded, decodable square PNG references', async () => {
    for (const reference of [
      'http://test.invalid/',
      '/tmp/example',
      uri + 'AAAA',
      uri + 'a'.repeat(2_000_001),
      await data(511),
    ]) {
      await expect(generateImage(directory, { imagePrompt, seed, reference })).rejects.toThrow(/512/);
    }
    await expect(generateImage(directory, { imagePrompt, seed, reference: await data(512) })).rejects.toThrow(
      /Draw Things/
    );
  });
  it('stops when aborted before startup', async () => {
    await expect(generateImage(directory, { imagePrompt, seed }, AbortSignal.abort())).rejects.toMatchObject({
      name: 'AbortError',
    });
  });
});

afterAll(async () => rm(directory, { recursive: true, force: true }));
