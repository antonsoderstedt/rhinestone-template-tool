// The destination is chosen in Finder via the native app. No HTTP request
// can select a destination, read files from it or turn these copies on.
import { basename, isAbsolute, join, resolve } from 'node:path';
import {
  constants,
  copyFile,
  link,
  lstat,
  open,
  readFile,
  readdir,
  realpath,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const daily = /^\d{4}-\d{2}-\d{2}\.studio3\.json$/;
const ids = async (folder) =>
  (await readdir(folder, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && uuid.test(d.name))
    .map((d) => d.name);

async function destination(config) {
  let setting;
  try {
    setting = await readFile(config, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  const { folder, marker } = JSON.parse(setting);
  if (folder === undefined) return;
  if (
    !isAbsolute(folder) ||
    !/^Rhinestone Studio [a-f0-9]{8}$/i.test(basename(folder)) ||
    !(await lstat(folder)).isDirectory() ||
    (await realpath(folder)).normalize() !== resolve(folder).normalize() ||
    typeof marker !== 'string' ||
    !uuid.test(marker) ||
    (await bytes(join(folder, '.studio3-folder'))).toString('utf8') !== marker
  ) {
    throw Error('Kontrollera mappen för extrakopior.');
  }
  return folder;
}
async function bytes(path) {
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const s = await file.stat();
    if (!s.isFile() || s.size > 25e6) throw Error('Ogiltig fil.');
    return await file.readFile();
  } finally {
    await file.close();
  }
}

// The source and destination are separate. Never remove older exports,
// overwrite a conflicting file, or let an unavailable cloud folder stall
// local saves. A successful check only proves the local copy is readable.
async function publish(folder, target, data) {
  const existing = await lstat(target).catch((e) => {
    if (e.code !== 'ENOENT') throw e;
  });
  if (existing) {
    if (!existing.isFile()) throw Error('Okänt mål.');
    return;
  }
  const tmp = join(folder, '.' + randomUUID() + '.tmp');
  try {
    await writeFile(tmp, data, { mode: 0o600, flag: 'wx', flush: true });
    if (!(await bytes(tmp)).equals(data)) throw Error('Kontrollera extrakopian.');
    try {
      await link(tmp, target);
    } catch (e) {
      if (e.code === 'EEXIST') return;
      // Some cloud file providers and removable media cannot link files.
      if (!['EOPNOTSUPP', 'ENOTSUP', 'EPERM', 'ENOSYS', 'EXDEV'].includes(e.code)) throw e;
      await copyFile(tmp, target, constants.COPYFILE_EXCL);
    }
  } finally {
    await unlink(tmp).catch(() => {});
  }
}
function signature(s) {
  return [s.dev, s.ino, s.size, s.mtimeMs, s.ctimeMs].join('/');
}
export async function copyNights(root, config, cache = new Map()) {
  let count = 0;
  let failed = false;
  try {
    const folder = await destination(config);
    if (!folder) {
      cache.clear();
      return { status: 'off' };
    }
    const seen = new Set();
    const profiles = await ids(root);
    for (const profile of profiles) {
      const owner = join(root, profile);
      for (const key of await ids(owner)) {
        const dir = join(owner, key);
        for (const name of (await readdir(dir))
          .filter((n) => daily.test(n))
          .sort()
          .reverse()) {
          const source = join(dir, name);
          seen.add(source);
          try {
            const meta = await lstat(source);
            const hit = cache.get(source);
            if (hit && hit.folder === folder && hit.source === signature(meta)) {
              const saved = await lstat(hit.path).catch(() => undefined);
              if (saved?.isFile() && signature(saved) === hit.target) {
                count++;
                continue;
              }
            }
            const data = await bytes(source);
            const project = JSON.parse(data.toString('utf8'));
            if (
              project?.format !== 'studio3.1' ||
              typeof project.name !== 'string' ||
              !Array.isArray(project.layers)
            )
              throw Error('Kontrollera dagskopian.');
            const title =
              Array.from(project.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim())
                .slice(0, 32)
                .join('') || 'Projekt';
            const target = join(
              folder,
              name.slice(0, 10) + ' ' + title + ' ' + profile.slice(0, 8) + '-' + key + '.studio3.json'
            );
            if ((await destination(config)) !== folder) return { status: 'off' };
            await publish(folder, target, data);
            if (!(await bytes(target)).equals(data)) throw Error('Kontrollera extrakopian.');
            cache.set(source, {
              folder,
              path: target,
              source: signature(meta),
              target: signature(await lstat(target)),
            });
            count++;
          } catch {
            failed = true;
          }
        }
      }
    }
    for (const path of cache.keys()) if (!seen.has(path)) cache.delete(path);
    return { status: failed ? 'failed' : 'ready', count, checked: Date.now() };
  } catch {
    return { status: 'failed', count };
  }
}
