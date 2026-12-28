import { boardEntry, originalFile, restoreReferences, type Reference } from '../ideas/board';
import { upload, makeThumbnail } from '../ideas/pictures';
import { readStyleProfile, writeStyleProfile } from '../ideas/styleProfile';
import { loadWorkshop, saveWorkshop, workshopKey } from '../production/local';
import { profile, type Project } from '../project';
import { filename, restoreDrafts } from '../storage';
import { checkSize, encodeProfile, maxEntries, mergeFavorites, profileFormat, type Portable } from './file';
import { boardStorageKey } from '../ideas/pinterest';
import { loadSources, mergeSources, portableSources, writeSources, type SourceNote } from '../sources/data';
import { combineBoards, combineTechniques, savedBoards, savedTechniques, techniqueKey } from './collections';
import { saveOwnGarments, type OwnGarment } from './garments';

const favoritesKey = 'studio3.library.favorites.v1';
export const favoriteIds=()=>mergeFavorites([], JSON.parse(localStorage.getItem(favoritesKey) ?? '[]'));
export const snapshot=()=>({
  raw:localStorage.getItem(workshopKey),
  style:JSON.stringify(readStyleProfile()),
});
export type Sections = Record<Exclude<keyof Portable,'format'|'boards'|'techniques'|'garments'|'sources'>,boolean> &
  Partial<Record<'boards'|'techniques'|'garments'|'sources',boolean>>;

const dataURL = (file:File)=>new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onload=()=>resolve(String(reader.result));
  reader.onerror=()=>reject(Error('En bild kunde inte läsas.'));
  reader.readAsDataURL(file);
});

export async function createBackup(selected:Sections,projects:Project[],cards:Reference[],current:()=>boolean,garments:OwnGarment[]=[],shown?:SourceNote[]) {
  const data:Portable={format:profileFormat};
  if(selected.workshop) data.workshop={material:profile.id,data:loadWorkshop(localStorage).value};
  if(selected.style) {
    const style=readStyleProfile();
    if(!style) throw Error('Stilprofilen saknas. Välj bort den och försök igen.');
    data.style=style;
  }
  if(selected.favorites) data.favorites=favoriteIds();
  if(selected.boards) data.boards=savedBoards();
  if(selected.sources) {
    const snapshot=portableSources(loadSources());
    if(shown && JSON.stringify(snapshot)!==JSON.stringify(shown)) throw Error('Teknikbiblioteket har ändrats. Öppna Flytta profil igen och kontrollera vilka källor du vill skicka med.');
    data.sources=snapshot;
  }
  if(selected.techniques) data.techniques=savedTechniques();
  if((selected.projects && projects.length>maxEntries) || (selected.references && cards.length>maxEntries))
    throw Error('Välj upp till '+maxEntries+' projekt och '+maxEntries+' bilder per fil.');
  const encoder=new TextEncoder();
  let bytes=encoder.encode(JSON.stringify(data)).byteLength;
  if(selected.garments) {
    if(!garments.length || garments.length>maxEntries) throw Error('Välj 1–'+maxEntries+' plagg per fil.');
    for(const garment of garments) checkSize(bytes+=encoder.encode(JSON.stringify(garment)).byteLength);
    data.garments=garments;
  }
  if(selected.projects) {
    for(const p of projects) checkSize(bytes+=encoder.encode(JSON.stringify(p)).byteLength);
    data.projects=projects;
  }
  if(selected.references){
    data.references=[];
    for(const {id,name,group,tags,favorite,prompt,pin,technique} of cards) {
      if(!current()) return;
      const file=await originalFile(id);
      checkSize(bytes+=4*Math.ceil(file.size/3));
      data.references.push({name,group,tags,favorite,prompt,pin,technique,file:await dataURL(file)});
    }
  }
  if(current()) return encodeProfile(data);
}

type Restore = { selected:Sections; data:Portable; local:ReturnType<typeof snapshot> };
// Separate databases cannot share one IndexedDB transaction. Decode every
// selected reference first. Mark a group as restored only after commit.
export async function restore(
  {selected,data,local}:Restore, current:()=>boolean, done:(key:keyof Sections)=>void, startWriting?:()=>void
) {
  const entries:Parameters<typeof restoreReferences>[0]=[];
  if(selected.references) for(const image of data.references ?? []) {
    if(!current()) return;
    const [meta,encoded]=image.file.split(',');
    const type=meta.slice(5,-7);
    const bytes=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
    const file=new File([bytes], filename(image.name)+'.'+type.slice(6), {type});
    const thumb=await makeThumbnail((await upload(file)).preview);
    const card=boardEntry({...image,tags:image.tags.join(',')},thumb);
    entries.push({card,file});
  }
  if(!current()) return;
  const check=()=>{
    const now=snapshot();
    if((selected.workshop && local.raw!==now.raw) || (selected.style && local.style!==now.style))
      throw Error('Inställningarna har ändrats. Läs in filen igen innan du ersätter något.');
  };
  check();
  if(selected.favorites) favoriteIds();
  // Check capacity before writing any project. Merge with the latest local
  // values again after an asynchronous IndexedDB write in another section.
  if(selected.boards && data.boards) combineBoards(data.boards);
  if(selected.sources && data.sources) mergeSources(loadSources(),data.sources);
  if(selected.techniques && data.techniques) combineTechniques(data.techniques);
  // Decoding can still be cancelled. Keep the dialog open from the first
  // write until it can report precisely which groups were committed.
  startWriting?.();
  if(selected.projects && data.projects) {
    await restoreDrafts(data.projects);
    if (typeof window !== 'undefined') window.dispatchEvent(new Event('studio3:restored'));
    done('projects');
  }
  if(selected.garments && data.garments) {
    await saveOwnGarments(data.garments);
    done('garments');
  }
  if(entries.length) {
    await restoreReferences(entries);
    done('references');
  }
  check();
  if(selected.boards && data.boards) {
    localStorage.setItem(boardStorageKey,JSON.stringify(combineBoards(data.boards)));
    done('boards');
  }
  if(selected.sources && data.sources) {
    const existing=loadSources();
    writeSources(mergeSources(existing,data.sources),existing);
    done('sources');
  }
  if(selected.techniques && data.techniques) {
    localStorage.setItem(techniqueKey,JSON.stringify(combineTechniques(data.techniques)));
    done('techniques');
    if(typeof window!=='undefined') window.dispatchEvent(new Event(techniqueKey));
  }
  if(selected.favorites && data.favorites) {
    localStorage.setItem(favoritesKey,JSON.stringify(mergeFavorites(favoriteIds(),data.favorites)));
    done('favorites');
  }
  if(selected.style && data.style) {
    writeStyleProfile(data.style);
    done('style');
  }
  if(selected.workshop && data.workshop) {
    saveWorkshop(localStorage, local.raw, data.workshop.data);
    done('workshop');
  }
}
