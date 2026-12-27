import { it, expect } from 'vitest';
import { mkdtemp, writeFile, readFile, mkdir, readdir, symlink, rename, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createArchive, localArchive } from '../scripts/local-design/archive.mjs';
import { Readable } from 'node:stream';
import { copyNights } from '../scripts/local-design/extra.mjs';
import { createProject } from '../app/studio3/project';

async function example() {
  const base = await realpath(await mkdtemp(join(tmpdir(), 's3-extra-')));
  const archive = join(base, 'Projektkopior');
  const folder = join(base, 'Rhinestone Studio ' + randomUUID().slice(0, 8));
  const config = join(base, 'Extra.json');
  const marker = randomUUID();
  const setting = JSON.stringify({ folder, marker });
  await mkdir(folder);
  await writeFile(join(folder, '.studio3-folder'), marker);
  const store = createArchive(archive);
  const profile = randomUUID(),
    key = randomUUID();
  const project = { ...createProject(), name: 'En / egen : text' };
  const save = (changed: number) => store.put({ project, profile, key, changed, revision: randomUUID() });
  await save(1);
  await store.night(new Date(2026, 11, 22, 3));
  return { archive, store, folder, config, setting, project, save, profile, key };
}

const copies = async (folder: string) => (await readdir(folder)).filter((n) => n !== '.studio3-folder');
it('accepts the folder only from the Mac setting and keeps the local archive healthy during disconnection', async () => {
  const { archive, folder, config, setting, profile } = await example();
  const handler = localArchive(3031, archive, config);
  async function request(action: string) {
    const headers = {
      host: 'localhost:3031',
      origin: 'http://localhost:3031',
      'content-type': 'application/json',
      'x-studio-local': '1',
    };
    const body = Buffer.from(JSON.stringify({ action, profile, ...JSON.parse(setting) }));
    const req = Object.assign(Readable.from([body]), { method: 'POST', headers });
    let result;
    await handler(req, {
      writeHead: (status: number) => expect(status).toBe(200),
      end: (data: string) => {
        result = JSON.parse(data);
      },
    });
    return result;
  }
  expect(await request('checkExtra')).toEqual({ status: 'off' });
  expect(await copies(folder)).toHaveLength(0);
  await writeFile(config, setting);
  expect(await request('checkExtra')).toMatchObject({ status: 'ready' });
  expect((await copies(folder)).length).toBeGreaterThan(0);
  await rename(folder, folder + '-old');
  expect(await request('checkExtra')).toMatchObject({ status: 'failed' });
  expect(await request('list')).toMatchObject({ healthy: true, extra: { status: 'failed' } });
});
it('rejects a replacement directory with the same name, even with an unrelated marker', async () => {
  const { archive, folder, config, setting } = await example();
  await writeFile(config, setting);
  await rename(folder, folder + '-old');
  await mkdir(folder);
  await writeFile(join(folder, '.studio3-folder'), randomUUID());
  expect(await copyNights(archive, config)).toMatchObject({ status: 'failed' });
  expect(await copies(folder)).toEqual([]);
});
it('exports only after opt-in, one recoverable file per saved day with no writes back to the project', async () => {
  const { archive, store, folder, config, setting, project, save, profile, key } = await example();
  expect(await copyNights(archive, config)).toEqual({ status: 'off' });
  expect(await copies(folder)).toHaveLength(0);
  await writeFile(config, setting);
  expect(await copyNights(archive, config)).toMatchObject({ status: 'ready', count: 1 });
  const [file] = await copies(folder);
  expect(file).toMatch(/\.studio3\.json$/);
  expect(JSON.parse(await readFile(join(folder, file), 'utf8'))).toEqual(project);
  project.name = 'Annat namn';
  await save(2);
  await store.night(new Date(2026, 11, 22, 15));
  expect(await copyNights(archive, config)).toMatchObject({ status: 'ready', count: 1 });
  await store.night(new Date(2026, 11, 23, 2));
  expect(await copyNights(archive, config)).toMatchObject({ status: 'ready', count: 2 });
  expect(await copies(folder)).toHaveLength(2);
  await writeFile(config, '{}');
  expect(await copyNights(archive, config)).toEqual({ status: 'off' });
  expect(await copies(folder)).toHaveLength(2);
  expect(await store.read(profile, key, 'latest')).toEqual(project);
});
it('does not recreate a disconnected folder or follow a swapped link', async () => {
  const { archive, folder, config, setting } = await example();
  await writeFile(config, setting);
  await rename(folder, folder + '-old');
  expect(await copyNights(archive, config)).toMatchObject({ status: 'failed' });
  await symlink(folder + '-old', folder);
  expect(await copyNights(archive, config)).toMatchObject({ status: 'failed' });
  expect(await copies(folder + '-old')).toHaveLength(0);
});
it('protects divergent destination files and rejects symlinked sources', async () => {
  const { archive, folder, config, setting, profile, key } = await example();
  await writeFile(config, setting);
  await copyNights(archive, config);
  const path = join(folder, (await copies(folder))[0]);
  const original = await readFile(path, 'utf8');
  await writeFile(path, original.replace('egen', 'egen'.toUpperCase()));
  expect(await copyNights(archive, config)).toMatchObject({ status: 'failed' });
  expect(await readFile(path, 'utf8')).toContain('EGEN');
  const src = join(archive, profile, key, '2026-12-22.studio3.json');
  await rename(src, src + '.old');
  await symlink(src + '.old', src);
  await rename(path, path + '.old');
  expect(await copyNights(archive, config)).toMatchObject({ status: 'failed' });
  expect(await copies(folder)).toHaveLength(1);
});
