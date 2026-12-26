import {
  mkdir,
  readdir,
  readFile,
  writeFile,
  rename,
  link,
  unlink,
  stat,
  copyFile,
  constants,
} from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { localHost } from './bridge.mjs';
import { copyNights } from './extra.mjs';

const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const day = /^\d{4}-\d{2}-\d{2}$/;
const limit = 25_010_000;
function check(value) {
  if (!value) throw Error('Ogiltig säkerhetskopia.');
}
function id(value) {
  check(typeof value === 'string' && uuid.test(value));
  return value;
}
const folders = async (root) =>
  (await readdir(root, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && uuid.test(d.name))
    .map((d) => d.name);
async function files(dir) {
  try {
    return (await readdir(dir, { withFileTypes: true }))
      .filter((d) => d.isFile() && d.name.endsWith('.studio3.json'))
      .map((d) => d.name.slice(0, -13));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}
async function write(path, json) {
  const tmp = path + '.' + randomUUID() + '.tmp';
  try {
    await writeFile(tmp, json, { mode: 0o600, flag: 'wx', flush: true });
    if ((await readFile(tmp, 'utf8')) !== json) throw Error('Kontrolläsning misslyckades.');
    await rename(tmp, path);
  } finally {
    await unlink(tmp).catch(() => {});
  }
}
export function createArchive(root) {
  let queue = Promise.resolve();
  function serial(task) {
    const result = queue.then(task);
    queue = result.then(
      () => {},
      () => {}
    );
    return result;
  }
  const directory = (profile, key) => join(root, id(profile), id(key));
  const file = (dir, label) => join(dir, label + '.studio3.json');
  async function metadata(dir, index = 'revision') {
    try {
      return JSON.parse(await readFile(join(dir, index + '.json'), 'utf8'));
    } catch (e) {
      if (e.code === 'ENOENT' || e instanceof SyntaxError) return {};
      throw e;
    }
  }
  async function intact(dir, meta) {
    try {
      const data = await stat(file(dir, 'latest'));
      return data.isFile() && data.size === meta.bytes && data.mtimeMs === meta.modified;
    } catch (e) {
      if (e.code === 'ENOENT') return false;
      throw e;
    }
  }
  function put({ profile, key, revision, changed, project }) {
    return serial(async () => {
      const dir = directory(profile, key);
      id(revision);
      check(Number.isSafeInteger(changed) && changed > 0 && changed <= Date.now() + 86400000);
      check(
        project?.format === 'studio3.1' &&
          typeof project.name === 'string' &&
          project.name.length <= 72 &&
          project.garment &&
          Array.isArray(project.layers) &&
          project.layers.length <= 160
      );
      const json = JSON.stringify(project);
      check(Buffer.byteLength(json) <= 25e6);
      await mkdir(dir, { recursive: true, mode: 0o700 });
      const now = await metadata(dir);
      if (now.changed > changed || (now.revision === revision && (await intact(dir, now))))
        return { revision: now.revision };
      await write(file(dir, 'latest'), json);
      const { size: bytes, mtimeMs: modified } = await stat(file(dir, 'latest'));
      await write(
        join(dir, 'revision.json'),
        JSON.stringify({ changed, revision, name: project.name, bytes, modified })
      );
      return { revision };
    });
  }
  async function list(profile) {
    id(profile);
    await queue;
    let keys;
    try {
      keys = await folders(join(root, profile));
    } catch (e) {
      if (e.code === 'ENOENT') return [];
      throw e;
    }
    const records = [];
    for (const key of keys) {
      const dir = directory(profile, key);
      const [meta, dates, labels] = await Promise.all([metadata(dir), metadata(dir, 'days'), files(dir)]);
      if (await intact(dir, meta)) records.push({ ...meta, key, label: 'latest' });
      for (const label of labels)
        if (day.test(label))
          records.push({ ...(dates[label] ?? { name: 'Dagskopia', changed: 0 }), key, label });
    }
    return records;
  }
  async function read(profile, key, label) {
    check(typeof label === 'string' && (label === 'latest' || day.test(label)));
    await queue;
    return JSON.parse(await readFile(file(directory(profile, key), label), 'utf8'));
  }
  function night(when = new Date()) {
    const date = new Date(when);
    if (date.getHours() < 2) date.setDate(date.getDate() - 1);
    const stamp = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
    return serial(async () => {
      await mkdir(root, { recursive: true, mode: 0o700 });
      for (const profile of await folders(root))
        for (const key of await folders(join(root, profile))) {
          const dir = directory(profile, key);
          const meta = await metadata(dir);
          if (!(await intact(dir, meta))) continue;
          const dates = await metadata(dir, 'days');
          if (dates[stamp] && (await files(dir)).includes(stamp)) continue;
          // A clone has its own inode. Even editing latest in place in Finder
          // leaves the daily snapshot untouched. Install once, atomically.
          const tmp = join(dir, randomUUID() + '.tmp');
          try {
            await copyFile(file(dir, 'latest'), tmp, constants.COPYFILE_FICLONE | constants.COPYFILE_EXCL);
            await link(tmp, file(dir, stamp));
            dates[stamp] = meta;
          } catch (e) {
            if (e.code === 'ENOENT') continue;
            if (e.code !== 'EEXIST') throw e;
          } finally {
            await unlink(tmp).catch(() => {});
          }
          const labels = (await files(dir)).filter((x) => day.test(x)).sort();
          if (!labels.includes(stamp)) continue;
          for (const label of labels.slice(0, -14)) await unlink(file(dir, label));
          await write(
            join(dir, 'days.json'),
            JSON.stringify(
              Object.fromEntries(
                labels.slice(-14).map((label) => [label, dates[label] ?? { name: 'Dagskopia', changed: 0 }])
              )
            )
          );
        }
    });
  }
  return { put, night, read, list };
}

export function localArchive(port, root, config) {
  const store = createArchive(root);
  let extra = { status: 'off' };
  let exporting;
  const cache = new Map();
  function updateExtra() {
    if (!config) return Promise.resolve(extra);
    if (!exporting) {
      exporting = copyNights(root, config, cache).then((result) => {
        exporting = undefined;
        extra = result;
        return result;
      });
    }
    return exporting;
  }
  let healthy = true;
  const tick = () =>
    store.night().then(
      () => {
        healthy = true;
        // An unavailable volume must never block the local queue.
        void updateExtra();
      },
      () => {
        healthy = false;
        console.warn('Kontrollera Studio 3:s lokala kopior.');
      }
    );
  void tick();
  const timer = setInterval(tick, 15 * 60 * 1000);
  timer.unref();
  return async function handle(req, res, listener = port) {
    const send = (code, data) => {
      res.writeHead(code, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      });
      res.end(JSON.stringify(data));
    };
    const { host, origin } = req.headers;
    if (
      (listener !== port && !(port === 3031 && listener === 3033)) ||
      !localHost(host, listener) ||
      req.method !== 'POST' ||
      origin !== 'http://' + host ||
      req.headers['x-studio-local'] !== '1' ||
      req.headers['content-type'] !== 'application/json' ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
    )
      return send(403, {});
    try {
      const chunks = [];
      let bytes = 0;
      for await (const piece of req) {
        bytes += piece.length;
        if (bytes > limit) {
          req.resume();
          return send(413, {});
        }
        chunks.push(piece);
      }
      const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (data.action === 'list') return send(200, { rows: await store.list(data.profile), healthy, extra });
      if (data.action === 'checkExtra' && config) {
        id(data.profile);
        await store.night();
        return send(200, await updateExtra());
      }
      if (data.action === 'open')
        return send(200, { project: await store.read(data.profile, data.key, data.label) });
      if (data.action === 'save') return send(200, await store.put(data));
      return send(400, {});
    } catch {
      return send(422, { error: 'Kontrollera filen och ledigt utrymme på datorn.' });
    }
  };
}
