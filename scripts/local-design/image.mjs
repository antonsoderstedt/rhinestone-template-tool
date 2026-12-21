import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { imageModel, verifyImages } from './setup-image.mjs';
import { artworkDescription, AtelierInputError } from '../../studio2/atelierDimensions.mjs';
import { ModelError } from './errors.mjs';

const png = 'data:image/png;base64,';
const size = 768;
const timeoutMs = 180_000;
const invalidReference = 'Referensbilden behöver vara en PNG på 512 × 512 pixlar.';
const offline = 'Draw Things eller SDXL saknas eller kunde inte verifieras. Kör lokal bildinstallation igen.';
const failed = 'Draw Things kunde inte skapa bilden. Kontrollera ledigt minne och försök igen.';

export async function imageStatus(root) {
  try {
    await verifyImages(root, false);
    return true;
  } catch {
    return false;
  }
}

// Only decode a bounded local bitmap. Strip profiles, embedded metadata and animation.
async function normalize(bytes, width, error) {
  try {
    if (
      bytes.length < 24 ||
      bytes.readUInt32BE(0) !== 0x89504e47 ||
      bytes.readUInt32BE(16) !== width ||
      bytes.readUInt32BE(20) !== width
    )
      throw new Error();
    const image = sharp(bytes, { limitInputPixels: width ** 2, failOn: 'warning' });
    const info = await image.metadata();
    if (info.format !== 'png' || info.width !== width || info.height !== width || info.pages > 1)
      throw new Error();
    return await image.flatten({ background: '#ffffff' }).png().toBuffer();
  } catch {
    throw error;
  }
}

async function parseReference(value) {
  if (value == null || value === '') return;
  if (typeof value !== 'string' || value.length > 2_000_000 || !value.startsWith(png))
    throw new AtelierInputError(invalidReference);
  const base64 = value.slice(png.length);
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.toString('base64') !== base64) throw new AtelierInputError(invalidReference);
  return normalize(bytes, 512, new AtelierInputError(invalidReference));
}

function run(root, dir, prompt, seed, ref, signal) {
  const args = [
    'generate',
    '--local',
    '--offline',
    '--no-download-missing',
    '--disable-preview',
    '--model',
    imageModel,
    '--prompt-file',
    '-',
    '--negative-prompt',
    'photograph, realistic, 3D, paper texture, colorful, gradient, grey, blurry, text, letters, watermark, border, frame, background pattern, checkerboard, tiles, texture, clutter, collage, duplicate, person, arms, skin, cropped, shadow',
    '--steps',
    '16',
    '--cfg',
    '6',
    '--width',
    String(size),
    '--height',
    String(size),
    '--seed',
    String(seed),
    '--output',
    'motif.png',
  ];
  if (ref) args.push('--image', 'reference.png', '--strength', '0.55');
  signal.throwIfAborted();
  return new Promise((ok, reject) => {
    // Whitelist the environment. No API credentials, external model names, paths or shell interpolation.
    const child = spawn(join(root, 'draw-things-cli'), args, {
      cwd: dir,
      env: {
        PATH: '/usr/bin:/bin',
        HOME: dir,
        TMPDIR: dir,
        CFFIXED_USER_HOME: dir,
        DRAWTHINGS_MODELS_DIR: join(root, 'models'),
      },
      shell: false,
      stdio: ['pipe', 'ignore', 'ignore'],
    });
    let watchdog;
    const stop = () => {
      child.kill('SIGTERM');
      watchdog = setTimeout(() => child.kill('SIGKILL'), 2500);
      watchdog.unref();
    };
    signal.addEventListener('abort', stop, { once: true });
    let crashed = false;
    child.once('error', () => {
      crashed = true;
    });
    child.stdin.on('error', () => {
      crashed = true;
    });
    child.once('close', (code) => {
      clearTimeout(watchdog);
      signal.removeEventListener('abort', stop);
      if (signal.aborted) reject(signal.reason);
      else if (crashed || code !== 0) reject(new ModelError(failed));
      else ok();
    });
    child.stdin.end(
      'Single isolated black silhouette of ' +
        prompt +
        ', on a completely empty plain white background. Centered stencil icon, simple bold shape, high contrast, wide white margins on every side.'
    );
  });
}

let busy = false;
export async function generateImage(root, request, signal) {
  signal?.throwIfAborted();
  const { imagePrompt, seed, reference } = request ?? {};
  if (
    typeof imagePrompt !== 'string' ||
    imagePrompt.length > 1000 ||
    !imagePrompt.trim() ||
    imagePrompt.includes('\0')
  ) {
    throw new AtelierInputError('Skriv en bildbeskrivning på högst 1 000 tecken.');
  }
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new AtelierInputError('Ogiltigt variationsfrö.');
  if (busy) throw new ModelError('En bild skapas redan. Vänta tills den är klar eller avbryt.', 'busy');
  busy = true;
  const timeout = AbortSignal.timeout(timeoutMs);
  const active = signal ? AbortSignal.any([signal, timeout]) : timeout;
  let dir;
  try {
    const ref = await parseReference(reference);
    root = resolve(root);
    try {
      await verifyImages(root, true, active);
    } catch {
      active.throwIfAborted();
      throw new ModelError(offline, 'unavailable');
    }
    dir = await mkdtemp(join(root, '.draw-'));
    if (ref) await writeFile(join(dir, 'reference.png'), ref, { mode: 0o600, signal: active });
    const subject = artworkDescription(imagePrompt);
    if (!subject) throw new AtelierInputError('Beskriv också motivet du vill rita.');
    await run(root, dir, subject, seed, ref, active);
    const path = join(dir, 'motif.png');
    if ((await stat(path)).size > 5_000_000) throw new ModelError(failed);
    const result = await normalize(await readFile(path, { signal: active }), size, new ModelError(failed));
    active.throwIfAborted();
    return png + result.toString('base64');
  } catch (error) {
    signal?.throwIfAborted();
    timeout.throwIfAborted();
    throw error;
  } finally {
    busy = false;
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}
