import { expect, it } from 'vitest';
import { autoProject, openProject, protect, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import { checkedSwap, distinctProjects, positionKey } from '@/src/lib/rhinestone-engine/project/protectedChanges';
import { parseRhinestoneProject } from '@/src/lib/rhinestone-engine/project/projectFormat';
import { DEFAULT_EDITOR_STATE, editorReducer } from '@/app/editor/EditorState';
import { normalizeSvgToolUpdate } from '@/app/editor/editorState/normalize';
import { compute } from '@/app/editor/auto/compute';
import { generateArtwork } from '@/app/editor/auto/defaultArtwork';
import { buildProjectFileFromEditorState, savedStoneToEditableStone } from '@/app/editor/projectPersistence';

const recipe:Recipe={name:'Trial',source:'drawing',width:100,profile:'magic-flock-cricut-maker',design:'balanced',pair:['SS6','SS10'],mode:'large'};
const dot=(id:string,x:number,partId:string)=>({id,center:{x,y:23},stoneSize:'SS10' as const,holeDiameterMm:3.43,
  metadata:{layerColour:'#122334',stoneColour:'#122334',partId,protectedSource:'curves',rowId:partId}});
const base=autoProject(recipe,[dot('a',20,'rim'),dot('b',30,'eye'),dot('c',40,'eye')],'trial');
const changed=autoProject(recipe,[base.stones[0]!,dot('x',32,'eye'),dot('y',41,'eye')],'filled');

it('only replaces complete groups and keeps the original recoverable',()=>{
 const original=JSON.stringify(base);
 const next=checkedSwap(base,changed,'eye');
 expect(next.stones[0]).toBe(base.stones[0]);
 expect(next.stones.map(s=>s.center.x)).toEqual([20,32,41]);
 expect(openProject(JSON.stringify(next))).toEqual(next);
 expect(JSON.stringify(base)).toBe(original);
 expect(()=>checkedSwap(base,{...changed,stones:changed.stones.slice(0,2)},'eye')).toThrow();
 expect(()=>checkedSwap(base,{...changed,stones:[dot('x',22,'eye'),dot('y',37,'eye')]},'eye')).toThrow();
});
it('respects position, colour, protected openings, source and inventory',()=>{
 for(const project of [protect(base,'b','stone'),protect(base,'b','colour'),{...base,openings:[{x:32,y:23,part:'eye',radius:.1}]}]){
   expect(()=>checkedSwap(project,changed,'eye')).toThrow();
 }
 expect(()=>checkedSwap(base,{...changed,recipe:{...recipe,width:88}},'eye')).toThrow();
 expect(()=>checkedSwap(base,{...changed,recipe:{...recipe,mode:'both'}},'eye')).toThrow();
 expect(()=>checkedSwap(base,{...changed,stones:[...changed.stones.slice(0,2),dot('y',38,'other')]},'eye')).toThrow();
});
it('ignores ordering and ids for duplicate views but retains colour and hole changes',()=>{
 const other={...base,stones:base.stones.slice().reverse().map(s=>({...s,id:s.id+'2'}))};
 expect(distinctProjects([base,other,changed])).toEqual([base,changed]);
 const stone=base.stones[0]!;
 expect(positionKey(stone)).not.toBe(positionKey({...stone,holeDiameterMm:3.45}));
 expect(positionKey(stone)).not.toBe(positionKey({...stone,metadata:{stoneColour:'#123456'}}));
});
it('restores provenance through saved editable stones',()=>{
 const s=savedStoneToEditableStone({x:3,y:7,stoneSize:'SS10',id:'s',holeDiameterMm:3.43,
  autoMetadata:{protectedSource:'focus',partId:'eye',rowId:'eye-1',locked:true}});
 expect(s.metadata).toMatchObject({protectedSource:'focus',partId:'eye',rowId:'eye-1',locked:true});

});
it('keeps canvas, comparison, undo, redo and frozen project readback in sync',async()=>{
 const source='<svg viewBox="0 0 70 50"><path fill="#224488" d="M5 25L35 2L65 25L35 48Z"/></svg>';
 const tool={...normalizeSvgToolUpdate(DEFAULT_EDITOR_STATE.svgTool,{uploadedSvgText:source,autoPolicy:'SS10',autoRows:'curves'}),targetWidthMm:55};
 expect(tool.autoRows).toBe('curves');
 const initial=await generateArtwork(tool);
 const trial={...tool,autoRows:'protected' as const};
 const proposal=await generateArtwork(trial);
 const review=await compute({...recipe,width:55,source,autoRows:'protected',settings:trial});
 expect(review.probe?.decision).toBe('filled');
 expect(review.reference.stones).toEqual(initial.template.stones);
 expect(review.choices.large?.stones).toEqual(proposal.template.stones);
 const state={...DEFAULT_EDITOR_STATE,activeTool:'svg' as const,workingIdle:false,svgTool:tool,template:initial.template};
 const next=editorReducer(state,{type:'APPLY_AUTO',template:proposal.template,updates:{autoRows:'protected'}});
 const previous=editorReducer(next,{type:'UNDO_ANY'});
 expect(previous.template).toEqual(initial.template);
 expect(previous.svgTool.autoRows).toBe('curves');
 const redo=editorReducer(previous,{type:'REDO_ANY'});
 expect(redo.editableTemplate.stones).toEqual(proposal.template.stones);
 const project=buildProjectFileFromEditorState(redo);
 const saved=parseRhinestoneProject(JSON.stringify(project));
 expect(saved.generatorState).toMatchObject({autoRows:'protected'});
 expect(saved.editableState?.stones.map(savedStoneToEditableStone)).toEqual(proposal.template.stones);
},30000);
