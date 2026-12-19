/**
 * Run locally with RHINESTONE_FONT_LIBRARY_DIR set to the private font roots.
 * node --import tsx scripts/stockChecks.ts path/to/Storlekar.csv
 * No glyph files, coordinates or downloadable cut sheets leave this process.
 */
import { strict as assert } from 'node:assert';
import { writeFileSync } from 'node:fs';
import { DEFAULT_EDITOR_STATE } from '../app/editor/EditorState';
import { generateArtwork } from '../app/editor/auto/defaultArtwork';
import { autoInventory } from '../app/editor/auto/inventory';
import { defaultStoneFontSpacing, measureStoneFontSizes } from '../app/editor/stoneFontSizes';
import { createBasicSvgExport, createRhinestoneFontTemplate, TRW_STONE_SIZE_CALIBRATION, type RhinestoneTemplate } from '../src/lib/rhinestone-engine';
import { assertStock } from '../src/lib/rhinestone-engine/artwork/stockPolicy';
import { verifyCutSheets } from '../src/lib/rhinestone-engine/exportQa/cutSheets';
import { autoPairs, autoSingles, type autoPolicies } from '../src/lib/rhinestone-engine/project/projectFormat';
import { minimumHoleGap } from '../src/lib/rhinestone-engine/quality/artworkQuality';
import { RHINESTONE_FONT_REGISTRY } from '../src/lib/rhinestone-engine/rhinestoneFont/rhinestoneFontRegistry';

const trial={decimalPlaces:6,paddingMm:5,uncalibratedOverride:true};
const rows:(number|string)[][]=[
  ['Prov','Namn','Begärt','Indata','Uppmätt text','Saknade tecken','Faktor','Stenar per storlek','Ursprunglig brygga mm','Ny brygga mm','SVG-bredd mm','SVG-höjd mm','Marginal per sida mm','Återläst resultat']
];

function record(start:string[],factor:number,template:RhinestoneTemplate,before?:number) {
  const svg=createBasicSvgExport(template,trial);
  const proof=verifyCutSheets(template,[svg],trial);
  assert(!proof.production && proof.count===template.stones.length);
  const sizes=[...new Set(template.stones.map(s=>s.stoneSize))].sort();
  const gap=minimumHoleGap(template.stones);
  const dim=(key:string)=>Number(svg.match(new RegExp(' '+key+'="([0-9.]+)mm"'))?.[1]);
  const width=dim('width'),height=dim('height');
  assert(width>0 && height>0 && Number.isFinite(gap));
  rows.push([...start,factor,sizes.map(s=>s+' × '+template.stones.filter(x=>x.stoneSize===s).length).join(' · '),
    before??gap,gap,width,height,trial.paddingMm,'Digitalt SVG-prov']);
  return {svg,width,height};
}

async function fonts() {
  const text='AB8';
  const fonts=RHINESTONE_FONT_REGISTRY.filter(f=>f.category==='Library');
  assert.equal(fonts.length,9);
  for(const font of fonts) for(const size of ['SS6','SS10'] as const) {
    const fontId=font.fontId;
    const spacing=defaultStoneFontSpacing(fontId);
    const make = (text:string,factor:number) => createRhinestoneFontTemplate({
      text,rhinestoneFontId:fontId,targetStoneSizeId:size,
      targetStoneSizeMm:TRW_STONE_SIZE_CALIBRATION[size].diameterMm,stoneSpacingFactor:factor,...spacing,
    });
    const input=await make(text,1);
    // Huge Digits has no letters. Outline and Old English have no digit 8.
    const missing=input.unsupportedCharacters.join('');
    const supported=[...text].filter(c=>!missing.includes(c)).join('');
    assert(supported.length);
    const base=await make(supported,1);
    const options=await measureStoneFontSizes({fontId,text:supported,...spacing});
    const option=options.find(o=>o.size===size)!;
    const factor=option.proposal?.factor ?? 1;
    const {template,unsupportedCharacters}=await make(supported,factor);
    assert.deepEqual(unsupportedCharacters,[]);
    assert.equal(template.stones.length,base.template.stones.length);
    assertStock(autoInventory({autoPolicy:size}),template.stones);
    assert(template.stones.every(s=>s.holeDiameterMm===TRW_STONE_SIZE_CALIBRATION[size].diameterMm));
    const {width,height}=record(['Typsnitt',font.displayName,size,text,supported,missing],factor,template,minimumHoleGap(base.template.stones));
    const dims=option.proposal??option;
    assert(Math.abs(dims.widthMm!+2*trial.paddingMm-width)<.000001 && Math.abs(dims.heightMm!+2*trial.paddingMm-height)<.000001);
  }
}

async function artwork() {
  const tool={...DEFAULT_EDITOR_STATE.svgTool,autoRows:'protected' as const,artworkPlacement:'balanced' as const,
    targetWidthMm:42,uploadedSvgText:'<svg viewBox="0 0 80 50"><path fill="#123456" d="M0 25L35 0L80 25L35 50Z"/></svg>'};
  async function check(autoPolicy:typeof autoPolicies[number],autoPair:typeof autoPairs[number],name:string) {
    const settings={...tool,autoPolicy,autoPair};
    const {template}=await generateArtwork(settings);
    assertStock(autoInventory(settings),template.stones);
    return record([name,'Drake 42 mm',autoPolicy==='both'||autoPolicy==='auto'?autoPair:autoPolicy,'','',''],1,template).svg;
  }
  // Start and end with a single stock outside the stale pair.
  const before=await check('SS6','SS16+SS20','Byte före');
  for(const size of autoSingles) await check(size,'SS16+SS20','En storlek');
  for(const pair of autoPairs) await check('both',pair,'Kräv båda');
  for(const pair of ['SS6+SS10','SS8+SS16','SS16+SS20'] as const) await check('auto',pair,'Fritt val');
  const after=await check('SS6','SS16+SS20','Byte efter');
  assert.equal(before,after);
  await assert.rejects(generateArtwork({...tool,autoPolicy:'both',autoPair:'SS16+SS20',targetWidthMm:4}),
    /BOTH_SIZES_UNAVAILABLE/);
  rows.push(['Kräv båda','Drake 4 mm','SS16+SS20','','','','','','','','','','','Båda storlekarna ryms inte. Inget prov skapat.']);
}

async function main() {
  assert(process.argv[2],'Supply a CSV output path');
  await fonts();
  await artwork();
  writeFileSync(process.argv[2],'\uFEFF'+rows.map(row=>row.map(v=>typeof v==='number' ?
    String(+v.toFixed(6)).replace('.',',') : '"'+v.replace(/"/g,'""')+'"').join(';')).join('\r\n')+'\r\n');
  console.log(rows.length-2,'verified exports. One rejected pair. Font spreads changed:',rows.slice(1,19).filter(r=>r[6]!==1).length);
}
void main();
