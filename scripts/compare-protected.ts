/**
 * From the repository root:
 *   node --import tsx scripts/compare-protected.ts cases.json path/to/NEW-output-dir [timeout-ms]
 * Example manifest (file paths are relative to the manifest):
 *   {"cases":[{"id":"a","family":"leaf","cohort":"development","file":"leaf.svg","widthMm":100,"policy":"SS10"}]}
 * Use the same family for ALL derivatives. Include development cases when testing
 * unseen families or supply knownFamilies and knownHashes from a previous freeze.
 * The output contains copies of the artwork. Keep it outside version control.
 */
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { DEFAULT_EDITOR_STATE } from '../app/editor/EditorState';
import { normalizeSvgToolUpdate } from '../app/editor/editorState/normalize';
import { generateArtwork } from '../app/editor/auto/defaultArtwork';
import { autoPairs, autoPolicies } from '../src/lib/rhinestone-engine/project/projectFormat';
import { positionKey } from '../src/lib/rhinestone-engine/project/protectedChanges';
import { spec } from '../src/lib/rhinestone-engine/artwork/sizeQuality';
import type { Stone } from '../src/lib/rhinestone-engine/types';

type Case = {
  id:string; family:string; cohort:'development'|'unseen'; file:string; widthMm:number;
  policy?:typeof autoPolicies[number]; pair?:typeof autoPairs[number]; hash?:string;
};
type Manifest = { cases: Case[]; knownFamilies?:string[]; knownHashes?:string[] };
const methods = ['default','hybrid','protected'] as const;
type Method = typeof methods[number];
const profile = 'magic-flock-cricut-maker';
const sha = (data:Buffer|string) => createHash('sha256').update(data).digest('hex');
const canonical = (s:string) => s.normalize('NFKC').trim().toLowerCase();
const message = (e:unknown) => e instanceof Error ? e.message : String(e);

function freeze(path:string, out:string) {
  const input:Manifest = JSON.parse(readFileSync(path,'utf8'));
  if (!Array.isArray(input.cases) || !input.cases.length) throw Error('Expected non-empty cases');
  const families = new Set((input.knownFamilies ?? []).map(canonical));
  const hashes = new Set((input.knownHashes ?? []).map(canonical));
  const ids = new Set<string>();
  const entries = input.cases.map((c,i) => {
    if (!canonical(c.id) || ids.has(canonical(c.id)) || !canonical(c.family) ||
        !['development','unseen'].includes(c.cohort) || !(c.widthMm>0 && c.widthMm<=1000 && Number.isFinite(c.widthMm)) ||
        (c.policy!==undefined && !autoPolicies.includes(c.policy)) || (c.pair!==undefined && !autoPairs.includes(c.pair))) {
      throw Error('Invalid or duplicate case at index '+i);
    }
    ids.add(canonical(c.id));
    const ext=extname(c.file).toLowerCase();
    if (!['.svg','.png','.jpg','.jpeg','.webp'].includes(ext)) throw Error('Unsupported file type '+ext);
    const bytes=readFileSync(resolve(dirname(path),c.file));
    const hash=sha(bytes);
    if (c.hash!==undefined && hash!==c.hash) throw Error('Frozen input changed for '+c.id);
    if (c.cohort==='development') { families.add(canonical(c.family)); hashes.add(hash); }
    return {entry:{...c,hash,file:'inputs/'+i+ext},bytes};
  });
  for (const {entry:c} of entries) if (c.cohort==='unseen') {
    if (!families.size || !hashes.size) throw Error('Declare known development families and hashes first');
    if (families.has(canonical(c.family)) || hashes.has(c.hash) || /^k2(?:\b|\d|_)/i.test(c.family.trim()))
      throw Error('Development/unseen overlap for '+c.id);
  }
  const git=(...args:string[])=>execFileSync('git',args,{encoding:'utf8'}).trim();
  const version=git('rev-parse','HEAD');
  const sourceFiles=git('ls-files','--cached','--others','--exclude-standard','--','src/lib/rhinestone-engine','app/editor','app/lib','scripts/compare-protected.ts','package-lock.json')
    .split('\n').filter(f=>/\.(?:tsx?|json)$/.test(f)).sort();
  const sourceHash=sha(JSON.stringify(sourceFiles.map(f=>[f,sha(readFileSync(f))])));
  const frozen={version,sourceHash,dirty:!!git('status','--porcelain'),node:process.version,
    autoSwitch:process.env.NEXT_PUBLIC_RHINESTONE_AUTO??null,profile,unit:'mm',methods,repeats:3,
    knownFamilies:[...families],knownHashes:[...hashes],cases:entries.map(x=>x.entry)};
  mkdirSync(out);
  mkdirSync(join(out,'inputs'));
  for (const {entry,bytes} of entries) writeFileSync(join(out,entry.file),bytes);
  writeFileSync(join(out,'manifest.json'),JSON.stringify(frozen,null,2));
  return frozen;
}

function dimensions(stones:Stone[], visible:boolean) {
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for (const s of stones) {
    const radius=(visible ? spec(s.stoneSize,profile).visible : s.holeDiameterMm)/2;
    left=Math.min(left,s.center.x-radius); right=Math.max(right,s.center.x+radius);
    top=Math.min(top,s.center.y-radius); bottom=Math.max(bottom,s.center.y+radius);
  }
  return {x:left,y:top,width:right-left,height:bottom-top};
}

function prepare(c:Case,out:string,method:Method) {
  const bytes=readFileSync(join(out,c.file));
  if (sha(bytes)!==c.hash) throw Error('Frozen input changed');
  const ext=extname(c.file).slice(1);
  const initial=normalizeSvgToolUpdate(DEFAULT_EDITOR_STATE.svgTool,ext==='svg'
    ? {assetKind:'svg',uploadedSvgText:bytes.toString()}
    : {assetKind:'image',uploadedImageDataUrl:'data:image/'+(ext==='jpg'?'jpeg':ext)+';base64,'+bytes.toString('base64')});
  if (!initial.artworkPlacement || initial.artworkPlacement==='classic') throw Error('Auto disabled by UI configuration');
  const tool={...initial,targetWidthMm:c.widthMm,autoPolicy:c.policy??initial.autoPolicy,autoPair:c.pair??initial.autoPair,
    autoRows:method==='default'?initial.autoRows:method};
  return {bytes,ext,tool};
}

async function trial(out:string,index:number,method:Method) {
  const manifest:Manifest=JSON.parse(readFileSync(join(out,'manifest.json'),'utf8'));
  const {bytes,ext,tool}=prepare(manifest.cases[index]!,out,method);
  const raw=ext==='svg'?null:await sharp(bytes,{limitInputPixels:24000000}).rotate().toColourspace('srgb')
    .ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const image=raw?{widthPx:raw.info.width,heightPx:raw.info.height,rgba:raw.data}:undefined;
  const start=performance.now();
  const {template,info}=await generateArtwork(tool,image);
  const ms=Math.round(performance.now()-start);
  const {stones,metadata}=template;
  if (!stones.length) return {status:'empty',ms,warnings:info.warnings,layers:info.layers};
  const signature=sha(JSON.stringify(stones.map(positionKey).sort()));
  return {status:'ok',ms,signature,count:stones.length,layers:info.layers,warnings:info.warnings,
    holesMm:dimensions(stones,false),visibleMm:dimensions(stones,true),decision:metadata?.protectedDecision,
    stones:stones.map(s=>({center:s.center,size:s.stoneSize,holeMm:s.holeDiameterMm,
      layer:s.metadata?.layerColour,colour:s.metadata?.stoneColour,source:s.metadata?.hybridSource}))};
}

function run(path:string,out:string,timeout:number) {
  if (!path || !out || !Number.isSafeInteger(timeout) || timeout<1) throw Error('Expected manifest.json NEW-directory [timeout-ms]');
  const manifest=freeze(path,out);
  let interrupted=false,failed=0;
  process.on('SIGINT',()=>{interrupted=true;});
  for (const [i,c] of manifest.cases.entries()) {
    const seen=new Map<string,Method>();
    for (const method of methods) {
      const {tool}=prepare(c,out,method);
      const settings={...tool,uploadedSvgText:undefined,uploadedImageDataUrl:undefined};
      const keys=new Set<string>();
      for(let repeat=1;repeat<=3;repeat++){
        // Each run starts in a fresh process. Even a synchronous solver can be
        // stopped by the parent. Persist failures before continuing the matrix.
        const child=interrupted?null:spawnSync(process.execPath,['--import','tsx',process.argv[1]!,
          '--trial',out,String(i),method],{timeout,maxBuffer:64*1024*1024,encoding:'utf8'});
        if (child?.signal==='SIGINT') interrupted=true;
        const result=(()=>{
          if (!child || child.signal==='SIGINT' || (child.error as NodeJS.ErrnoException|undefined)?.code==='ETIMEDOUT')
            return {status:'aborted',error:child?.error?.message??child?.signal??'SIGINT'};
          if (child.error || child.status!==0) return {status:'error',error:child.error?.message??child.signal??child.stderr};
          try { return JSON.parse(child.stdout); }
          catch { return {status:'error',error:'Invalid worker output'}; }
        })();
        if (result.status!=='ok') failed++;
        keys.add(result.signature??result.status+'/'+result.error);
        const duplicateOf=result.signature?seen.get(result.signature):undefined;
        if (duplicateOf) delete result.stones;
        else if (result.signature) seen.set(result.signature,method);
        appendFileSync(join(out,'results.jsonl'),JSON.stringify({id:c.id,cohort:c.cohort,method,repeat,settings,
          duplicateOf,...result})+'\n');
      }
      const stable=keys.size===1;
      if (!stable) failed++;
      console.log(c.id,method,tool.autoRows,stable?'consistent':'NONDETERMINISTIC',...keys);
    }
  }
  if (failed || interrupted) process.exitCode=interrupted?130:1;
}

const [arg,out,index,method]=process.argv.slice(2);
if (arg==='--trial') {
  trial(out!,Number(index),method as Method).catch(e=>{
    const error=message(e);
    const status=/UNAVAILABLE|could not place|Ingen giltig placering/i.test(error)?'unavailable':
      /EMPTY|No part of the image/i.test(error)?'empty':'error';
    return {status,error};
  }).then(value=>process.stdout.write(JSON.stringify(value)));
} else run(arg!,out!,Number(index??120000));
