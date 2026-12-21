import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Miniflare } from 'miniflare';
import { studio2Vault } from '../app/lib/studio2Vault';
import { studio2Versions } from '../app/lib/studio2Local';
import { createStudioPlanner } from '../studio2/planner';
import { measuredHoles } from '../src/lib/rhinestone-engine/profiles/productionCalibration';
import { DEFAULT_EDITOR_STATE, editorReducer } from '../app/editor/EditorState';
import { buildEffectiveTemplate, buildProjectFileFromEditorState } from '../app/editor/projectPersistence';
import {
  isStudio2Project,
  readStudio2Project,
  studio2ForSync,
  STUDIO2_VERSION,
  type Studio2Design,
} from '../app/lib/studio2Project';
import {
  inspectWorkspaceVault,
  readActiveCalibrationProfile,
  readWorkspaceVault,
  requestCalibrationRecheck,
  setActiveCalibrationProfile,
  writeWorkspaceVault,
  WORKSPACE_VAULT_STORAGE_KEY,
  STUDIO2_VAULT_STORAGE_KEY,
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
import { preserveConflict, savedConflicts } from '../app/lib/sync/syncJournal';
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
    expect(copy.doc.objects[1]).toMatchObject({ x: 7.5, y: 6, pts: [[0, 0, '#c8262d', 'SS10', 3.42]] });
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
    expect(copy.doc.objects[0].x).toBe(4);
  });

  it('migrates translated working stones and fixed parts from the V1 serializer exactly once', () => {
    const dot = (id: string, x: number, y: number, colour: string) => ({
      id, center: { x, y }, stoneSize: 'SS10' as const, holeDiameterMm: 3.42, metadata: { stoneColour: colour },
    });
    const state = editorReducer({
      ...DEFAULT_EDITOR_STATE, projectName: 'Moved', activeTool: 'manual', workingIdle: false,
      parts: [{ id: 'fixed', name: 'Fixed', offsetX: 3, offsetY: -4, stones: [dot('a', 2, 14, '#123456')] }],
      editableTemplate: {
        isEditable: true, sourceGenerator: 'manual-editor', originalTemplate: null,
        stones: [dot('b', 15, 10, '#ab3456')],
      },
    }, { type: 'MOVE_WORKING', x: 20, y: 10 });
    const saved = buildProjectFileFromEditorState(state)!;
    expect(saved.workingOffset).toEqual({ x: 20, y: 10 });
    const layers = readStudio2Project(saved).doc.objects;
    const expected = buildEffectiveTemplate(state)!.stones.map(s => s.center);
    expect(layers).toHaveLength(expected.length);
    expect(layers.map(({ x, y }) => ({ x, y }))).toEqual(expect.arrayContaining(expected));
    expect(layers[0]).toMatchObject({ x: 5, y: 10, pts: [[0, 0, '#123456', 'SS10', 3.42]] });
    expect(layers[1]).toMatchObject({ x: 35, y: 20, pts: [[0, 0, '#ab3456', 'SS10', 3.42]] });
  });

  it('refuses duplicate layer ids on either face or within sources at every transfer boundary', () => {
    const item = design();
    const doc = item.snapshot.doc;
    doc.otherSide = { ...doc, objects: structuredClone(doc.objects) };
    expect(isStudio2Project(item.snapshot)).toBe(true);
    for (const where of ['front', 'back', 'source']) {
      const bad = structuredClone(item);
      const page = bad.snapshot.doc;
      const duplicates = [{ ...page.objects[0] }, { ...page.objects[1], id: page.objects[0].id }];
      if (where === 'front') page.objects = duplicates;
      if (where === 'back') page.otherSide = { ...doc, objects: duplicates };
      if (where === 'source') page.objects[0].sources = { items: duplicates };
      expect(() => readStudio2Project(bad.snapshot)).toThrow('invalid');
      expect(studio2Vault.save(bad, null)).toBe('failed');
      expect(applyRemoteItem('studio2', 'project', JSON.stringify(bad), bad.updatedAt)).toBe(false);
      const backup = createWorkspaceBackup({ createdAt: time(1), rhinestoneDesigns: [], htvDesigns: [], studio2Designs: [bad] });
      expect(parseWorkspaceBackup(serializeWorkspaceBackup(backup)).skippedCount).toBe(1);
      expect(studio2Vault.read().designs).toEqual([]);
    }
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

  it('requires a fresh project test after each machine change, including the same machine selected again', () => {
    const planner = createStudioPlanner(() => measuredHoles(readActiveCalibrationProfile()), studio2Vault.machineToken);
    const profile = {
      id: 'a', name: 'Machine A', materialProfileId: planner.profile.id, createdAt: time(1),
      updatedAt: time(1), approvedAt: time(1), overrides: [{ stoneSize: 'SS10', holeDiameterMm: 3.42 }],
    };
    const approveProfile = () => {
      expect(writeWorkspaceVault({ ...readWorkspaceVault(), calibrationProfiles: [profile] })).toBe(true);
      expect(setActiveCalibrationProfile(profile.id)).toBe(true);
    };
    approveProfile();
    const project = design();
    const testCut = () => {
      project.snapshot.doc.prod4 = { holes: { SS10: planner.customHole('SS10', 3.42, true) } };
    };
    const exportSheet = (snapshot = project.snapshot) => {
      const state = planner.prepare([{ id: 'a' }], [
        { id: 'a', x: 7, y: 6, ss: 'SS10', color: '#123456', d: 3.42 },
      ], planner.defaults(snapshot.doc), false, {});
      expect(state.holes[0].d).toBe(3.42);
      return planner.createPage(state, state.pages[0], 0);
    };
    const original = { d: 3.42, approved: true, profile: planner.profile.id, confirmation: planner.profile.id + '/SS10/3.42' };
    project.snapshot.doc.prod4 = { holes: { SS10: original } };
    expect(exportSheet()).toContain('Studio PROV');
    for (const n of [2, 3]) {
      testCut();
      expect(exportSheet()).not.toContain('Studio PROV');
      const token = studio2Vault.machineToken();
      expect(token).toBeTruthy();
      expect(setActiveCalibrationProfile(profile.id)).toBe(true);
      expect(studio2Vault.machineToken()).toBe(token);
      expect(exportSheet(structuredClone(project.snapshot))).not.toContain('Studio PROV');
      const json = serializeWorkspaceBackup(createWorkspaceBackup({
        createdAt: time(n), rhinestoneDesigns: [], htvDesigns: [], studio2Designs: [project], calibrationProfiles: [profile],
      }));
      expect(json).not.toContain(token);
      expect(json).not.toContain('approvedAt');
      const conflict = createConflictBackup({ 'studio2:project:1': JSON.stringify(project) }, time(n), 'Copy', () => 'copy');
      expect(serializeWorkspaceBackup(conflict.backup)).not.toContain(token);
      expect(exportSheet(parseWorkspaceBackup(json).backup.studio2Designs![0].snapshot)).toContain('Studio PROV');
      expect(JSON.stringify(studio2ForSync(project))).not.toContain(token);
      expect(exportSheet(readStudio2Project(project.snapshot))).toContain('Studio PROV');
      expect(exportSheet()).not.toContain('Studio PROV');
      const vault = readWorkspaceVault();
      expect(writeWorkspaceVault(requestCalibrationRecheck(vault, 'a', time(n)), vault)).toBe(true);
      expect(exportSheet()).toContain('Studio PROV');
      expect(setActiveCalibrationProfile(null)).toBe(true);
      expect(exportSheet()).toContain('Studio PROV');
      approveProfile();
      expect(exportSheet()).toContain('Studio PROV');
      const resaved = structuredClone(project.snapshot);
      studio2Vault.clearStaleApprovals(resaved);
      expect(resaved.doc.prod4).toEqual({ holes: { SS10: { ...original, approved: false, confirmation: null } } });
    }
    testCut();
    expect(setActiveCalibrationProfile('b')).toBe(true);
    expect(setActiveCalibrationProfile('a')).toBe(true);
    expect(exportSheet()).toContain('Studio PROV');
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
    expect(JSON.parse(before)).toEqual(original);
    expect(JSON.parse(storage.get(STUDIO2_VAULT_STORAGE_KEY)!)).toEqual({ version: 1, studio2Designs: [design(2)] });
  });

  it('protects existing and new revisions from a V1 tab rewriting the legacy key', () => {
    storage.set(WORKSPACE_VAULT_STORAGE_KEY, JSON.stringify({ version: 1, unknown: 9, studio2Designs: [design()] }));
    expect(studio2Vault.read().designs).toEqual([design()]);
    expect(JSON.parse(storage.get(WORKSPACE_VAULT_STORAGE_KEY)!)).toEqual({ version: 1, unknown: 9 });
    storage.set(WORKSPACE_VAULT_STORAGE_KEY, JSON.stringify({ version: 1, htvDesigns: [] }));
    expect(studio2Vault.save(design(2), 'rev1')).toBe('ok');
    storage.set(WORKSPACE_VAULT_STORAGE_KEY, JSON.stringify({ version: 1, settings: { defaultStoneSize: 'SS16' } }));
    const vault = readWorkspaceVault();
    expect(vault.settings.defaultStoneSize).toBe('SS16');
    const backup = createWorkspaceBackup({ createdAt: time(2), rhinestoneDesigns: [], ...vault });
    expect(backup.version).toBe(2);
    expect(() => parseWorkspaceBackup(JSON.stringify({ ...backup, studio2Designs: undefined }))).toThrow(/design lists/);
    expect(parseWorkspaceBackup(serializeWorkspaceBackup(backup)).backup.studio2Designs).toEqual([design(2)]);
    expect(parseWorkspaceBackup(JSON.stringify({ ...backup, version: 1 })).backup.studio2Designs).toEqual([design(2)]);
    storage.set(STUDIO2_VAULT_STORAGE_KEY, '{"version":99}');
    expect(studio2Vault.save(design(3), 'rev2')).toBe('damaged');
    expect(storage.get(STUDIO2_VAULT_STORAGE_KEY)).toBe('{"version":99}');
  });

  it('does not drop the embedded copy when there is no space to migrate', () => {
    const legacy = JSON.stringify({ version: 1, studio2Designs: [design()] });
    storage.set(WORKSPACE_VAULT_STORAGE_KEY, legacy);
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    expect(studio2Vault.read().designs).toEqual([design()]);
    expect(studio2Vault.save(design(2), 'rev1')).toBe('failed');
    expect(storage.get(WORKSPACE_VAULT_STORAGE_KEY)).toBe(legacy);
    expect(storage.has(STUDIO2_VAULT_STORAGE_KEY)).toBe(false);
  });

  it('protects an embedded project from V1 while freeing enough space to migrate it', () => {
    const full = JSON.stringify({
      ...readWorkspaceVault(), studio2Designs: [design()], htvDesigns: [{ name: 'x'.repeat(5_000) }],
    });
    storage.set(WORKSPACE_VAULT_STORAGE_KEY, full);
    vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
      const other = [...storage].reduce((n, [k, v]) => k === key ? n : n + v.length, 0);
      if (other + value.length > full.length) throw new DOMException('full', 'QuotaExceededError');
      storage.set(key, value);
    });
    const before = readWorkspaceVault();
    expect(JSON.parse(storage.get(WORKSPACE_VAULT_STORAGE_KEY)!)).toMatchObject({ version: 2, studio2Designs: [design()] });
    expect(storage.has(STUDIO2_VAULT_STORAGE_KEY)).toBe(false);
    expect(writeWorkspaceVault({ ...before, htvDesigns: [] }, before)).toBe(true);
    expect(studio2Vault.read().designs).toEqual([design()]);
    expect(JSON.parse(storage.get(STUDIO2_VAULT_STORAGE_KEY)!)).toEqual({ version: 1, studio2Designs: [design()] });
    expect(JSON.parse(storage.get(WORKSPACE_VAULT_STORAGE_KEY)!)).toEqual({ ...JSON.parse(full), studio2Designs: undefined, htvDesigns: [] });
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

  it('syncs both sides of artwork without photos, previews or approval and transfers the full project by file', async () => {
    const local = design();
    const photo = 'data:image/jpeg;base64,QUJD';
    const thumb = 'data:image/png;base64,VEhVTUI=';
    const artwork = 'data:image/png;base64,QVJU';
    local.snapshot.assets = { shirt: photo, preview: thumb, motif: artwork };
    const doc = local.snapshot.doc;
    const layer = { ...doc.objects[0], type: 'image', image: 'motif' };
    doc.objects[0].sources = { items: [layer] };
    Object.assign(doc, {
      name: 'data:image/tryck', photo: 'shirt', photoW: 180, photoRatio: 1.3,
      photoMap5: { photo: 'shirt' }, photoPreview: thumb,
      otherSide: { w: 200, h: 150, dx: 4, dy: 8, objects: [layer] },
      prod4: { holes: { SS10: { d: 3.42, approved: true, confirmation: 'measured' } } },
    });
    expect(studio2Vault.save(local, null)).toBe('ok');
    vi.stubEnv('NEXT_PUBLIC_SYNC_ENABLED', '1');
    const upload = vi.fn(async () => {});
    const deps = { ...createBrowserSyncDeps(), putItem: upload, fetchManifest: async () => [] };
    expect((await syncOnce(deps)).status).toBe('ok');
    const wire = readLocalItemData('studio2', 'project')!;
    expect(upload).toHaveBeenCalledWith('studio2', 'project', time(1), wire, '');
    expect(wire).not.toContain(photo);
    expect(wire).not.toContain(thumb);
    const outgoing = JSON.parse(wire);
    expect(isStudio2Project(outgoing.snapshot)).toBe(true);
    expect(outgoing.snapshot.assets).toEqual({ motif: artwork });
    expect(outgoing.snapshot.doc).toMatchObject({
      name: doc.name, kind: 'blank', zone: 'work', photoExcluded: true, otherSide: { dx: 4, dy: 8 },
      prod4: { holes: { SS10: { d: 3.42, approved: false, confirmation: null } } },
    });
    expect(studio2Vault.phase('project', 'rev1')).toBe('ok');
    expect(studio2Vault.read().designs).toEqual([local]);
    const file = createWorkspaceBackup({
      createdAt: time(2), rhinestoneDesigns: [], htvDesigns: [], studio2Designs: studio2Vault.read().designs,
    });
    expect((await syncOnce({
      ...deps,
      fetchManifest: async () => [{ kind: 'studio2', id: 'project', updatedAt: time(2), deleted: false }],
      getItem: async () => ({ updatedAt: time(2), data: JSON.stringify(design(2)) }),
    })).status).toBe('conflict');
    expect(studio2Vault.conflicts()[0].data).toEqual(local.snapshot);
    storage.clear();
    const restored = await restoreWorkspaceBackup(parseWorkspaceBackup(serializeWorkspaceBackup(file)).backup, {
      read: readWorkspaceVault, write: writeWorkspaceVault, repository: { get: vi.fn(), save: vi.fn() },
    });
    expect(restored.failed).toEqual([]);
    const snapshot = studio2Vault.read().designs[0].snapshot;
    expect(snapshot.assets.shirt).toBe(photo);
    expect(snapshot.doc.prod4).toMatchObject({ holes: { SS10: { approved: false, d: 3.42 } } });
  });

  it('restores a full photo backup after the same revision arrived by sync, without overwriting edits', async () => {
    const full = design();
    full.snapshot.assets.shirt = 'data:image/jpeg;base64,QUJD';
    Object.assign(full.snapshot.doc, { kind: 'tee', photo: 'shirt', photoW: 180, photoRatio: 1.3 });
    const remote = studio2ForSync(full);
    const file = createWorkspaceBackup({ createdAt: time(2), rhinestoneDesigns: [], htvDesigns: [], studio2Designs: [full] });
    const ops = { read: readWorkspaceVault, write: writeWorkspaceVault, repository: { get: vi.fn(), save: vi.fn() } };
    const restore = () => restoreWorkspaceBackup(parseWorkspaceBackup(serializeWorkspaceBackup(file)).backup, ops);
    expect(applyRemoteItem('studio2', 'project', JSON.stringify(remote), time(1))).toBe(true);
    expect((await restore()).summary.updatedStudio2).toBe(1);
    expect(studio2Vault.read().designs).toEqual([full]);
    expect(readLocalItemData('studio2', 'project')).toBe(JSON.stringify(remote));
    expect((await restore()).summary.keptNewer).toBe(1);
    expect(studio2Versions([full], [{ entry: remote, baseToken: 'rev1' }])).toEqual([{ entry: full, inBackup: true, retry: false }]);
    expect(studio2Versions([remote], [{ entry: full, baseToken: null }])).toEqual([{ entry: full, inBackup: false, retry: true }]);
    const stale = { ...remote, updatedAt: time(2), revision: 2, revisionId: 'stale' };
    expect(studio2Vault.save(stale, 'rev1')).toBe('conflict');
    storage.clear();
    expect(studio2Vault.save(remote, null)).toBe('ok');
    expect(studio2Vault.save(full, null)).toBe('ok');
    expect(studio2Vault.read().designs).toEqual([full]);
    storage.clear();
    const edited = structuredClone(remote);
    edited.snapshot.doc.objects[0].x = 20;
    expect(studio2Vault.save(edited, null)).toBe('ok');
    expect((await restore()).summary.keptNewer).toBe(1);
    expect(studio2Vault.read().designs).toEqual([edited]);
    storage.clear();
    expect(studio2Vault.save(remote, null)).toBe('ok');
    const deps = { ...createBrowserSyncDeps(), putItem: vi.fn() };
    await syncOnce({ ...deps, fetchManifest: async () => [] });
    const result = await syncOnce({
      ...deps, fetchManifest: async () => [{ kind: 'studio2', id: 'project', updatedAt: time(2), deleted: false }],
      getItem: async () => {
        await restore();
        return { updatedAt: time(2), data: JSON.stringify(design(2)) };
      },
    });
    expect(result.status).toBe('conflict');
    expect(studio2Vault.conflicts()[0].data).toEqual(full.snapshot);
    expect(studio2Vault.read().designs).toEqual([design(2)]);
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
      const duplicate = design(2);
      duplicate.snapshot.doc.objects[1].id = duplicate.snapshot.doc.objects[0].id;
      for (const body of [JSON.stringify(duplicate), JSON.stringify(design(3)), JSON.stringify({ ...design(2), designId: 'other' }), '{']) {
        await expect(deps.putItem('studio2', 'project', time(2), body, time(1))).rejects.toThrow(/422/);
        expect(await deps.getItem('studio2', 'project')).toEqual({ updatedAt: time(1), data: JSON.stringify(item) });
      }
      await expect(
        deps.putItem('studio2', 'project', time(3), JSON.stringify(design(3)), time(2))
      ).rejects.toThrow();
      storage.clear();
      expect(await syncOnce(deps)).toMatchObject({ status: 'ok', failed: 0 });
      expect(studio2Vault.read().designs).toEqual([item]);
      const skewed = { ...design(2), updatedAt: '2026-12-19T10:11:00.000Z' };
      expect(studio2Vault.save(skewed, 'rev1')).toBe('ok');
      for (let retry = 0; retry < 3; retry++) {
        expect(await syncOnce(deps)).toMatchObject({ status: 'clock', failed: 1, pushed: 0 });
        expect(await deps.getItem('studio2', 'project')).toEqual({ updatedAt: time(1), data: JSON.stringify(item) });
      }
      expect(studio2Vault.conflicts()).toHaveLength(0);
      const later = createBrowserSyncDeps(async (url, init) =>
        handleSync(new Request(new URL(String(url), 'https://local.test'), init), env, fetch, () => time(7))
      );
      expect(await syncOnce(later)).toMatchObject({ status: 'ok', failed: 0, pushed: 1 });
      storage.clear();
      expect(await syncOnce(later)).toMatchObject({ status: 'ok', failed: 0 });
      expect(studio2Vault.read().designs).toEqual([skewed]);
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
    expect(preserveConflict('studio2:project', time(3), JSON.stringify(design()))).toBe(true);
    expect(studio2Vault.conflicts()).toHaveLength(1);
    const { backup } = createConflictBackup(savedConflicts(), time(2), 'Kopia', () => 'copy1');
    expect(backup.studio2Designs?.[0]).toMatchObject({
      designId: 'copy1',
      snapshot: { doc: { name: 'Kopia · Hjärta 1' } },
    });
  });
});
