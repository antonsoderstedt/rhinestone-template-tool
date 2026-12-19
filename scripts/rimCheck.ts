/** node --import tsx scripts/rimCheck.ts > results.json */
import { GALLERY_SHAPES } from '../app/lib/shapeGallery';
import { preparePlan } from '../app/editor/auto/compute';
import { rimFill } from '../src/lib/rhinestone-engine/artwork/rimFill';
import { buildRegionField, sampleField } from '../src/lib/rhinestone-engine/artwork/regionField';
import { minimumHoleGap } from '../src/lib/rhinestone-engine/quality/artworkQuality';
import type { Recipe } from '../src/lib/rhinestone-engine/project/autoProject';
import assert from 'node:assert/strict';

const path=(d:string)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill-rule="evenodd" d="'+d+'"/></svg>';
const sources=[
  {id:'heart',svg:GALLERY_SHAPES.find(s=>s.id==='heart')!.svg,holes:0},
  {id:'star',svg:GALLERY_SHAPES.find(s=>s.id==='star')!.svg,holes:0},
  {id:'B',svg:path('M8 3H51C96 3 98 37 74 47C103 55 96 97 51 97H8Z M30 19H49C69 19 69 40 49 40H30Z M30 56H51C74 56 74 81 51 81H30Z'),holes:2},
  {id:'pebble',svg:path('M4 48C-3 15 38 -3 56 10Q66 19 84 15C107 18 93 47 91 61C88 95 52 100 43 90Q35 78 22 80Q6 83 4 48Z M36 32C63 21 79 42 61 55Q38 70 36 32Z'),holes:1}
];
async function run(){
  const output=[];
  for(const {id,svg,holes} of sources)for(const width of [50.8,101.6,178,203]){
    const recipe:Recipe={width,name:id,source:svg,mode:'large',pair:['SS6','SS10'],design:'balanced',profile:'magic-flock-cricut-maker',autoRows:'area'};
    const {artwork,result}=await preparePlan({type:'svg',svg,widthMm:width},recipe);
    const base=result.alternatives.large!.template.stones;
    const {stones,report}=rimFill(artwork,recipe,base);
    assert(report,id+' '+width);
    assert.equal(report.holes,holes);
    assert.equal(stones.length,base.length);
    assert.equal(new Set(stones.map(s=>s.id)).size,base.length);
    const field=buildRegionField(artwork.layers[0]!.mask);
    for(const s of stones) {
      assert(sampleField(field,s.center.x,s.center.y)>0);
      assert.equal(s.stoneSize,'SS10');
    }
    const anchors=base.filter(s=>s.metadata?.locked||sampleField(field,s.center.x,s.center.y)<.82*4.188);
    assert(anchors.every(s=>stones.includes(s)));
    const bridge=minimumHoleGap(stones);
    assert(bridge>=.508);
    assert(report.after.worstMm<=report.before.worstMm);
    console.error(id,width,stones.length,report.after.method,report.valid,report.before.worstMm.toFixed(3),report.after.worstMm.toFixed(3),report.before.endRmsMm.toFixed(3),report.after.endRmsMm.toFixed(3));
    output.push({id,width,stock:'SS10',bridge,...report,blind:null,original:base.map(s=>s.center),final:stones.map(s=>s.center)});
  }
  console.log(JSON.stringify(output));
}
void run();
