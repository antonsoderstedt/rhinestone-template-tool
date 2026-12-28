/** @vitest-environment jsdom */
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Projects } from '../app/studio3/Panels';
import { createProject } from '../app/studio3/project';
import { profileFormat } from '../app/studio3/profile/file';
import { download, listDrafts, restoreDrafts, type Draft } from '../app/studio3/storage';
import { listReferences, restoreReferences, type Reference } from '../app/studio3/ideas/board';

vi.mock('../app/studio3/storage',async (original)=>({
  ...await original<typeof import('../app/studio3/storage')>(),
  download:vi.fn(), listDrafts:vi.fn(), restoreDrafts:vi.fn(), filename:(s:string)=>s,
}));
vi.mock('../app/studio3/ideas/board',async (original)=>({
  ...await original<typeof import('../app/studio3/ideas/board')>(),
  listReferences:vi.fn(), restoreReferences:vi.fn(),
}));
vi.mock('../app/studio3/ideas/pictures',()=>({
  upload:vi.fn(async()=>({ preview:'local' })),
  makeThumbnail:vi.fn(async()=> 'data:image/webp;base64,eA=='),
}));
vi.mock('../app/studio3/preview/GroundArt',()=>({ default:()=>null }));

const profile={
  format:profileFormat,
  projects:[{...createProject(),name:'Min import'}],
  favorites:['hjärta','fjäril'],
  references:[{name:'Bild',group:'Mina',tags:[],favorite:false,file:'data:image/png;base64,eA=='}],
};
beforeEach(()=>{
  const drafts:Draft[]=[], cards:Reference[]=[];
  vi.mocked(listDrafts).mockImplementation(async()=>drafts.slice());
  vi.mocked(listReferences).mockImplementation(async()=>cards.slice());
  vi.mocked(restoreDrafts).mockImplementation(async projects=>{
    drafts.push(...projects.map((project,i)=>({project,key:'key'+i,changed:1,revision:'first'})));
  });
  vi.mocked(restoreReferences).mockImplementation(async entries=>{
    cards.push(...entries.map(entry=>entry.card));
  });
  const store=new Map<string,string>();
  vi.stubGlobal('localStorage',{
    getItem:(k:string)=>store.get(k) ?? null,
    setItem:(k:string,v:string)=>store.set(k,v),
  });
  Object.defineProperties(HTMLDialogElement.prototype,{
    showModal:{configurable:true,value:function(this:HTMLDialogElement){this.open=true;}},
    close:{configurable:true,value:function(this:HTMLDialogElement){this.open=false;}},
  });
});
afterEach(()=>{
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  Reflect.deleteProperty(HTMLDialogElement.prototype,'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype,'close');
});

async function load() {
  render(createElement(Projects,{p:createProject(),open:vi.fn()}));
  fireEvent.click(screen.getByRole('button',{name:'Flytta profil'}));
  const modal=screen.getByRole('dialog');
  const ui=within(modal);
  const button=(name:string)=>ui.getByRole('button',{name}) as HTMLButtonElement;
  const option=(name:RegExp)=>ui.getByRole('checkbox',{name}) as HTMLInputElement;
  await ui.findByRole('button',{name:'Hämta profilfil'});
  fireEvent.click(button('Läs profil'));
  const file={size:1200,text:async()=>JSON.stringify(profile)};
  fireEvent.change(ui.getByLabelText('Läs Studio 3-profil'),{target:{files:[file]}});
  await ui.findByRole('button',{name:'Importera valda delar'});
  for(const label of [/^Projekt/,/^Biblioteksfavoriter/,/^Inspirationsbilder/]) fireEvent.click(option(label));
  fireEvent.click(button('Importera valda delar'));
  return {modal,ui,button,option};
}

it('reloads projects, references and favourites on the save tab without selecting personal content',async()=>{
  const {ui,button,option}=await load();
  await ui.findByText(/Importen är klar/);
  fireEvent.click(button('Spara profil'));
  await ui.findByText('2 markerade motiv.');
  for(const label of [/^Projekt/,/^Biblioteksfavoriter/,/^Inspirationsbilder/]) expect(option(label).checked).toBe(false);
  fireEvent.click(option(/^Projekt/));
  expect(ui.getByText('Min import')).toBeTruthy();
  fireEvent.click(button('Hämta profilfil'));
  await ui.findByText(/Profilfilen är hämtad/);
  const backup=JSON.parse(String(vi.mocked(download).mock.calls[0][0]));
  expect(backup.projects.map((p:{name:string})=>p.name)).toEqual(['Midnight Denim','Min import']);
  expect(backup.references).toBeUndefined();
  expect(backup.favorites).toBeUndefined();
});

it('prevents escape, backdrop and button dismissal during a write, then shows partial results and reloads copies',async()=>{
  let rejectWrite!:(error:Error)=>void;
  vi.mocked(restoreReferences).mockImplementationOnce(()=>new Promise((_,reject)=>{rejectWrite=reject;}));
  const {modal,ui,button,option}=await load();
  await vi.waitFor(()=>expect(restoreReferences).toHaveBeenCalledTimes(1));
  expect(button('Stäng').disabled).toBe(true);
  fireEvent.click(button('Stäng'));
  fireEvent.click(modal);
  expect(fireEvent(modal,new Event('cancel',{cancelable:true}))).toBe(false);
  expect(screen.getByRole('dialog')).toBe(modal);
  await act(async()=>rejectWrite(Error('Bildlagret fullt')));
  expect((await ui.findByRole('alert')).textContent).toContain('Bildlagret fullt');
  expect(ui.getByText('Inläst · projekt')).toBeTruthy();
  expect(option(/^Projekt/).disabled).toBe(true);
  expect(button('Stäng').disabled).toBe(false);
  fireEvent.click(button('Spara profil'));
  await ui.findByRole('button',{name:'Hämta profilfil'});
  fireEvent.click(option(/^Projekt/));
  expect(ui.getByText('Min import')).toBeTruthy();
  expect(ui.queryByRole('checkbox',{name:/^Inspirationsbilder/})).toBeNull();
  fireEvent.click(button('Stäng'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('refuses a stale selection at export and shows the newly committed revision',async()=>{
  const {ui,button,option}=await load();
  await ui.findByText(/Importen är klar/);
  fireEvent.click(button('Spara profil'));
  await ui.findByText('2 markerade motiv.');
  fireEvent.click(option(/^Projekt/));
  const updated={key:'key0',revision:'second',changed:2,project:{...createProject(),name:'Ny från annan flik'}};
  vi.mocked(listDrafts).mockResolvedValue([updated]);
  fireEvent.click(button('Hämta profilfil'));
  await ui.findByText(/Sparade projekt ändrades/);
  expect(download).not.toHaveBeenCalled();
  await ui.findByText('Ny från annan flik');
  fireEvent.click(button('Hämta profilfil'));
  await ui.findByText(/Profilfilen är hämtad/);
  expect(JSON.parse(String(vi.mocked(download).mock.calls[0][0])).projects[1].name).toBe(updated.project.name);
});
