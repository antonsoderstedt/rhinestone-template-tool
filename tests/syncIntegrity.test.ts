import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createBrowserSyncDeps, syncOnce, type SyncDeps } from '../app/lib/sync/syncClient';
import { DEFAULT_HTV_STATE } from '../app/htv/HtvState';
import { buildHtvDesignEntry, readWorkspaceVault, writeWorkspaceVault, WORKSPACE_VAULT_STORAGE_KEY } from '../app/lib/workspaceVault';
import { getSyncSnapshot, runSyncNow } from '../app/lib/sync/syncStore';

const time = (n: number) => '2026-12-19T10:0' + n + ':00.000Z';
const design = (n: number) => ({ ...buildHtvDesignEntry({ ...DEFAULT_HTV_STATE, projectName: 'v'+n }), designId: 'tee', createdAt: time(1), updatedAt: time(n) });
const save = (n: number) => writeWorkspaceVault({ ...readWorkspaceVault(), htvDesigns: [design(n) as never] });
const data = new Map<string,string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key:string)=>data.get(key)??null,
    setItem: (key:string,value:string)=>data.set(key,value),
    removeItem: (key:string)=>data.delete(key),
    key: (i:number)=>[...data.keys()][i]??null,
    get length(){return data.size},
  });
});
afterEach(() => vi.unstubAllGlobals());

function round(): SyncDeps {
  return {
    ...createBrowserSyncDeps(),
    fetchManifest: async()=>[{kind:'htv',id:'tee',deleted:false,updatedAt:time(2)}],
    getItem: async()=>({updatedAt:time(2),data:JSON.stringify(design(2))}),
    putItem: vi.fn(async()=>{}),
  };
}
it('never interprets damaged data as deletion or overwrites it', async()=>{
  const deps=round();
  await syncOnce(deps);
  data.set(WORKSPACE_VAULT_STORAGE_KEY,'{');
  expect((await syncOnce(deps)).status).not.toBe('ok');
  expect(deps.putItem).not.toHaveBeenCalledWith('htv','tee',expect.anything(),null);
  expect(save(3)).toBe(false);
  expect(data.get(WORKSPACE_VAULT_STORAGE_KEY)).toBe('{');
});
it('recovers missing storage without a deletion request',async()=>{
  const deps=round();
  await syncOnce(deps);
  data.delete(WORKSPACE_VAULT_STORAGE_KEY);
  expect((await syncOnce(deps)).pulled).toBe(1);
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v2');
});
it('preserves a newer local save during a pull, including on retry', async()=>{
  save(1);
  const deps=round();
  const get=deps.getItem;
  deps.getItem=async(k,i)=>{save(3);return get(k,i)};
  expect((await syncOnce(deps)).status).toBe('conflict');
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v3');
  expect(deps.loadSynced()['htv:tee']).not.toBe(time(3));
  deps.getItem=get;
  await syncOnce(deps);
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v3');
  expect([...data.values()].join('')).toContain('v2');
});
it('does not acknowledge an upload that the server rejected', async()=>{
  save(3);
  const deps=round();
  deps.putItem=createBrowserSyncDeps(async()=>new Response(null,{status:409})).putItem;
  const result=await syncOnce(deps);
  expect(result.status).toBe('conflict');
  expect(result.pushed).toBe(0);
  expect(deps.loadSynced()['htv:tee']).toBeUndefined();
});
it('retries after temporary failures and does not report success when the lock was busy',async()=>{
  vi.stubGlobal('navigator',{onLine:true,locks:{request:async(_n:string,_o:object,cb:(lock:unknown)=>void)=>cb(null)}});
  await runSyncNow(true);
  expect(getSyncSnapshot().phase).toBe('pending');
  vi.stubGlobal('navigator',{onLine:true});
  vi.stubGlobal('fetch',async()=>new Response(null,{status:500}));
  await runSyncNow(true);
  expect(getSyncSnapshot().phase).toBe('error');
  vi.stubGlobal('fetch',async(url:string, init?:RequestInit)=>init?.method === 'PUT'
    ? Response.json({ok:true,updatedAt:new URL(url,'https://test').searchParams.get('updatedAt')})
    : Response.json({items:[]}));
  await runSyncNow(true);
  expect(getSyncSnapshot().phase).toBe('ok');
});
it('refuses a stale workspace write and requires a readback',()=>{
  const base=readWorkspaceVault();
  save(1);
  expect(writeWorkspaceVault({...base,htvDesigns:[]},base)).toBe(false);
  vi.spyOn(localStorage,'setItem').mockImplementation(()=>{});
  expect(save(2)).toBe(false);
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v1');
});

it('never upgrades a corrupt profile into measured SS10 holes', () => {
  const damaged = { ...readWorkspaceVault(), calibrationProfiles: [{
    id: 'flock', name: 'Flock', approvedAt: time(1), createdAt: time(1), updatedAt: time(1),
    materialProfileId: 'magic-flock-cricut-maker', overrides: [{ holeDiameterMm: -1 }],
  }] };
  localStorage.setItem(WORKSPACE_VAULT_STORAGE_KEY, JSON.stringify(damaged));
  expect(readWorkspaceVault().calibrationProfiles[0]?.approvedAt).toBeUndefined();
  expect(writeWorkspaceVault(readWorkspaceVault())).toBe(false);
  expect(localStorage.getItem(WORKSPACE_VAULT_STORAGE_KEY)).toEqual(JSON.stringify(damaged));
});

it('compares legacy same-time edits once, then verifies a new local edit even with the same timestamp', async () => {
  const deps = round();
  const local = { ...design(2), name: 'Offline' };
  const saveOffline = () => writeWorkspaceVault({ ...readWorkspaceVault(), htvDesigns: [local as never] });
  saveOffline();
  deps.saveSynced({ 'htv:tee': time(2) });
  const get = vi.fn(deps.getItem);
  deps.getItem = get;
  expect(await syncOnce(deps)).toMatchObject({ status: 'conflict', pulled: 1 });
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v2');
  expect([...data.entries()].filter(([k]) => k.startsWith('rt-sync-conflict:'))[0]?.[1]).toBe(JSON.stringify(local));
  expect((await syncOnce(round())).status).toBe('ok');
  expect((await syncOnce(deps)).status).toBe('ok');
  expect(get).toHaveBeenCalledTimes(1);
  saveOffline();
  await syncOnce(deps);
  expect(get).toHaveBeenCalledTimes(2);
});

it('keeps the active design intact when an offline conflict copy cannot be written', async () => {
  const deps = round();
  save(2);
  deps.preserveConflict = () => false;
  deps.getItem = async () => ({ updatedAt: time(2), data: JSON.stringify({ ...design(2), name: 'Elsewhere' }) });
  expect(await syncOnce(deps)).toMatchObject({ status: 'partial', failed: 1, pulled: 0 });
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v2');
  expect(deps.loadSynced()['htv:tee']).toBeUndefined();
});

it('does not acknowledge a redirect or an unrelated upload receipt as success', async () => {
  const deps = round();
  save(3);
  deps.putItem = createBrowserSyncDeps(async () => new Response('<html>sign in</html>')).putItem;
  expect(await syncOnce(deps)).toMatchObject({ failed: 2, pushed: 0 });
  expect(deps.loadSynced()['htv:tee']).toBeUndefined();
  deps.putItem = createBrowserSyncDeps(async () => Response.json({ ok: true, updatedAt: time(1) })).putItem;
  expect(await syncOnce(deps)).toMatchObject({ failed: 2, pushed: 0 });
});

it('keeps both copies when a second tab edits the design before the download completes', async () => {
  const deps = round();
  save(2);
  deps.getItem = async () => {
    save(4);
    return { updatedAt: time(2), data: JSON.stringify({ ...design(2), name: 'Elsewhere' }) };
  };
  expect(await syncOnce(deps)).toMatchObject({ status: 'conflict', failed: 1 });
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v4');
  expect([...data.values()].join('')).toContain('Elsewhere');
});

it('handles same-time repeated conflicts without losing a version or duplicating a retry', async () => {
  const { preserveConflict, savedConflicts } = await import('../app/lib/sync/syncJournal');
  for (const payload of ['a','b','c','b','c']) expect(preserveConflict('htv:tee', time(3), payload)).toBe(true);
  expect(Object.values(savedConflicts())).toEqual(['a','b','c']);
});

it('recovers from a browser being offline without replacing its pending edits', async () => {
  vi.stubGlobal('navigator', { onLine: false });
  vi.stubGlobal('fetch', async () => { throw Error('offline'); });
  save(3);
  await runSyncNow(true);
  expect(getSyncSnapshot().phase).toBe('offline');
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v3');
  vi.stubGlobal('navigator', { onLine: true });
  const put = vi.fn();
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (init?.method !== 'PUT') return Response.json({ items: [] });
    put(init.body);
    return Response.json({ ok: true, updatedAt: new URL(url, 'https://test').searchParams.get('updatedAt') });
  });
  await runSyncNow(true);
  expect(getSyncSnapshot().phase).toBe('ok');
  expect(put).toHaveBeenCalledWith(JSON.stringify(design(3)));
});

it('preserves a legacy offline version before replacing it with a newer version', async () => {
  const deps = round();
  save(1);
  deps.saveSynced({ 'htv:tee': time(1) });
  expect(await syncOnce(deps)).toMatchObject({ status: 'conflict', pulled: 1 });
  expect(readWorkspaceVault().htvDesigns[0]?.name).toBe('v2');
  expect([...data.values()]).toContain(JSON.stringify(design(1)));
});

it('refuses to upload, delete or acknowledge a damaged local template snapshot', async () => {
  const deps = round();
  data.set('rhinestone-template-library', JSON.stringify({version:1, userTemplates:[{templateId:'a', snapshot:{}}]}));
  expect(await syncOnce(deps)).toMatchObject({ status: 'damaged', failed: 1 });
  expect(deps.putItem).not.toHaveBeenCalled();
  expect(deps.loadSynced()).toEqual({});
});

it('never silently discards a local design when a remote tombstone has the same time', async () => {
  save(2);
  const deps = round();
  deps.fetchManifest = async () => [{ kind: 'htv', id: 'tee', deleted: true, updatedAt: time(2) }];
  expect(await syncOnce(deps)).toMatchObject({ status: 'conflict', removedHere: 1 });
  expect([...data.values()]).toContain(JSON.stringify(design(2)));
});
