// Download only during setup. Sources and published SHA-256 values:
// https://github.com/drawthingsai/draw-things-community/releases/tag/v26.1128.0
// https://github.com/drawthingsai/draw-things-community/blob/v26.1128.0/Libraries/ModelZoo/Sources/ModelZoo.swift
// SDXL Base 1.0, CreativeML Open RAIL++-M: https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, chmod, constants, lstat, mkdir, mkdtemp, rename, rm, statfs } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

export const imageModel = 'sd_xl_base_1.0_q6p_q8p.ckpt';
const release =
  'https://github.com/drawthingsai/draw-things-community/releases/download/v26.1128.0/draw-things-cli';
const files = [
  ['draw-things-cli', 294499360, '6e29cdde08ccd07d29b429caf09d5178a5b3d4db30253a680c74ba95f76cc2b3'],
  [imageModel, 2099683328, '796210c27eec08fd7ea01ad42eaf93efac5783b3f25df60906601a0a293a8f45'],
  [
    'open_clip_vit_bigg14_f16.ckpt',
    1391304704,
    '1bc61283f12c3b923f4366a27d316742c0610aa934803481f0b5277124b9a8f4',
  ],
  ['sdxl_vae_v1.0_f16.ckpt', 167534592, '8ceb1b62fc9b88c20a171452fef55e3a5546cc621c943c78188f648351b4d7e4'],
  ['clip_vit_l14_f16.ckpt', 246517760, '809bfd12c8d4b3d79c14e850b99130a70854f6fd8dedcacdf429417c02fa3007'],
].map(([name, bytes, sha256]) => ({
  name,
  bytes,
  sha256,
  path: name === 'draw-things-cli' ? name : join('models', name),
  url: name === 'draw-things-cli' ? release : 'https://static.libnnc.org/' + name,
}));

const verified = new Map();
async function verifyFile(path, file, full, signal) {
  const stat = await lstat(path);
  if (!stat.isFile() || stat.size !== file.bytes) throw new Error('Fel filstorlek för ' + file.name);
  if (!full) return;
  const stamp = [stat.dev, stat.ino, stat.ctimeMs, stat.mtimeMs, file.sha256].join('/');
  if (verified.get(path) === stamp) return;
  const sha = createHash('sha256');
  for await (const chunk of createReadStream(path, { signal, highWaterMark: 1024 * 1024 })) sha.update(chunk);
  if (sha.digest('hex') !== file.sha256) throw new Error('Kontrollsumman stämmer inte för ' + file.name);
  verified.set(path, stamp);
}

async function checkFolder(path) {
  if (!(await lstat(path)).isDirectory()) throw new Error('Ogiltig mapp för bildmodellen.');
}

export async function verifyImages(root, full, signal) {
  await checkFolder(root);
  await checkFolder(join(root, 'models'));
  await access(join(root, 'draw-things-cli'), constants.X_OK);
  for (const file of files) {
    signal?.throwIfAborted();
    await verifyFile(join(root, file.path), file, full, signal);
  }
}

async function setup(root) {
  if (process.platform !== 'darwin' || process.arch !== 'arm64') {
    throw new Error('Den här versionen kräver en Mac med Apple Silicon.');
  }
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  if (!relative(repo, root).startsWith('../') || root === '/')
    throw new Error('Välj en separat mapp utanför projektet.');
  await mkdir(root, { recursive: true, mode: 0o700 });
  await checkFolder(root);
  await mkdir(join(root, 'models'), { recursive: true, mode: 0o700 });
  await checkFolder(join(root, 'models'));
  const missing = [];
  for (const file of files) {
    try {
      await verifyFile(join(root, file.path), file, true);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      missing.push(file);
    }
  }
  if (missing.length) {
    const { bavail, bsize } = await statfs(root);
    if (bavail * bsize < missing.reduce((total, file) => total + file.bytes, 0) + 1_000_000_000) {
      throw new Error('Otillräckligt lagringsutrymme för Draw Things och SDXL.');
    }
    const scratch = await mkdtemp(join(root, '.setup-'));
    try {
      for (const file of missing) {
        const part = join(scratch, file.name);
        console.log('Hämtar ' + file.name + ' (' + Math.round(file.bytes / 1e6) + ' MB)');
        await promisify(execFile)('/usr/bin/curl', [
          '--disable',
          '--proto',
          '=https',
          '--proto-redir',
          '=https',
          '--fail',
          '--location',
          '--silent',
          '--show-error',
          '--retry',
          '2',
          '--connect-timeout',
          '20',
          '--max-time',
          '1800',
          '--max-filesize',
          String(file.bytes),
          '--output',
          part,
          file.url,
        ]);
        await verifyFile(part, file, true);
        await chmod(part, file.url === release ? 0o500 : 0o600);
        await rename(part, join(root, file.path));
      }
    } finally {
      await rm(scratch, { recursive: true, force: true });
    }
  }
  await verifyImages(root, false);
  console.log('Draw Things och SDXL är installerade och verifierade. Bildgenerering körs lokalt.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error('Ange en lokal mapp för bildmodellen.');
  await setup(resolve(process.argv[2]));
}
