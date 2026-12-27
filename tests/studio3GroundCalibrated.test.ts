import { describe, expect, it } from 'vitest';
import { contains, models, sizeFor } from '../studio2/wardrobe';
import { ground, photoFor, validGarmentExtras, validProtection, type Garment, type GarmentPhoto } from '../app/studio3/preview/ground';
import { artwork } from '../app/studio3/preview/art';
import { protectedAreas, protects } from '../app/studio3/preview/mask';
import { add, createProject, layerBase, moveToModel, parseProject } from '../app/studio3/project';
import { assemble, toStoneLayer } from '../app/studio3/scene';
import { productionPlan } from '../app/studio3/export';

const src = 'data:image/webp;base64,UklGRg==';
const shot: GarmentPhoto = { src, w: 400, h: 610, aspect: 0.7, points: [[.1,.1],[.9,.1],[.9,.9],[.5,.9]] };
const g: Garment = { model:'jeans', tone:'#111111', size:'M', side:'back' };
const protection = { seams:true, pockets:true, mm:8 };
function garment(photos: Garment['photos']): Garment { return { ...g, photos }; }

describe('Side-specific photo and all-over protection', () => {
  it('calibrates only the selected side, crops the source and uses the custom boundary in mm', () => {
    const p = garment({back: shot});
    const { face } = ground(p);
    expect(face.w).toBe(400);
    expect(face.h).toBe(610);
    expect(contains(face,face.x - 175,face.y+260)).toBe(false);
    expect(contains(face,face.x + 175,face.y+260)).toBe(true);
    expect(artwork(p,'a')).toContain('width="500"');
    expect(artwork(p,'a')).toContain('clip-path');
    expect(photoFor({...p,side:'front'})).toBeUndefined();
    expect(ground({...p,side:'front'})).toEqual(ground({...g,side:'front'}));
    expect(photoFor({...g,photo:src})).toBe(src);
    const project=moveToModel(createProject(),p);
    expect(parseProject(JSON.stringify(project))).toEqual(project);
  });
  it('rejects degenerate or crossing boundaries, invalid dimensions and foreign image sources', () => {
    expect(validGarmentExtras(g)).toBe(true);
    expect(validGarmentExtras(garment({front:{...shot,points:[[0,0],[1,1]]}}))).toBe(true);
    for (const patch of [{src:'file:///tmp/x'}, {w:0}, {h:1201}, {aspect:NaN}, {points:[{}]},
      {points:[[0,0],[.001,.5]]}, {points:[[0,0],[1,1],[0,1],[1,0]]}, {points:[[-1,0],[0,1]]}]) {
      const next=garment({back:{...shot,...patch} as GarmentPhoto});
      expect(validGarmentExtras(next)).toBe(false);
      expect(() => parseProject(JSON.stringify({...createProject(),garment:next}))).toThrow();
    }
    expect(validProtection(protection)).toBe(true);
    expect(validProtection({...protection,mm:101})).toBe(false);
  });
  it('makes masks for every side, removing actual hole radii and leaving a centre pathway', () => {
    for(const model of Object.keys(models)) for(const side of ['front','back'] as const) {
      const target={...g,model,side,size:sizeFor(model)};
      const mask=protectedAreas(target,protection);
      expect(mask.face).toEqual(ground(target).face);
      expect(protects(mask,{x:mask.face.rings[0][0][0], y:mask.face.rings[0][0][1],d:2.54})).toBe(true);
    }
    const mask=protectedAreas(g,protection);
    const [,x,y,w]=ground(g).zones.pL;
    expect(protects(mask,{x:x+w/2+8.5,y,d:2.54})).toBe(true);
    expect(protects(mask,{x,y,d:2.54})).toBe(true);
    expect(protects(mask,{x:0,y:155,d:2.54})).toBe(true);
    expect(protects(mask,{x:123,y:562,d:2.54})).toBe(false);
  });
  it('filters the complete visible side, preserves legacy stock and validates calibrated transfers', () => {
    const f=ground(g).face;
    const original={...createProject(),garment:g,layers:[]};
    const layer=layerBase('fabric','Tyg',{style:'infill',x:f.x,y:f.y,width:f.w,limit:950,extra:4});
    const legacy=assemble(add(original,[layer]));
    const p=add(original,[{...layer,protection}]);
    const scene=assemble(parseProject(JSON.stringify(p)));
    expect(scene.errors).toEqual([]);
    const mask=protectedAreas(g,protection);
    expect(scene.dots.length).toBeLessThan(legacy.dots.length);
    expect(scene.dots.length).toBeGreaterThan(300);
    expect(scene.dots.every(d=>!protects(mask,d))).toBe(true);
    expect(scene.dots.map(d=>d.source)).toEqual(scene.dots.map((_,i)=>i));
    expect(toStoneLayer(scene.entries[0]).protection).toBeUndefined();
    expect(productionPlan(p,{SS6:2.54}).errors).toEqual([]);
    expect(assemble(add(original,[layer])).dots).toEqual(legacy.dots);
  });
});
