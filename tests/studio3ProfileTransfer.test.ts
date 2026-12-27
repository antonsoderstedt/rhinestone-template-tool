/** @vitest-environment jsdom */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createProject, profile } from '../app/studio3/project';
import { emptyWorkshop } from '../app/studio3/production/materials';
import { loadWorkshop, saveWorkshop } from '../app/studio3/production/local';
import { createBackup, restore, snapshot, favoriteIds } from '../app/studio3/profile/transfer';
import { parseProfile, profileFormat, type Portable } from '../app/studio3/profile/file';
import { parseStyleProfile, readStyleProfile } from '../app/studio3/ideas/styleProfile';
import { originalFile, restoreReferences } from '../app/studio3/ideas/board';
import { upload } from '../app/studio3/ideas/pictures';
import { restoreDrafts } from '../app/studio3/storage';

vi.mock('../app/studio3/storage',()=>({restoreDrafts:vi.fn(),filename:(s:string)=>s}));
vi.mock('../app/studio3/ideas/board', async (original)=>({
  ...await original<typeof import('../app/studio3/ideas/board')>(),
  restoreReferences:vi.fn(),originalFile:vi.fn(),
}));
vi.mock('../app/studio3/ideas/pictures',()=>({
  upload:vi.fn(async()=>({preview:'local'})),
  makeThumbnail:vi.fn(async()=> 'data:image/webp;base64,eA=='),
}));

const selected={projects:true,style:true,workshop:true,favorites:true,references:true};
const data:Portable={
  format:profileFormat,projects:[createProject()],
  workshop:{material:profile.id,data:{...emptyWorkshop(),reserve:19}},
  favorites:['new','shared'],
  style:parseStyleProfile({version:1,count:1,palette:['#411098'],contrast:.4,density:.5,detail:.6}),
  references:[{name:'Mine',group:'All',favorite:true,tags:['a','b'],file:'data:image/jpeg;base64,eA=='}],
};
const current=()=>true;

beforeEach(()=>{
  const store=new Map([['studio3.library.favorites.v1',JSON.stringify(['old','shared'])]]);
  vi.stubGlobal('localStorage',{
    getItem:(k:string)=>store.get(k) ?? null,
    setItem:(k:string,v:string)=>store.set(k,v),
  });
});
afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks();});

it('does not touch private photos or projects unless selected', async()=>{
  const raw=await createBackup({...selected,projects:false,references:false,style:false},data.projects!,[],current);
  expect(Object.keys(parseProfile(raw!)).sort()).toEqual(['favorites','format','workshop']);
  expect(originalFile).not.toHaveBeenCalled();
  const done=vi.fn();
  await restore({data,selected:{...selected,projects:false,references:false},local:snapshot()},current,done);
  expect(restoreDrafts).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(favoriteIds()).toEqual(['old','shared','new']);
  expect(readStyleProfile()).toEqual(data.style);
  expect(loadWorkshop(localStorage).value.reserve).toBe(19);
});

it('decodes references before writes, reports a committed project batch if board storage fails',async()=>{
  const done=vi.fn(), options={selected,data,local:snapshot()};
  vi.mocked(upload).mockRejectedValueOnce(Error('Invalid'));
  await expect(restore(options,current,done)).rejects.toThrow('Invalid');
  expect(restoreDrafts).not.toHaveBeenCalled();
  expect(done).not.toHaveBeenCalled();
  vi.mocked(restoreReferences).mockRejectedValueOnce(Error('Quota'));
  await expect(restore(options,current,done)).rejects.toThrow('Quota');
  const entry=vi.mocked(restoreReferences).mock.calls[0][0][0];
  expect(entry.file.type).toBe('image/jpeg');
  expect(entry.card.tags).toEqual(['a','b']);
  expect(entry.card.id).toBeTruthy();
  expect(done.mock.calls).toEqual([['projects']]);
  expect(loadWorkshop(localStorage).raw).toBeNull();
});

it('does not replace a newer inventory or write after cancellation',async()=>{
  const done=vi.fn(), options={selected,data,local:snapshot()};
  saveWorkshop(localStorage,null,emptyWorkshop());
  await restore(options,()=>false,done);
  expect(upload).not.toHaveBeenCalled();
  await expect(restore(options,current,done)).rejects.toThrow('har ändrats');
  expect(restoreDrafts).not.toHaveBeenCalled();
  expect(done).not.toHaveBeenCalled();
});
