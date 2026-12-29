import { zipSync, strToU8 } from 'fflate';
import { Font, Glyph, Path, parse } from 'opentype.js';
import { fontGeometry, makeTTF } from '@/src/lib/rhinestone-engine/studio3/stoneFont';
import { sheetLayout, vectors } from '@/src/lib/rhinestone-engine/studio3/fontProof';
import { collisions, reserve } from '@/src/lib/rhinestone-engine/studio3/spacing';
import { holes,gap } from '../project';
import { validateGlyphs,type LetterDesign } from './data';

export function inspectGlyphs(glyphs:LetterDesign['glyphs'],ss:string){
  validateGlyphs(glyphs);
  return glyphs.filter(g=>collisions(g.points.map(p=>({...p,ss:p.ss??ss,d:holes[p.ss??ss]})),gap+reserve).length)
    .map(g=>g.character);
}

function otf(geo:ReturnType<typeof fontGeometry>,name:string){
  const {top,bottom,letters}=geo;
  const glyphs=[new Glyph({name:'.notdef',advanceWidth:1200,path:new Path()}),
    new Glyph({name:'space',unicode:32,advanceWidth:1200,path:new Path()})];
  for(const g of letters){
    const path=new Path();
    for(const {x,y,r} of g.points){
      const k=r*.5522847498307936;
      path.moveTo(x+r,y);
      path.curveTo(x+r,y+k,x+k,y+r,x,y+r);
      path.curveTo(x-k,y+r,x-r,y+k,x-r,y);
      path.curveTo(x-r,y-k,x-k,y-r,x,y-r);
      path.curveTo(x+k,y-r,x+r,y-k,x+r,y);
      path.close();
    }
    glyphs.push(new Glyph({name:'uni'+g.code.toString(16).padStart(4,'0'),unicode:g.code,advanceWidth:g.advance,path}));
  }
  return new Uint8Array(new Font({familyName:name,styleName:'Regular',unitsPerEm:4096,ascender:top,descender:bottom,glyphs}).toArrayBuffer());
}

export async function fontPackage(design:LetterDesign,name:string){
  const {ss,tracking,glyphs}=design,d=holes[ss];
  if(!/^[A-Za-z0-9][A-Za-z0-9 -]{0,39}$/.test(name))throw Error('Använd 1–40 tecken A–Z, a–z, siffror, mellanslag eller bindestreck i namnet.');
  const bad=inspectGlyphs(glyphs,ss);
  if(bad.length)throw Error('För täta hål i '+bad.join(' '));
  const files:Record<string,Uint8Array>={};
  const resolved=glyphs.map(g=>({...g,points:g.points.map(p=>({...p,ss:p.ss??ss,d:holes[p.ss??ss]}))}));
  const geo=fontGeometry(resolved,d,tracking);
  const warnings:string[]=[];
  for(const ext of ['ttf','otf']){
    try{
      const bytes=ext==='ttf'?makeTTF(geo,name):otf(geo,name);
      const read=parse(bytes.slice().buffer);
      for(const g of glyphs){
        const glyph=read.charToGlyph(g.character);
        if(!read.charToGlyphIndex(g.character)||glyph.path.commands.filter(c=>c.type==='M').length!==g.points.length)
          throw Error('Kontroll misslyckades för '+g.character);
      }
      files[name+'.'+ext]=bytes;
    }catch(e){warnings.push(ext.toUpperCase()+' utelämnad · '+String(e));}
  }
  const layout=sheetLayout(resolved,d);
  function add(path:string,plan:Parameters<typeof vectors>[0]){
    const pair=vectors(plan,d,ss);
    files['svg/'+path+'.svg']=strToU8(pair.svg);
    files['dxf/'+path+'.dxf']=strToU8(pair.dxf);
  }
  add('alfabet',layout);
  for(const g of layout.items)add('U+'+g.character.codePointAt(0)!.toString(16).toUpperCase().padStart(4,'0'),g);
  files['alfabet.json']=strToU8(JSON.stringify({type:'studio3-alphabet-1',glyphs,ss,tracking}));
  files['stenlista.csv']=strToU8(['Unicode,SS,Count,Hole_mm',...resolved.flatMap(g=>
    [...new Set(g.points.map(p=>p.ss))].map(id=>['U+'+g.character.codePointAt(0)!.toString(16),id,g.points.filter(p=>p.ss===id).length,holes[id]].join(',')))].join('\r\n'));
  const canvas=document.createElement('canvas');
  const scale=Math.min(4096/layout.width,4096/layout.height);
  canvas.width=Math.ceil(layout.width*scale);canvas.height=Math.ceil(layout.height*scale);
  const ctx=canvas.getContext('2d');
  if(!ctx)throw Error('Kan inte skapa översikt.');
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle='white';
  for(const p of layout.points){ctx.beginPath();ctx.arc(p.x*scale,p.y*scale,(p.d??d)*scale/2,0,2*Math.PI);ctx.fill();}
  const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve));
  if(!png)throw Error('PNG misslyckades.');
  files['alfabet.png']=new Uint8Array(await png.arrayBuffer());
  files['info.txt']=strToU8([name, ...[...new Set(resolved.flatMap(g=>g.points.map(p=>p.ss)))].map(id=>id+' · hål '+holes[id]+' mm'),'SVG/DXF i mm. Kontrollera mått och provskär. Installerade fonter skalas av målprogrammet.',...warnings].join('\n'));
  return {bytes:zipSync(files,{level:1}),warnings};
}
