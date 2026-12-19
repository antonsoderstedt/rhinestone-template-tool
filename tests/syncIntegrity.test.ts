import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createBrowserSyncDeps, syncOnce, type SyncDeps } from '../app/lib/sync/syncClient';
import { readWorkspaceVault, writeWorkspaceVault, WORKSPACE_VAULT_STORAGE_KEY } from '../app/lib/workspaceVault';
import { getSyncSnapshot, runSyncNow } from '../app/lib/sync/syncStore';

const time = (n: number) => '2026-12-19T10:0' + n + ':00.000Z';
const design = (n: number) => ({ designId: 'tee', name: 'v'+n, updatedAt: time(n), snapshot: { n } });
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
  vi.stubGlobal('fetch',async()=>Response.json({items:[],ok:true}));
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
