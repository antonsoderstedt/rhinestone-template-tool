import { it, expect } from 'vitest';
import { mkdtemp, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import { createArchive, localArchive } from '../scripts/local-design/archive.mjs';
import { createProject } from '../app/studio3/project';

const base = () => mkdtemp(join(tmpdir(), 's3-copy-'));
const row = () => ({
  profile: randomUUID(),
  key: randomUUID(),
  revision: randomUUID(),
  changed: 1,
  project: createProject(),
});
it('requires the intended loopback listener, same origin, local header, JSON and POST', async () => {
  const r = row(),
    handle = localArchive(3031, await base());
  async function call(body: unknown, patch: Record<string, string> = {}, method = 'POST', port = 3031) {
    let status = 0,
      data = {};
    const headers = {
      host: 'localhost:3031',
      origin: 'http://localhost:3031',
      'content-type': 'application/json',
      'x-studio-local': '1',
      ...patch,
    };
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), { headers, method });
    await handle(
      req,
      {
        writeHead: (code: number) => {
          status = code;
        },
        end: (v: string) => {
          data = JSON.parse(v);
        },
      },
      port
    );
    return { status, data };
  }
  const body = { ...r, action: 'save' };
  for (const header of ['host', 'origin', 'x-studio-local', 'content-type', 'sec-fetch-site'])
    expect((await call(body, { [header]: 'other' })).status).toBe(403);
  expect((await call(body, {}, 'GET')).status).toBe(403);
  expect((await call(body, {}, 'POST', 3033)).status).toBe(403);
  expect((await call(body)).status).toBe(200);
  expect((await call({ action: 'open', profile: r.profile, key: r.key, label: 'latest' })).data).toEqual({
    project: r.project,
  });
  expect(
    (
      await call(
        { action: 'list', profile: r.profile },
        { host: 'localhost:3033', origin: 'http://localhost:3033' },
        'POST',
        3033
      )
    ).status
  ).toBe(200);
  expect((await call({ action: 'list', profile: '/foo' })).status).toBe(422);
});
it('preserves a daily project file after later edits and catches up after sleep without a browser', async () => {
  const root = await base(),
    a = createArchive(root),
    first = row();
  await a.put(first);
  await a.night(new Date(2026, 10, 22, 3));
  const second = {
    ...first,
    changed: 2,
    revision: randomUUID(),
    project: { ...first.project, name: 'Andra' },
  };
  await a.put(second);
  await a.put(first);
  await a.night(new Date(2026, 10, 22, 10));
  const back = createArchive(root);
  const records = await back.list(first.profile);
  expect(records).toHaveLength(2);
  expect(await back.read(first.profile, first.key, '2026-11-22')).toEqual(first.project);
  expect(await back.read(first.profile, first.key, 'latest')).toEqual(second.project);
  await back.night(new Date(2026, 10, 25, 1));
  expect(await back.read(first.profile, first.key, '2026-11-24')).toEqual(second.project);
  for (let day = 1; day <= 16; day++) await back.night(new Date(2026, 11, day, 2));
  expect(await back.list(first.profile)).toHaveLength(15);
  expect(await back.list(randomUUID())).toEqual([]);
  expect(
    JSON.parse(await readFile(join(root, first.profile, first.key, '2026-12-16.studio3.json'), 'utf8'))
  ).toEqual(second.project);
});
it('repairs a missing or corrupted current version and keeps the name and data of each nightly copy', async () => {
  const root = await base(),
    archive = createArchive(root),
    r = row();
  const path = join(root, r.profile, r.key, 'latest.studio3.json');
  await archive.put(r);
  await archive.night(new Date(2026, 1, 7, 3));
  await writeFile(path, 'bad');
  expect((await archive.list(r.profile)).find((rec) => rec.label === 'latest')).toBeUndefined();
  expect(await archive.read(r.profile, r.key, '2026-02-07')).toEqual(r.project);
  await archive.put(r);
  expect(await archive.read(r.profile, r.key, 'latest')).toEqual(r.project);
  await unlink(path);
  await archive.put(r);
  expect(await archive.read(r.profile, r.key, 'latest')).toEqual(r.project);
  await archive.put({
    ...r,
    revision: randomUUID(),
    changed: 3,
    project: { ...r.project, name: 'Nytt namn' },
  });
  const rows = await archive.list(r.profile);
  expect(rows.find((rec) => rec.label === '2026-02-07')).toMatchObject({
    revision: r.revision,
    name: r.project.name,
  });
  expect(rows.find((rec) => rec.label === 'latest')?.name).toBe('Nytt namn');
});
it('does not cross profiles, write invalid data or allow paths through input', async () => {
  const root = await base(),
    a = createArchive(root),
    r = row();
  await expect(a.put({ ...r, profile: '../../foo' })).rejects.toThrow();
  await expect(a.put({ ...r, project: null })).rejects.toThrow();
  expect(await readdir(root)).toHaveLength(0);
  await a.put(r);
  await expect(a.read(randomUUID(), r.key, 'latest')).rejects.toThrow();
  await expect(a.read(r.profile, r.key, '../latest')).rejects.toThrow();
  await expect(a.read(r.profile, '../../foo', 'latest')).rejects.toThrow();
});
it('serialises changes without losing the newest draft or mixing the two projects', async () => {
  const root = await base(),
    a = createArchive(root),
    r = row(),
    other = { ...row(), profile: r.profile };
  await Promise.all([
    a.put(r),
    a.put({ ...r, changed: 3, revision: randomUUID(), project: { ...r.project, name: 'Tre' } }),
    a.put(other),
    a.put({ ...r, changed: 2 }),
  ]);
  expect((await a.read(r.profile, r.key, 'latest')).name).toBe('Tre');
  expect((await a.list(r.profile)).map((x) => x.key).sort()).toEqual([other.key, r.key].sort());
});
