import { factorForSpan, holeSpan } from '../app/editor/designParts';
import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE, editorReducer as apply, type EditorState, type EditorAction } from '../app/editor/EditorState';
import { buildEffectiveTemplate, buildProjectFileFromEditorState, restorePart } from '../app/editor/projectPersistence';
import { createBasicSvgExport, parseRhinestoneProject, serializeRhinestoneProject, type Stone } from '../src/lib/rhinestone-engine';
import type { DesignPart } from '../app/editor/designParts';

const stone = (x: number, y = 10, id = String(x)): Stone => ({
  id, center: { x, y }, stoneSize: 'SS10', holeDiameterMm: 3.43,
  metadata: { stoneColour: x === 10 ? '#ff0000' : '#0000ff', piece: 'left' },
});
const part = (id: string, stones = [stone(10), stone(20), stone(30)]): DesignPart => ({ id, name: id, offsetX: 0, offsetY: 0, stones });
const fresh = (): EditorState => structuredClone(DEFAULT_EDITOR_STATE);
const undo = {type:'UNDO_ANY'} as const;
const redo = {type:'REDO_ANY'} as const;
const withLayer = (): EditorState => ({ ...fresh(), parts: [part('A')], selectedObjectId:'A' });
const working = (stones: Stone[]): EditorState => ({
 ...fresh(), activeTool:'text', selectedObjectId:'working', textTool:{...fresh().textTool,text:'TEST'},
 template:{id:'test',unit:'mm',name:'Test',stones},
});
const roundtrip = (state:EditorState) => parseRhinestoneProject(serializeRhinestoneProject(buildProjectFileFromEditorState(state)!));
const move = (toX:number): EditorAction => ({type:'MOVE_STONES',moves:[{id:'W',toX,toY:10}]});
const shift:EditorAction = {type:'MOVE_PARTS',ids:['A'],dx:3,dy:0};
const mixed = (): EditorState => ({...withLayer(),editableTemplate:{isEditable:true,stones:[stone(50,10,'W')],originalTemplate:null,sourceGenerator:'manual-editor'}});
describe('one design across canvas, storage and export',()=>{
 it('keeps 126 holes once, rejects stale generation and doubles only on explicit duplication',()=>{
  const stones = Array.from({length:126},(_,i)=>stone(10+(i%14)*6,10+Math.floor(i/14)*6,String(i)));
  const start = working(stones);
  const kept = apply(start,{type:'KEEP_WORKING',name:'Test'});
  expect(buildEffectiveTemplate(kept)?.stones).toHaveLength(126);
  expect(buildEffectiveTemplate(apply(kept,{type:'SET_TEMPLATE',template:start.template}))?.stones).toHaveLength(126);
  const file=roundtrip(kept);
  expect(file.generatorState).toMatchObject({generatorId:'manual-editor',stones:[]});
  const loaded=apply(fresh(),{type:'SET_PARTS',parts:file.parts!.map(restorePart),workingOffset:{x:0,y:0}});
  expect(createBasicSvgExport(buildEffectiveTemplate(loaded)!).match(/<circle\b/g)).toHaveLength(126);
  const doubled=apply(loaded,{type:'DUPLICATE_PART',id:loaded.parts[0]!.id});
  expect(buildEffectiveTemplate(doubled)?.stones).toHaveLength(252);
  expect(roundtrip(doubled).parts).toHaveLength(2);
  expect(apply(kept,undo).template).toEqual(start.template);
  expect(buildEffectiveTemplate(apply(apply(kept,undo),redo))?.stones).toHaveLength(126);
 });
 it('keeps individual stone colours, garment pieces and editable source through rotation, copy and file',()=>{
  const kept=apply(working(part('a').stones),{type:'KEEP_WORKING',name:'Test',degrees:90});
  expect(buildEffectiveTemplate(kept)?.stones).toHaveLength(3);
  const copy=apply(kept,{type:'DUPLICATE_PART',id:kept.parts[0]!.id});
  const parts=roundtrip(copy).parts!.map(restorePart);
  expect(parts).toHaveLength(2);
  for(const p of parts){
    expect(p.source?.settings.text).toBe('TEST');
    expect(p.stones.map(s=>s.metadata?.stoneColour)).toEqual(['#ff0000','#0000ff','#0000ff']);
    expect(p.stones.every(s=>s.metadata?.piece==='left')).toBe(true);
  }
 });
 it('rejects unknown object features instead of silently resaving them',()=>{
   const p={...roundtrip(withLayer()),objectVersion:99};
   expect(()=>parseRhinestoneProject(JSON.stringify(p))).toThrow(/version/i);
 });
 it('undo edit part restores only the saved layer, redo restores its editable stones',()=>{
   const s=apply(withLayer(),{type:'EDIT_PART',id:'A'});
   const back=apply(s,undo);
   expect(buildEffectiveTemplate(back)?.stones).toHaveLength(3);
   expect(back.editableTemplate.isEditable).toBe(false);
   expect(back.selectedObjectId).toBe('A');
   expect(apply(back,redo).editableTemplate.stones).toHaveLength(3);
 });
 it('undo and redo follow event order across histories and branching invalidates redo',()=>{
   let s=apply(apply(apply(mixed(),move(55)),shift),move(60));
   s=apply(apply(s,undo),undo);
   expect(s.parts[0]!.offsetX).toBe(0);
   expect(s.editableTemplate.stones[0]!.center.x).toBe(55);
   expect(apply(apply(s,redo),redo).editableTemplate.stones[0]!.center.x).toBe(60);
   const branch=apply(s,shift);
   expect(apply(branch,redo)).toBe(branch);
 });
 it('keeps chronological ordering at history capacity',()=>{
   let s=mixed();
   for(let i=0;i<60;i++)s=apply(s,{...shift,dx:0.1});
   s=apply(apply(s,move(58)),shift);
   const back=apply(s,undo);
   expect(back.parts[0]!.offsetX).toBe(6);
   expect(back.editableTemplate.stones[0]!.center.x).toBe(58);
 });
 for(const action of [{type:'TRANSFORM_OBJECT',degrees:90},{type:'TURN_PART_BY',degrees:90},{type:'TRANSFORM_PART',op:'rotate-cw'}] as const){
  it('checks neighbouring layers for '+action.type,()=>{
   const s={...fresh(),parts:[part('A',[stone(10,20),stone(20,20)]),part('B',[stone(15,25)])]};
   expect(apply(s,{...action,id:'A'}).parts).toEqual(s.parts);
   const free={...s,parts:s.parts.slice(0,1)};
   expect(apply(free,{...action,id:'A'}).parts[0]?.stones[0]?.center).toEqual({x:15,y:15});
  });
 }
});

describe('same collision policy and preserved manufacturing data',()=>{
  it('keeps diameters and identification flags for frozen imported stones',()=>{
    const s = stone(10);
    s.metadata = { ...s.metadata, importedDiameterMm: 3.55, unidentifiedDiameter: true };
    const kept = apply(working([s]),{type:'KEEP_WORKING',name:'Import'});
    const restored = restorePart(roundtrip(kept).parts![0]!);
    expect(restored.stones[0]?.metadata).toMatchObject({ importedDiameterMm: 3.55, unidentifiedDiameter: true });
  });
  it('rejects mirroring, moving or spreading into a neighbour, reporting the layer',()=>{
    const s={...fresh(),parts:[part('A',[stone(10,10),stone(20,20)]),part('B',[stone(20,10)])]};
    expect(apply(s,{type:'TRANSFORM_PART',id:'A',op:'flip-horizontal'}).parts).toEqual(s.parts);
    expect(apply(s,{type:'MOVE_PARTS',ids:['A'],dx:10,dy:0}).parts).toEqual(s.parts);
    const target={...fresh(),parts:[part('A'),part('B',[stone(40)])]};
    const blocked=apply(target,{type:'SPREAD_PART',id:'A',factor:2,feedback:true});
    expect(blocked.parts).toEqual(target.parts);
    expect(blocked.blockedBy).toBe('B');
    expect(blocked.partsHistory.past).toHaveLength(0);
  });
  it('uses the working layer once when moving, removing and undoing',()=>{
    const start=working(part('a').stones);
    const removed=apply(start,{type:'DELETE_WORKING'});
    expect(buildEffectiveTemplate(removed)).toBeNull();
    expect(apply(removed,undo).template).toEqual(start.template);
  });
});

it('solves mixed hole sizes at a requested outer width with unchanged diameters', () => {
  const members = [stone(12), { ...stone(12.3), holeDiameterMm: 5 }, stone(49)];
  for (const width of [25, 50, 150]) {
    const factor = factorForSpan(members, 'x', width);
    expect(holeSpan(members, 'x', factor!)).toBeCloseTo(width, 6);
  }
  expect(factorForSpan(members, 'x', 4)).toBeNull();
});

describe('cross-version project fixtures', () => {
  const modes = ['curves', 'area', 'adaptive', 'shape', 'regions', 'continuous', 'flowing', 'density', 'fitted', 'interpret', 'weight', 'focus', 'hybrid', 'heartV', 'heart3', 'heart1'] as const;
  it.each(modes)('loads and saves original and kept %s artwork', autoRows => {
    const s = fresh();
    s.activeTool = 'svg';
    s.svgTool = { ...s.svgTool, autoRows, uploadedSvgText: '<svg width="40" height="40"/>', svgFileName: 'star.svg', assetKind: 'svg', stoneSize:'SS10' };
    s.template = working(part('star').stones).template;
    expect(roundtrip(s).generatorState).toMatchObject({ autoRows });
    const kept = apply(s, {type: 'KEEP_WORKING', name: 'star'});
    const file = roundtrip(kept);
    expect(file.parts![0]!.source?.settings.autoRows).toBe(autoRows);
    const loaded=apply(working([stone(49)]), { type: 'SET_PARTS', parts: file.parts!.map(restorePart), workingOffset: {x:0,y:0}, idle: true });
    expect(buildEffectiveTemplate(loaded)?.stones).toHaveLength(3);
    const reopened=apply(loaded, {type:'EDIT_PART_SOURCE', id: loaded.parts[0]!.id});
    expect(reopened.svgTool.autoRows).toBe(autoRows);
    expect(reopened.svgTool.uploadedSvgText).toBe(s.svgTool.uploadedSvgText);
  });
  it('refuses unknown layer versions and row modes', () => {
    const file=roundtrip(withLayer());
    expect(() => parseRhinestoneProject(JSON.stringify({...file, objectVersion:17}))).toThrow(/newer/i);
    const source={tool:'svg',settings:{autoRows:'future'},origin:{x:0,y:0}};
    expect(() => parseRhinestoneProject(JSON.stringify({...file, parts:[{...file.parts![0], source}]}))).toThrow(/newer/i);
  });
  it('keeps the original source through stone editing and adding back the updated layer', () => {
    const kept=apply(working(part('star').stones), {type:'KEEP_WORKING', name:'star'});
    const editing=apply(kept,{type:'EDIT_PART', id:kept.parts[0]!.id});
    const saved=roundtrip(editing);
    expect(saved.editableState?.editingPart?.name).toBe('star');
    const reloaded=apply(fresh(), {type:'RESTORE_EDITABLE', stones:editing.editableTemplate.stones, sourceGenerator:'manual-editor', editingPart:saved.editableState?.editingPart});
    const restored=apply(reloaded,{type:'KEEP_WORKING',name:'part'});
    expect(roundtrip(restored).parts![0]!.source?.settings.text).toBe('TEST');
    expect(restored.parts[0]!.name).toBe('star');
  });
});

describe('measured geometry at the editor boundary', () => {
  const measured = new Map([['SS10', 3.8]]);
  it('rejects a move valid only for the smaller raw holes and keeps originals', () => {
    const raw = {...fresh(), parts:[part('A',[stone(10)]),part('B',[stone(20)])]};
    const move = {type:'MOVE_PARTS', ids:['A'], dx:6, dy:0} as const;
    expect(apply(raw, {...move,ids:['A']}).parts[0]?.offsetX).toBe(6);
    expect(apply(raw, {...move, ids:['A'], measured})).toBe(raw);
    expect(raw.parts[0]?.stones[0]?.holeDiameterMm).toBe(3.43);
  });
  it('keeps a generated nudge when switching into manual edits or saving a layer', () => {
    const raw = working([stone(10),stone(14.2)]);
    const edit = apply(raw,{type:'CONVERT_TO_EDITABLE',measured});
    const kept = apply(raw,{type:'KEEP_WORKING',name:'Measured',measured});
    const placed = kept.parts[0]!.stones;
    expect(placed[1]!.center.x - placed[0]!.center.x).toBeGreaterThanOrEqual(3.8+0.508);
    expect(edit.editableTemplate.stones.map(s=>s.center)).toEqual(placed.map(s=>s.center));
    expect(apply(edit,undo).template).toEqual(raw.template);
    expect(raw.template?.stones[0]?.holeDiameterMm).toBe(3.43);
  });
});
