import { parseStyleProfile, type StyleProfile } from '../ideas/styleProfile';
import { parseBoards, pinterestLink, type BoardLink } from '../ideas/pinterest';
import { parseTechniques } from './collections';
import { readSources, type SourceNote } from '../sources/data';
import { readOwnGarment, type OwnGarment } from './garments';
import { readTechnique, type Technique } from '../ideas/techniques';
import { parseProject, profile, type Project } from '../project';
import { validateWorkshop } from '../production/local';
import type { Workshop } from '../production/materials';

export const profileFormat = 'studio3.profile.1';
export const maxBytes = 64 * 1024 ** 2;
export const maxEntries = 300;
export type PhotoCard = {
  file:string; name:string; group:string; tags:string[]; favorite:boolean; prompt?:string; pin?:string; technique?:Technique;
};
export type Portable = {
  format: typeof profileFormat;
  workshop?:{ material:string; data:Workshop };
  style?:StyleProfile;
  favorites?:string[];
  projects?:Project[];
  garments?:OwnGarment[];
  references?:PhotoCard[];
  boards?:BoardLink[];
  sources?:SourceNote[];
  techniques?:Technique[];
};

function check(ok:unknown):asserts ok {
  if (!ok) throw Error('Ogiltig profil. Välj en profilfil sparad i Studio 3.');
}
export function checkSize(bytes:number) {
  if (bytes>maxBytes) throw Error('Profilen får vara högst 64 MB. Dela upp projekten och bilderna i flera filer.');
}
const text=(s:unknown,n:number)=>typeof s==='string' && s.length<=n;
export function mergeFavorites(a:string[], b:string[]) {
  for(const list of [a,b]) check(Array.isArray(list) && list.every(k=>text(k,512) && !!k));
  const result=[...new Set([...a,...b])];
  check(result.length<=50000);
  return result;
}
export function cleanReference(card:PhotoCard) {
  check(card && typeof card==='object');
  const {name,group,tags,favorite,prompt,file}=card;
  check(text(name,100) && name.trim() && text(group,60) && typeof favorite==='boolean');
  check(Array.isArray(tags) && tags.length<=16 && tags.every(t=>text(t,48) && !t.includes(',')));
  check(prompt===undefined || text(prompt,600));
  check(typeof file==='string' && /^data:image\/(?:png|jpeg|webp);base64,/.test(file));
  const encoded=file.slice(file.indexOf(',')+1);
  check(encoded.length>0 && encoded.length<=16*1024**2 && encoded.length%4===0 && /^[a-zA-Z0-9+/]+={0,2}$/.test(encoded));
  const pin=pinterestLink(card.pin);
  check(card.pin===undefined || !!pin);
  const technique=card.technique===undefined ? undefined : readTechnique(card.technique);
  return {name,group,tags,favorite,prompt,file,...(pin && {pin}),...(technique && {technique})};
}

// Only supported fields cross devices. Never assign keys, browser settings or
// arbitrary paths from a file to localStorage or IndexedDB.
export function parseProfile(raw:string):Portable {
  checkSize(raw.length);
  checkSize(new TextEncoder().encode(raw).byteLength);
  let value:Portable;
  try { value=JSON.parse(raw); } catch { throw Error('Profilfilen kunde inte läsas.'); }
  check(value?.format===profileFormat);
  const out:Portable={format:profileFormat};
  if(value.favorites!==undefined) out.favorites=mergeFavorites([],value.favorites);
  if(value.sources!==undefined) {
    out.sources=readSources(value.sources,false);
    check(out.sources.length);
  }
  if(value.boards!==undefined) {
    out.boards=parseBoards(value.boards);
    check(out.boards.length);
  }
  if(value.techniques!==undefined) {
    out.techniques=parseTechniques(value.techniques);
    check(out.techniques.length);
  }
  if(value.workshop!==undefined) {
    check(value.workshop?.material===profile.id);
    const {version,reserve,inventory,prices,samples}=validateWorkshop(value.workshop.data);
    out.workshop={material:profile.id,data:{
      version,reserve,prices:{flock:prices.flock,vinyl:prices.vinyl},
      inventory:Object.fromEntries(Object.entries(inventory).map(([k,{available,per100,article}])=>[k,{available,per100,article}])),
      samples:Object.fromEntries(Object.entries(samples).map(([k,{diameter,notes}])=>[k,{diameter,notes}])),
    }};
  }
  if(value.style!==undefined) out.style=parseStyleProfile(value.style);
  if(value.garments!==undefined) {
    check(Array.isArray(value.garments) && value.garments.length>0 && value.garments.length<=maxEntries);
    out.garments=value.garments.map(readOwnGarment);
  }
  if(value.projects!==undefined) {
    check(Array.isArray(value.projects) && value.projects.length>0 && value.projects.length<=maxEntries);
    out.projects=value.projects.map(p=>{
      const text=JSON.stringify(p);
      check(new TextEncoder().encode(text).byteLength<=25e6);
      return parseProject(text);
    });
  }
  if(value.references!==undefined) {
    check(Array.isArray(value.references) && value.references.length>0 && value.references.length<=maxEntries);
    out.references=value.references.map(cleanReference);
  }
  check(Object.keys(out).length>1);
  return out;
}

export function encodeProfile(data:Portable):string {
  const raw=JSON.stringify(data);
  return JSON.stringify(parseProfile(raw));
}
