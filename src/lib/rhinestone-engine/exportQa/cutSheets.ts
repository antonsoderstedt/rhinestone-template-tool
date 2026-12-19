import type { ExportOptions, RhinestoneTemplate, Stone } from '../types';
import { getDefaultMaterialProfile } from '../profiles/materialProfiles';
import { getStoneSizeProfile } from '../profiles/stoneSizes';
import { coversTemplate, type Measurements } from '../profiles/productionCalibration';
import { importRhinestoneTemplate } from '../templateImport/templateImport';

type Options = ExportOptions & { profile?: Measurements | null; separateLayers?: boolean };
type Hole = { stone: Stone; x: number; y: number; radius: number; visible: number; sheet: number };
const epsilon = 1e-9;
// Existing Auto proof assumption, not a measured placement tolerance. Two
// different sheets can move in opposite directions during registration.
export const ASSUMED_SHEET_SHIFT_MM = .2;

function check(ok: unknown, reason: string): asserts ok {
  if (!ok) throw Error('SVG check failed. ' + reason);
}

// Read only the editor's generated SVG dialect. Never call the writer or
// reconstruct expected coordinates by rendering the drawing a second time.
function attributes(tag: string, names: string) {
  const values = new Map<string,string>();
  const rest = tag.replace(/^<\w+/, '').replace(/\s*\/?>$/, '').replace(/\s+([\w-]+)="([^"<]*)"/g,
    (_, key:string, value:string) => {
      check(!values.has(key) && names.split(' ').includes(key), 'Unexpected SVG attribute.');
      values.set(key, value);
      return '';
    });
  check(!rest.trim(), 'Unexpected SVG structure.');
  return values;
}

function xmlId(id:string) {
  return id.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
}

function colour(s:Stone) {
  const c=s.metadata?.stoneColour ?? s.metadata?.layerColour;
  return typeof c==='string' && /^#[\da-f]{6}$/i.test(c) ? c.toLowerCase() : undefined;
}

// A cell covers the largest forbidden centre distance. Thus each possible
// violation has both endpoints in the same or immediately adjacent cells.
function checkDistances(holes:Hole[], bridge:number) {
  const side = holes.reduce((max,h)=>Math.max(max,2*h.radius+bridge,2*h.visible+2*ASSUMED_SHEET_SHIFT_MM),0);
  const grid = new Map<string,Hole[]>();
  for (const h of holes) {
    const x=Math.floor(h.x/side), y=Math.floor(h.y/side);
    for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++){
      for(const q of grid.get([x+i,y+j].join()) ?? []){
        const d=Math.hypot(h.x-q.x,h.y-q.y);
        if(h.sheet===q.sheet) {
          check(d+epsilon>=h.radius+q.radius+bridge,'Hole spacing is too small after rounding.');
        }
        check(d+epsilon>=h.visible+q.visible+(h.sheet===q.sheet?0:2*ASSUMED_SHEET_SHIFT_MM),
          'Insufficient stone clearance or registration allowance.');
      }
    }
    const key=[x,y].join();
    const cell=grid.get(key) ?? [];
    cell.push(h);
    grid.set(key,cell);
  }
}

/** Check the exact file(s) going to the cutter. All split sheets retain
 * original millimetre coordinates. The viewBox alone moves their origins. */
export function verifyCutSheets(template:RhinestoneTemplate, files:readonly string[], options:Options) {
  const material=getDefaultMaterialProfile();
  const test=options.uncalibratedOverride===true;
  const padding=options.paddingMm ?? 5;
  const halfUnit=.5*10**-(options.decimalPlaces ?? 3)+epsilon;
  const near=(a:number,b:number)=>Math.abs(a-b)<=halfUnit;
  check(template.unit==='mm' && template.stones.length && files.length && (options.separateLayers || files.length===1), 'Missing holes or sheets.');
  check(!template.metadata?.materialProfileId || template.metadata.materialProfileId===material.id, 'Incorrect material.');
  check(test || coversTemplate(template,options.profile,material.id), 'Check approval and measured diameters for every size.');
  const pending=new Map(template.stones.map(s=>[xmlId(s.id),s]));
  check(pending.size===template.stones.length,'Duplicate stone identifiers.');
  const all:Hole[]=[];
  for(const [sheet,svg] of files.entries()){
    const root=svg.match(/<svg\b[^>]*>/)?.[0];
    check(root && svg.match(/<svg\b/g)?.length===1 && svg.trimEnd().endsWith('</svg>') &&
      !/<(?!\?xml\b|\/?(?:svg|g|circle|rect|title|desc|text)\b)|\s(?:style|opacity|display|visibility|transform)\s*=/i.test(svg),
      'Unexpected SVG structure or transform.');
    const page=attributes(root,'xmlns width height viewBox data-template-id data-template-name data-unit data-calibration');
    const [left,top,width,height,...extra]=(page.get('viewBox') ?? '').split(/\s+/).map(Number);
    check(page.get('xmlns')==='http://www.w3.org/2000/svg' && page.get('data-unit')==='mm' &&
      page.get('data-calibration')===(test?'uncalibrated-override':undefined) &&
      !extra.length && left!==undefined && top!==undefined && width && height && width>0 && height>0 &&
      page.get('width')===width+'mm' && page.get('height')===height+'mm','Incorrect SVG scale, units or calibration status.');
    const frames = options.separateLayers ? [] : [...template.cutShapes ?? []];
    let guide = Boolean(options.includeGuideBox);
    for(const [tag] of svg.matchAll(/<rect\b[^>]*>/g)){
      const rect=attributes(tag,'id x y width height rx ry fill stroke stroke-width data-cut-shape');
      const x=Number(rect.get('x')), y=Number(rect.get('y')), w=Number(rect.get('width')), h=Number(rect.get('height'));
      if(guide && !rect.has('data-cut-shape')){
        check(x===left && y===top && w===width && h===height,'Changed guide bounds.');
        guide=false;
        continue;
      }
      const index=frames.findIndex(f=>f.type===rect.get('data-cut-shape') && near(f.x,x) && near(f.y,y) &&
        near(f.widthMm,w) && near(f.heightMm,h) && near(f.cornerRadiusMm ?? 0,Number(rect.get('rx') ?? 0)) &&
        near(f.cornerRadiusMm ?? 0,Number(rect.get('ry') ?? 0)));
      check(index>=0,'Unexpected frame.');
      frames.splice(index,1);
    }
    check(!frames.length && !guide,'Missing frame or guide.');
    const holes:Hole[]=[];
    const layers=new Set<string>();
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    let centreX=Infinity,centreY=Infinity;
    function include(x:number,y:number,w:number,h:number){
      minX=Math.min(minX,x); minY=Math.min(minY,y);
      maxX=Math.max(maxX,x+w); maxY=Math.max(maxY,y+h);
    }
    if(!options.separateLayers) for(const shape of template.cutShapes ?? []) include(shape.x,shape.y,shape.widthMm,shape.heightMm);
    for(const [tag] of svg.matchAll(/<circle\b[^>]*>/g)){
      const a=attributes(tag,'id cx cy r fill stroke stroke-width data-stone-id data-stone-size data-hole-diameter-mm data-stone-colour data-stone-unidentified');
      const id=a.get('data-stone-id'), stone=id && pending.get(id);
      check(stone && a.get('id')==='stone-'+id && a.get('data-stone-size')===stone.stoneSize &&
        a.get('data-stone-colour')===colour(stone) && a.get('fill')==='none' && a.get('stroke') && a.get('stroke')!=='none',
        'Unexpected hole, size or colour.');
      pending.delete(id);
      const x=Number(a.get('cx')), y=Number(a.get('cy')), radius=Number(a.get('r'));
      check(near(x,stone.center.x) && near(y,stone.center.y) && radius>0 &&
        Math.abs(2*radius-stone.holeDiameterMm)<1e-6 && Math.abs(Number(a.get('data-hole-diameter-mm'))-2*radius)<epsilon &&
        x-radius>=left-halfUnit && y-radius>=top-halfUnit && x+radius<=left+width+2*halfUnit && y+radius<=top+height+2*halfUnit,
        'Hole position or diameter changed.');
      const r=stone.holeDiameterMm/2;
      include(stone.center.x-r,stone.center.y-r,2*r,2*r);
      centreX=Math.min(centreX,x); centreY=Math.min(centreY,y);
      layers.add(stone.stoneSize+'/'+(colour(stone) ?? '#ffffff'));
      holes.push({stone,x,y,radius,visible:getStoneSizeProfile(stone.stoneSize).stoneDiameterMm/2,sheet});
    }
    check(holes.length && (!options.separateLayers || layers.size===1),'Empty or mixed sheet.');
    check(near(left,minX-padding) && near(top,minY-padding) &&
      near(width,maxX-minX+2*padding) && near(height,maxY-minY+2*padding),'Sheet bounds changed.');
    // Exercise the real importer's unit conversion, colour and de-duplication.
    // It normalizes to the upper-left centre, independently on each sheet.
    const decoded=importRhinestoneTemplate({svgText:svg,applyPageScale:true});
    check(!decoded.needsScaleConfirmation && !decoded.ignoredElements && decoded.stones.length===holes.length &&
      decoded.stones.every((s,i)=>{
        const h=holes[i]!;
        return s.declaredSize===h.stone.stoneSize && s.stoneColour===colour(h.stone) &&
          Boolean(s.unidentifiedDiameter)===Boolean(h.stone.metadata?.unidentifiedDiameter) &&
          Math.abs(s.diameterMm-2*h.radius)<epsilon && Math.abs(s.center.x-h.x+centreX)<epsilon &&
          Math.abs(s.center.y-h.y+centreY)<epsilon;
      }), 'Reimport changed the geometry, stock or colours.');
    for(const h of holes) all.push(h);
  }
  check(!pending.size,'A sheet or hole is missing.');
  // Check neighbouring transfers with the actual calibrated, rounded holes.
  // Include diagonal copies too. A single cut can look fine while its seam fails.
  const dx = Number(template.metadata?.repeatStepX ?? 0), dy = Number(template.metadata?.repeatStepY ?? 0);
  if (template.metadata?.printId && (dx || dy)) {
    const original = all.slice();
    for (const x of dx ? [0, dx] : [0]) for (const y of dy ? [0, dy] : [0]) {
      if (x || y) for (const h of original) all.push({ ...h, x: h.x+x, y: h.y+y });
    }
    checkDistances(all,material.minimumEdgeSpacingMm);
    all.length = original.length;
  } else checkDistances(all,material.minimumEdgeSpacingMm);
  return {count:all.length,sheets:files.length,production:!test};
}
