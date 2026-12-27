import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHtvTextLayer, createHtvVectorLayer, DEFAULT_HTV_STATE, htvReducer, type HtvState } from '../app/htv/HtvState';
import { checkedHtvDesign, parseHtvDesign } from '../app/htv/htvDesignFile';
import { buildHtvDesignEntry, deserializeHtvState, isHtvDesignEntry, readWorkspaceVault, writeWorkspaceVault } from '../app/lib/workspaceVault';
import { createWorkspaceBackup, parseWorkspaceBackup, mergeWorkspaceBackup } from '../app/lib/workspaceBackup';
import { applyRemoteItem } from '../app/lib/sync/localItems';
import { htvRevision, saveHtvProject } from '../app/htv/htvProject';
import { listHtvDrafts, recordHtvEdit, retireHtvDraft } from '../app/htv/useHtvDraft';

function project(text: string): HtvState {
  return htvReducer({ ...DEFAULT_HTV_STATE, projectName: text }, { type: 'ADD_LAYERS', layers: [
    createHtvTextLayer({ id: 'txt', text, name: text, fontId: 'archivo-black' }),
  ] });
}
function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value),
    removeItem: (key: string) => map.delete(key),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() { return map.size; },
  };
}
beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('sessionStorage', memoryStorage());
});
afterEach(() => vi.unstubAllGlobals());

it.each([119, 120, 121, 126])('reopens SVG imports with %i-character names, including copies', (count) => {
  const layer = createHtvVectorLayer({
    id: 'svg', sourceKind: 'svg-upload', name: 'Sommar'.repeat(21).slice(0, count),
    naturalWidthMm: 50, naturalHeightMm: 10, x: 15, y: -14, rotationDeg: 37, placementId: 'left-chest',
    polylines: [{ closed: true, points: [{x: 0,y: 0}, {x: 50,y: 0}, {x: 20,y: 10}] }],
  });
  const state = htvReducer({ ...DEFAULT_HTV_STATE, layers: [layer] }, { type: 'DUPLICATE_LAYERS', ids: ['svg'] });
  expect(layer.name).toHaveLength(Math.min(count, 120));
  expect(state.layers[1]!.name.length).toBeLessThanOrEqual(120);
  const parsed = parseHtvDesign(checkedHtvDesign(state)!);
  expect(parsed.ok && parsed.state.layers).toEqual(state.layers);
});
it('does not offer a download that the importer would refuse', () => {
  expect(checkedHtvDesign(project('a'.repeat(501)))).toBeNull();
});
it('respects locked and invisible layers in a mixed deletion, including undo', () => {
  const locked = createHtvTextLayer({ id: 'locked', locked: true });
  const hidden = createHtvTextLayer({ id: 'hidden', visible: false });
  const start = { ...project('Ada'), layers: [locked, hidden, ...project('Ada').layers], selectedLayerIds: new Set(['locked', 'txt', 'hidden']) };
  expect(htvReducer(start, { type: 'DELETE_LAYERS', ids: ['locked'] })).toBe(start);
  const remaining = htvReducer(start, { type: 'DELETE_LAYERS', ids: ['locked', 'hidden', 'txt'] });
  expect(remaining.layers).toEqual([locked, hidden]);
  expect(remaining.selectedLayerIds).toEqual(new Set(['locked', 'hidden']));
  expect(htvReducer(remaining, { type: 'UNDO' }).layers).toEqual(start.layers);
});
it('skips a broken snapshot during backup restore and sync, without losing other entries', () => {
  const original = buildHtvDesignEntry(project('Åsa'));
  const good = buildHtvDesignEntry(project('Ada'));
  const newer = { ...original, updatedAt: '2099-02-01T00:00:00Z' };
  const backup = createWorkspaceBackup({ createdAt: newer.updatedAt, rhinestoneDesigns: [], htvDesigns: [newer, good] });
  expect(writeWorkspaceVault({ ...readWorkspaceVault(), htvDesigns: [original] })).toBe(true);
  for (const field of [
    { history: undefined }, { history: { past: [], future: [{ layers: [null], selectedLayerIds: [] }] } },
    { selectedLayerIds: {} }, { canvas: { zoom: -2 } }, { garment: {} },
    { layers: [{...original.snapshot.layers[0], scale: 0}] },
  ]) {
    const invalid = { ...newer, snapshot: { ...newer.snapshot, ...field } };
    expect(isHtvDesignEntry(invalid)).toBe(false);
    const parsed = parseWorkspaceBackup(JSON.stringify({ ...backup, htvDesigns: [invalid, good] }));
    expect(parsed.skippedCount).toBe(1);
    const merged = mergeWorkspaceBackup({ rhinestoneDesigns: [], htvDesigns: [original] }, parsed.backup);
    expect(merged.htvDesigns).toEqual([original, good]);
    expect(merged.summary).toMatchObject({ addedHtv: 1, updatedHtv: 0 });
    expect(applyRemoteItem('htv', original.designId, JSON.stringify(invalid), newer.updatedAt)).toBe(false);
    expect(deserializeHtvState(readWorkspaceVault().htvDesigns[0]!.snapshot).projectName).toBe('Åsa');
  }
});
it('keeps both revisions even for stale tabs with identical timestamps or a deleted original', () => {
  const original = buildHtvDesignEntry(project('V1'));
  const updated = { ...buildHtvDesignEntry(project('B'), original), updatedAt: original.updatedAt };
  expect(writeWorkspaceVault({ ...readWorkspaceVault(), htvDesigns: [updated] })).toBe(true);
  const result = saveHtvProject(project('A'), htvRevision(original), true);
  expect(result?.conflict).toBe(true);
  expect(result?.entry.designId).not.toBe(original.designId);
  expect(readWorkspaceVault().htvDesigns.map(d => d.name)).toEqual(['A · kopia', 'B']);
  expect(saveHtvProject(project('B2'), htvRevision(updated), true)?.conflict).toBe(false);
  expect(writeWorkspaceVault({ ...readWorkspaceVault(), htvDesigns: [] })).toBe(true);
  expect(saveHtvProject(project('C'), htvRevision(updated), true)?.conflict).toBe(true);
});
it('keeps drafts per editing session and document even when loading other projects with history', () => {
  const heart = project('Hjärta');
  const second = project('Hexagon');
  expect(recordHtvEdit('one', DEFAULT_HTV_STATE, heart)).toBe(true);
  for (const name of ['B', 'C', 'D']) {
    const opened = project(name);
    expect(recordHtvEdit(name, opened, { ...opened, selectedLayerIds: new Set() })).toBe(true);
  }
  expect(listHtvDrafts().map(d => d.state.projectName)).toEqual(['Hjärta']);
  expect(recordHtvEdit('two', DEFAULT_HTV_STATE, second)).toBe(true);
  expect(listHtvDrafts()).toHaveLength(2);
  retireHtvDraft('two');
  expect(listHtvDrafts().map(d => d.state.projectName)).toEqual(['Hjärta']);
  localStorage.setItem('rt-htv-draft-v1', checkedHtvDesign(project('Legacy'))!);
  expect(listHtvDrafts().map(d => d.state.projectName)).toContain('Legacy');
});

it('protects a locked layer from the inspector and multi-edit commands without adding undo steps', () => {
  const locked = createHtvTextLayer({ id: 'locked', locked: true });
  const state = { ...DEFAULT_HTV_STATE, layers: [locked] };
  const updates = { scale: 4, rotationDeg: 45, colorId: 'red' };
  expect(htvReducer(state, {type:'UPDATE_LAYER', id:'locked', updates})).toBe(state);
  expect(htvReducer(state, {type:'UPDATE_LAYERS', ids:['locked'], updates})).toBe(state);
  expect(htvReducer(state, {type:'BATCH_UPDATE_LAYERS', updates:[{id:'locked', updates}]})).toBe(state);
  expect(htvReducer(state, {type:'APPLY_COLOR_PALETTE', colorIds:['red']})).toBe(state);
  const mixed = htvReducer({...state, layers:[locked, createHtvTextLayer({id:'free'})]}, {type:'UPDATE_LAYERS', ids:['locked','free'], updates});
  expect(mixed.layers[0]).toBe(locked);
  expect(mixed.layers[1]).toMatchObject(updates);
  expect(htvReducer(state,{type:'UPDATE_LAYER', id:'locked', updates:{locked:false}}).layers[0]!.locked).toBe(false);
});
