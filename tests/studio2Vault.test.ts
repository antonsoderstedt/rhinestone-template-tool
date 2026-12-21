import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Miniflare } from 'miniflare';
import { studio2Vault } from '../app/lib/studio2Vault';
import {
  isStudio2Project,
  readStudio2Project,
  STUDIO2_VERSION,
  type Studio2Design,
} from '../app/lib/studio2Project';
import {
  inspectWorkspaceVault,
  readWorkspaceVault,
  writeWorkspaceVault,
  WORKSPACE_VAULT_STORAGE_KEY,
} from '../app/lib/workspaceVault';
import {
  createConflictBackup,
  createWorkspaceBackup,
  parseWorkspaceBackup,
  serializeWorkspaceBackup,
} from '../app/lib/workspaceBackup';
import { restoreWorkspaceBackup } from '../app/lib/restoreWorkspaceBackup';
import { applyRemoteItem, deleteLocalItem, readLocalItemData } from '../app/lib/sync/localItems';
import { createBrowserSyncDeps, syncOnce } from '../app/lib/sync/syncClient';
import { savedConflicts } from '../app/lib/sync/syncJournal';
import { DEFAULT_TEMPLATE_LIBRARY_STORAGE_KEY } from '../src/lib/rhinestone-engine/templateLibrary/repository';
import { handleSync, resetSchemaFlag } from '../worker/sync';
import type { D1Database } from '../worker/types';

const time = (n: number) => '2026-12-19T10:0' + n + ':00.000Z';
const stone = { id: 'dot', stoneSize: 'SS10', holeDiameterMm: 3.42, x: 7.5, y: 6, stoneColour: '#c8262d' };
const legacy = {
  schemaVersion: 1,
  savedAt: time(1),
  projectName: 'Hjärta',
  generatorState: { generatorId: 'manual-editor', stones: [stone], includeGuideBox: false, paddingMm: 3 },
  workingOffset: { x: 2, y: 1 },
  parts: [{ id: 'old', name: 'Ficka', locked: true, hidden: true, offsetX: -5, offsetY: 3, stones: [stone] }],
};
function design(n = 1): Studio2Design {
  return {
    designId: 'project',
    revision: n,
    revisionId: 'rev' + n,
    updatedAt: time(n),
    snapshot: readStudio2Project({ ...legacy, projectName: 'Hjärta ' + n }),
  };
}

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
    key: (i: number) => [...storage.keys()][i] ?? null,
    get length() {
      return storage.size;
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('2.0 project format', () => {
  it('imports exact manual layers, colours, offsets, locks and hidden components as an independent copy', async () => {
    const source = JSON.stringify({
      version: 1,
      userTemplates: [{ templateId: 'p1', name: 'A', snapshot: { project: legacy } }],
    });
    storage.set(DEFAULT_TEMPLATE_LIBRARY_STORAGE_KEY, source);
    const [item] = await studio2Vault.legacy();
    expect(item.href).toContain('designId=p1');
    const copy = studio2Vault.parse(item.data);
    expect(copy.version).toBe(STUDIO2_VERSION);
    expect(copy.doc.objects).toHaveLength(2);
    expect(copy.doc.objects[0]).toMatchObject({
      name: 'Ficka',
      x: 2.5,
      y: 9,
      locked: true,
      hidden: true,
      exact4: true,
    });
    expect(copy.doc.objects[1]).toMatchObject({ x: 9.5, y: 7, pts: [[0, 0, '#c8262d', 'SS10', 3.42]] });
    copy.doc.name = 'Ändrad';
    expect(storage.get(DEFAULT_TEMPLATE_LIBRARY_STORAGE_KEY)).toBe(source);
    expect(storage.size).toBe(1);
    expect(readStudio2Project(JSON.parse(JSON.stringify(copy)))).toEqual(copy);
  });

  it('selects the edited stone list over the original and refuses to guess missing generator geometry', () => {
    const grid = {
      ...legacy,
      parts: [],
      generatorState: {
        generatorId: 'manual-grid',
        stoneSize: 'SS10',
        columns: 4,
        rows: 4,
        includeGuideBox: false,
        includeLabels: false,
        paddingMm: 3,
        densityPreset: 'standard',
        customSpacingMm: 4,
      },
    };
    expect(() => readStudio2Project(grid)).toThrow('generator');
    const copy = readStudio2Project({ ...grid, editableState: { isEditable: true, stones: [{ ...stone, x: 4 }] } });
    expect(copy.doc.objects[0].x).toBe(6);
  });

  it.each(['studio-2', 'studio-4', 'studio-5'])(
    'opens %s without sharing the original object or its assets',
    (version) => {
      const source = { ...design().snapshot, version };
      const copy = readStudio2Project(source);
      copy.doc.objects[0].name = 'B';
      expect(source.version).toBe(version);
      expect(source.doc.objects[0].name).toBe('Ficka');
      expect(copy.version).toBe(STUDIO2_VERSION);
    }
  );

  it('blocks unsupported files, external image URLs and invalid sizes on either side', () => {
    const snapshot = design().snapshot;
    expect(() => readStudio2Project({ ...snapshot, version: 'studio-999' })).toThrow();
    expect(isStudio2Project({ ...snapshot, assets: { img: 'https://example.org/a.png' } })).toBe(false);
    snapshot.doc.otherSide = { ...snapshot.doc, objects: [{ ...snapshot.doc.objects[0], ss: 'SS999' }] };
    expect(isStudio2Project(snapshot)).toBe(false);
  });

  it('retains measured holes and resets every physical approval when opening a transferred project', () => {
    const snapshot = design().snapshot;
    const holes = {
      SS10: { d: 3.42, approved: true, confirmation: 'measured' },
      SS6: { d: 2.2, approved: true, confirmation: 'measured' },
    };
    snapshot.doc.prod4 = { holes };
    expect(readStudio2Project(snapshot).doc.prod4).toEqual({
      holes: {
        SS10: { d: 3.42, approved: false, confirmation: null },
        SS6: { d: 2.2, approved: false, confirmation: null },
      },
    });
    expect(holes.SS10.approved).toBe(true);
  });
});

describe('vault, sync and backup', () => {
  it('preserves legacy fields and rejects a stale or competing save without touching the newest version', () => {
    const original = { version: 1, unknown: { original: true }, htvDesigns: [], uploadedFonts: [] };
    storage.set(WORKSPACE_VAULT_STORAGE_KEY, JSON.stringify(original));
    const old = readWorkspaceVault();
    expect(studio2Vault.save(design(1), null)).toBe('ok');
    expect(studio2Vault.save(design(2), 'rev1')).toBe('ok');
    const before = storage.get(WORKSPACE_VAULT_STORAGE_KEY)!;
    expect(studio2Vault.save(design(3), 'rev1')).toBe('conflict');
    expect(studio2Vault.save(design(1), null)).toBe('conflict');
    expect(writeWorkspaceVault(old, old)).toBe(false);
    expect(storage.get(WORKSPACE_VAULT_STORAGE_KEY)).toBe(before);
    expect(JSON.parse(before)).toEqual({ ...original, studio2Designs: [design(2)] });
  });

  it('reports blocked or damaged stores truthfully and never silently replaces them', () => {
    const damaged = JSON.stringify({ version: 1, studio2Designs: [{}] });
    storage.set(WORKSPACE_VAULT_STORAGE_KEY, damaged);
    expect(inspectWorkspaceVault().status).toBe('damaged');
    expect(studio2Vault.save(design(), null)).toBe('damaged');
    expect(storage.get(WORKSPACE_VAULT_STORAGE_KEY)).toBe(damaged);
    storage.clear();
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    expect(studio2Vault.save(design(), null)).toBe('failed');
    expect(storage.size).toBe(0);
  });

  it('backs up and restores the current revision, ignores a repeated import and permits retry after quota failure', async () => {
    const backup = createWorkspaceBackup({
      createdAt: time(2),
      rhinestoneDesigns: [],
      htvDesigns: [],
      studio2Designs: [design(2)],
    });
    const parsed = parseWorkspaceBackup(serializeWorkspaceBackup(backup));
    expect(parsed.skippedCount).toBe(0);
    const ops = {
      read: readWorkspaceVault,
      write: writeWorkspaceVault,
      repository: { get: vi.fn(), save: vi.fn() },
    };
    expect((await restoreWorkspaceBackup(parsed.backup, { ...ops, write: () => false })).failed).toEqual([
      'Studio 2.0 · Hjärta 2',
    ]);
    expect((await restoreWorkspaceBackup(parsed.backup, ops)).summary.addedStudio2).toBe(1);
    expect((await restoreWorkspaceBackup(parsed.backup, ops)).summary.keptNewer).toBe(1);
    expect(studio2Vault.read().designs).toEqual([design(2)]);
    expect(
      parseWorkspaceBackup(JSON.stringify({ ...backup, studio2Designs: [design(1), { damaged: true }] }))
        .skippedCount
    ).toBe(1);
    expect(
      (await restoreWorkspaceBackup({ ...backup, studio2Designs: [design(3)] }, ops)).summary.updatedStudio2
    ).toBe(1);
    expect(studio2Vault.read().designs).toEqual([design(3)]);
  });

  it('uploads with an expected revision, requires the receipt for this exact design, and recovers on an empty device', async () => {
    studio2Vault.save(design(), null);
    expect(studio2Vault.phase('project', 'rev1')).toBe('disabled');
    vi.stubEnv('NEXT_PUBLIC_SYNC_ENABLED', '1');
    expect(studio2Vault.phase('project', 'rev1')).toBe('pending');
    const upload = vi.fn(async () => {});
    const deps = { ...createBrowserSyncDeps(), fetchManifest: async () => [], putItem: upload };
    expect((await syncOnce(deps)).status).toBe('ok');
    expect(upload).toHaveBeenCalledWith('studio2', 'project', time(1), JSON.stringify(design()), '');
    expect(studio2Vault.phase('project', 'rev1')).toBe('ok');
    studio2Vault.save(design(2), 'rev1');
    expect(studio2Vault.phase('project', 'rev2')).toBe('pending');
    storage.clear();
    const round = await syncOnce({
      ...deps,
      fetchManifest: async () => [{ kind: 'studio2', id: 'project', updatedAt: time(1), deleted: false }],
      getItem: async () => ({ updatedAt: time(1), data: JSON.stringify(design()) }),
    });
    expect(round.pulled).toBe(1);
    expect(readLocalItemData('studio2', 'project')).toBe(JSON.stringify(design()));
    expect(applyRemoteItem('studio2', 'project', JSON.stringify(design(2)), time(1))).toBe(false);
    expect(applyRemoteItem('studio2', 'wrong-id', JSON.stringify(design(2)))).toBe(false);
    expect(deleteLocalItem('studio2', 'project')).toBe(true);
    expect(studio2Vault.read().designs).toEqual([]);
  });

  it('round-trips an item through the actual Worker and isolated D1, rejecting a stale expected revision', async () => {
    const mf = new Miniflare({
      modules: true,
      script: 'export default { fetch() { return new Response("ok"); } }',
      d1Databases: { DB: 'studio2-isolated' },
    });
    try {
      resetSchemaFlag();
      const env = { DB: (await mf.getD1Database('DB')) as unknown as D1Database, ALLOW_UNAUTHENTICATED: 'true' };
      const deps = createBrowserSyncDeps(async (url, init) =>
        handleSync(new Request(new URL(String(url), 'https://local.test'), init), env, fetch, () => time(5))
      );
      const item = design();
      expect(studio2Vault.save(item, null)).toBe('ok');
      expect(await syncOnce(deps)).toMatchObject({ status: 'ok', failed: 0 });
      expect(await deps.getItem('studio2', 'project')).toEqual({ updatedAt: time(1), data: JSON.stringify(item) });
      await expect(
        deps.putItem('studio2', 'project', time(3), JSON.stringify(design(3)), time(2))
      ).rejects.toThrow();
      storage.clear();
      expect(await syncOnce(deps)).toMatchObject({ status: 'ok', failed: 0 });
      expect(studio2Vault.read().designs).toEqual([item]);
    } finally {
      resetSchemaFlag();
      await mf.dispose();
    }
  });

  it('retains a recoverable conflict copy on a same-time offline edit and downloads it under a new ID', async () => {
    studio2Vault.save(design(), null);
    const remote = { ...design(), revisionId: 'another-edit' };
    remote.snapshot.doc.name = 'Annan version';
    const result = await syncOnce({
      ...createBrowserSyncDeps(),
      putItem: async () => {},
      fetchManifest: async () => [{ kind: 'studio2', id: 'project', updatedAt: time(1), deleted: false }],
      getItem: async () => ({ data: JSON.stringify(remote), updatedAt: time(1) }),
    });
    expect(result.status).toBe('conflict');
    expect(studio2Vault.read().designs).toEqual([remote]);
    expect(studio2Vault.conflicts()[0].data).toEqual(design().snapshot);
    const { backup } = createConflictBackup(savedConflicts(), time(2), 'Kopia', () => 'copy1');
    expect(backup.studio2Designs?.[0]).toMatchObject({
      designId: 'copy1',
      snapshot: { doc: { name: 'Kopia · Hjärta 1' } },
    });
  });
});
