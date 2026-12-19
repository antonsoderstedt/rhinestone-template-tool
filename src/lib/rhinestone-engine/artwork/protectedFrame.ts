import type { ArtworkLayers } from './layers';
import type {Recipe} from '../project/autoProject';
import {minimumHoleGap} from '../quality/artworkQuality';
import {getMinimumEdgeSpacingMm} from '../profiles/materialProfiles';
import {spec} from './sizeQuality';
import type { Stone } from '../types';

// A bounded display mask only. Placement always uses the original millimetre field.
export function previewMask(art: ArtworkLayers) {
  const {cols,rows}=art.grid;
  const layers=art.layers.filter(l=>l.role==='stones');
  if (!layers.length || cols*rows*layers.length>6_000_000) return '';
  const stride=Math.max(1,Math.ceil(Math.max(cols,rows)/88));
  const w=Math.ceil(cols/stride),h=Math.ceil(rows/stride);
  const bins=new Uint8Array(w*h);
  for(const l of layers) for(let y=0;y<rows;y++) for(let x=0;x<cols;x++){
    if(l.mask.data[y*cols+x]) bins[Math.floor(y/stride)*w+Math.floor(x/stride)]=1;
  }
  let path='';
  for(let y=0;y<h;y++)for(let x=0;x<w;){
    if (!bins[y*w+x]) {x++;continue;}
    const start=x;
    while(x<w && bins[y*w+x])x++;
    path+='M'+start+' '+y+'h'+(x-start)+'v1H'+start+'Z';
  }
  return JSON.stringify({box:'0 0 '+w+' '+h,path});
}

export function taggedRows(stones:Stone[], origin:string) {
  return stones.map(s=>{
    const m=s.metadata;
    return {...s,metadata:{...m, protectedSource:String(m?.protectedSource??m?.hybridSource??origin),
      rowId:String(m?.rowId??m?.partId??s.id)}};
  });
}


// Preserve the measured centres of single-size SVG dot arrays. A mixture of
// paths, outlines, shears, ellipses or unequal circles is ordinary artwork.
export function vectorDots(art:ArtworkLayers, recipe:Recipe): Stone[] | undefined {
  const shapes=art.placedShapes;
  if (!shapes || shapes.length<6 || shapes.length>10000 ||
      (recipe.mode!=='large'&&recipe.mode!=='small')) return;
  const stock=spec(recipe.pair[recipe.mode==='large'?1:0],recipe.profile);
  const colours=new Set(art.layers.filter(l=>l.role==='stones').map(l=>l.colour));
  const result:Stone[]=[];
  let radius=0;
  for (const shape of shapes) {
    if (!shape.oval || !shape.fill || !colours.has(shape.fill) || shape.stroke || shape.fillOpacity<.5) return;
    const {center,u,v}=shape.oval;
    const r=Math.hypot(u.x,u.y);
    if (!r || Math.abs(Math.hypot(v.x,v.y)-r)>.005 || Math.abs(u.x*v.x+u.y*v.y)>.001*r*r ||
        (radius && Math.abs(r-radius)>.005)) return;
    radius ||= r;
    result.push({id:'dot-'+result.length,center:{...center},stoneSize:stock.id,holeDiameterMm:stock.holeDiameterMm,
      metadata:{layerColour:shape.fill,stoneColour:shape.fill,sourcePoint:true,locked:true}});
  }
  if (minimumHoleGap(result)<getMinimumEdgeSpacingMm(recipe.profile)) throw Error('SIZE_UNAVAILABLE');
  return result;
}
