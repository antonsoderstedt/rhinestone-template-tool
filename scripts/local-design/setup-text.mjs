// Explicit, one-time setup on Apple Silicon. Runtime has no download path.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readFile, rename, unlink } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QWEN_DIGEST } from './text.mjs';

const cli = 'https://github.com/ollama/ollama/releases/download/v0.40.25/ollama-darwin.tgz';
const archiveHash = '156f23311c9c6fe4c103f9f8dcbb9333856993d670991ab77205cfe23eadd988';
const registry = 'https://registry.ollama.ai/v2/library/qwen3/';
const repo = fileURLToPath(new URL('../../', import.meta.url));

async function verify(file, expected) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  if (hash.digest('hex') !== expected) throw new Error('Fel kontrollsumma för ' + file);
}

async function download(url, file, expected) {
  if (existsSync(file)) return verify(file, expected);
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const part = file + '.' + process.pid + '.part';
  try {
    execFileSync(
      '/usr/bin/curl',
      [
        '-q',
        '--proto',
        '=https',
        '--proto-redir',
        '=https',
        '-fsSL',
        '--retry',
        '2',
        '--max-time',
        '1800',
        '-o',
        part,
        url,
      ],
      { stdio: 'inherit' }
    );
    await verify(part, expected);
    await rename(part, file);
  } finally {
    if (existsSync(part)) await unlink(part);
  }
}

if (process.platform !== 'darwin' || process.arch !== 'arm64')
  throw new Error('Installationen kräver en Mac med Apple Silicon.');
if (!process.argv[2]) throw new Error('Ange en egen modellmapp utanför projektet.');
const root = resolve(process.argv[2]);
if (!relative(repo, root).startsWith('../') || root === '/')
  throw new Error('Välj en separat mapp utanför projektet.');
for (const name of ['', 'home', 'temp', 'models', 'bin'])
  await mkdir(join(root, name), { recursive: true, mode: 0o700 });
const archive = join(root, 'ollama-darwin.tgz');
console.log('Kontrollerar Ollama 0.40.25…');
await download(cli, archive, archiveHash);
execFileSync('/usr/bin/tar', ['xzf', archive, '-C', join(root, 'bin')]);
execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', join(root, 'bin', 'ollama')]);

console.log('Kontrollerar Qwen3 4B och tillhörande licens…');
const manifest = join(root, 'models/manifests/registry.ollama.ai/library/qwen3/4b');
await download(registry + 'manifests/4b', manifest, QWEN_DIGEST);
const { config, layers } = JSON.parse(await readFile(manifest, 'utf8'));
for (const { digest } of [config, ...layers]) {
  const file = join(root, 'models/blobs', digest.replace(':', '-'));
  await download(registry + 'blobs/' + digest, file, digest.slice('sha256:'.length));
}
console.log('Textmotorn är installerad lokalt i ' + root);
