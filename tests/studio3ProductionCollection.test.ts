import { expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { createProject, layerBase, add, shape, parseProject } from '../app/studio3/project';
import { assemble } from '../app/studio3/scene';
import { ground } from '../app/studio3/preview/ground';
import { makeCollection, transfer } from '../app/studio3/production/collection';
import { batchParts, nameArchive } from '../app/studio3/production/nameList';

const size = 'M', target = { model:'tee',size };
const signal = () => new AbortController().signal;
const start = () => add({...createProject(),layers:[],garment:{...target,tone:'#081727',side:'back'}},[
  layerBase('shape','Textil',{rings:[shape('square')],material:'vinyl',side:'front',width:63,y:196,rotation:14}),
  layerBase('shape','Strass',{rings:[shape('round')],style:'rings',x:-107,y:300,pair:true,width:67}),
]);

it('makes checked project copies, preserving both sides, pairs, colours and all physical dimensions',async()=>{
  const original=start(), before=JSON.stringify(original);
  const rows=await makeCollection(original,[{model:'boxy',size:'XL'}, {model:'teeKids',size:'134'}, {model:'tote',size:'Standard'}],'auto',signal());
  expect(rows.map(row=>row.error)).toEqual([undefined,undefined,undefined]);
  const files=unzipSync(nameArchive(batchParts(rows)[0]));
  expect(Object.keys(files)).toHaveLength(3);
  for(const row of rows){
    const p=parseProject(strFromU8(files[row.filename]));
    expect(p.layers[0]).toMatchObject({material:'vinyl',side:'front',rotation:14,width:63});
    expect(p.layers[1]).toMatchObject({side:'back',pair:true,width:67});
    expect(assemble(p).dots.length).toBe(assemble(original).dots.length);
    expect(row.sheets).toBeGreaterThanOrEqual(2);
  }
  expect(JSON.stringify(original)).toBe(before);
});
it('anchors pockets to matching zones, keeps lock coordinates and never reuses the source photo',()=>{
  const original=createProject();
  original.garment.photo='data:image/png;base64,YQ==';
  original.layers[1].locked=true;
  const next=transfer(original,{model:'jeansKids',size:'134'},'auto');
  expect(next.garment.photo).toBeUndefined();
  expect(next.layers[0].x).toBeCloseTo(ground(next.garment).zones.pL[1]);
  for(const [result,indices] of [[next,[1]], [transfer(original,target,'exact'),[0,1]]] as const){
    for(const i of indices) {
      const item = original.layers[i], copy = result.layers[i];
      const from=ground({...original.garment,side:item.side}).face;
      const to=ground({...result.garment,side:item.side}).face;
      expect(copy.x-to.x).toBeCloseTo(item.x-from.x);
      expect(copy.y-to.y+to.h/2).toBeCloseTo(item.y-from.y+from.h/2);
      expect({...copy,x:item.x,y:item.y}).toEqual(item);
    }
  }
});
it('reports a locked automatic field, out-of-bounds motifs, bad sizes and cancellation before saving a copy',async()=>{
  const p=start();
  p.layers[0].x=1500;
  const blocked=await makeCollection(p,[target],'exact',signal());
  expect(blocked[0].error).toMatch(/Fram/);
  expect(batchParts(blocked)).toHaveLength(0);
  expect(() => transfer(p,{model:'teeKids',size:'XL'},'auto')).toThrow();
  p.layers.push(layerBase('fabric','Tyg',{locked:true,id:'field'}));
  expect(()=>transfer(p,target,'auto')).toThrow(/låst/);
  const ctrl=new AbortController();
  ctrl.abort();
  await expect(makeCollection(start(),[target],'auto',ctrl.signal)).rejects.toThrow();
});
