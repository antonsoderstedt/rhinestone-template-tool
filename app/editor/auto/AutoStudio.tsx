'use client';
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from 'react';
import { checkedSwap, distinctProjects, positionKey } from '@/src/lib/rhinestone-engine/project/protectedChanges';
import { studioClient } from './client';
import type { Result, UploadSettings } from './compute';
import { accentLine,assertValid, partOf, colourOf, protect, openProject, localChoice, change, type Lock, type Recipe, type AutoProject } from '@/src/lib/rhinestone-engine/project/autoProject';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { proof, manifest } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
import { createZip } from '@/src/lib/rhinestone-engine/export/zipStore';
import type { Stone, StoneSizeId, Point } from '@/src/lib/rhinestone-engine/types/index';
import { autoPairs as pairs } from '@/src/lib/rhinestone-engine/project/projectFormat';
import './studio.css';

export type Example = { name: string; source: string; width: number };
type Session = { p: AutoProject; result?: Result };
const names: Record<string, string> = { inkLine:'Sammanhängande kontur', contour:'Mörk kontur (+1 färg)', meet:'Mötande färgfält', dominant:'Större färgfält först', protected:'Skyddad Auto', original:'Linjer', outline:'Kontur', filled:'Fylld', combined:'Kombinera', details:'Detaljer', previous: 'Grundförslag N', guidedRows: 'Följ befintliga rader', ribbon: 'Parallella kurvor', rings: 'Konturrader', breathing: 'Mer luft', planned: 'Radval per del', base: 'Grundförslag M', cadence: 'Jämnare rader', open: 'Färre stödlinjer', contrast: 'Lättare fyllning', required: 'Kräv båda', auto: 'Fritt val', core: 'Små längs kanten', detail: 'Små vid detaljer', small: 'Bara små', large: 'Bara stora', legacy: 'Klassisk Solid', v1: 'Sparad version 1', local: 'Mix del för del' };
const featureNames = { tip: 'Spets', notch: 'Inskärning', junction: 'Förgrening', end: 'Linjeslut', pair: 'Par av öppningar', opening: 'Öppning', accent: 'Accent' };
const designNames = { elegant: 'Elegant', balanced: 'Balanserad', coverage: 'Maximal täckning' };
const descriptions = {
  elegant: 'Mer luft mellan raderna. Fyllningen kan bli glesare.',
  balanced: 'Följer kurvorna och jämnar ut stegen mellan stenarna.',
  coverage: 'Prioriterar större synlig stenyta där avstånden tillåter det.'
};
const geometry = positionKey;
function difference(a: AutoProject, b: AutoProject) {
  const positions = new Set(a.stones.map(geometry));
  const kept = b.stones.filter(s => positions.has(geometry(s))).length;
  return Math.max(a.stones.length, b.stones.length) - kept;
}
function selectOptions(r: Result, mode: Recipe['mode']) {
  const k = mode === 'both' ? 'required' : mode;
  if(r.probe) {
    const proposals=[k,'original','outline','contour','inkLine','meet','dominant','filled','combined','details'].flatMap(key=>{
      const choice=r.choices[key];
      if (!choice) return [];
      try { assertValid(choice);return [choice]; } catch { return []; }
    });
    if(proposals[0]?.method!=='protected') return [];
    return distinctProjects(proposals);
  }
  const ranked = mode === 'auto' ? r.ranking?.map(v=>v.key) ?? [] : [];
  const keys = [k, ...ranked, 'core', 'detail', 'local', 'small', 'large'];
  const out: AutoProject[] = [];
  if (!r.choices[k]) return out;
  for (const name of keys) {
    const c = r.choices[name];
    if (!c || out.some(a => !difference(c, a))) continue;
    const p = { ...c, recipe: { ...c.recipe, mode } };
    try { assertValid(p); out.push(p); } catch { continue; }
    if (out.length >= Math.max(3, ranked.length) || mode === 'small' || mode === 'large') break;
  }
  return out;
}
function extent(stones: Stone[], visible: boolean) {
  let x = Infinity, y = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const s of stones) {
    const r = (visible ? spec(s.stoneSize).visible : s.holeDiameterMm) / 2;
    x = Math.min(x, s.center.x - r); x2 = Math.max(x2, s.center.x + r);
    y = Math.min(y, s.center.y - r); y2 = Math.max(y2, s.center.y + r);
  }
  return { x, y, w: x2 - x, h: y2 - y };
}
function download(name: string, data: Blob) {
  const a = document.createElement('a'), url = URL.createObjectURL(data);
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function decodeFile(file: File) {
  if (file.size > 17000000) throw Error('Filen är större än 17 MB.');
  if (/\.svg$/i.test(file.name)) return file.text();
  if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) throw Error('Välj SVG, PNG, JPG eller WebP.');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(Error('Kunde inte läsa bilden.')); reader.readAsDataURL(file);
  });
}
type Props = { measurements?: Recipe["measurements"]; padding?: number; apply?: (project:AutoProject)=>void; visualGap?: Recipe['visualGap']; settings?: UploadSettings; autoRows?: Recipe['autoRows']; initialPolicy?: Recipe['mode']; initialDesign?: Recipe['design']; initialPair?: string; examples: Example[]; start: () => Worker; close?: () => void };
const mm = (x: number) => x.toLocaleString('sv-SE', { maximumFractionDigits: 2 });
function errorText(e:unknown) {
  if(!(e instanceof Error))return 'Kontrollera underlaget.';
  if(e.message==='BOTH_SIZES_UNAVAILABLE')return 'Båda storlekarna får inte plats. Öka bredden, byt par eller tillåt en storlek.';
  if(e.message==='COLOURS_UNAVAILABLE')return 'Alla färger fick inte plats. Öka bredden, välj mindre stenar eller förenkla färgerna.';
  return e.message;
}
function Panel({ p, title, box, pick, selected, mode, focus, spaces, other, before }: { other?:AutoProject; before?:boolean; spaces?: Result['spaces']; p: AutoProject; title: string; box: string; pick?: (s: Stone) => void; selected?: string; mode: string; focus?: Point }) {
  const groups = new Map<string, number>(), locked = new Set(p.geometry);
  const compared=other && new Set(other.stones.map(geometry));
  const circles = p.stones.map(s => {
    const colour = colourOf(s), k = s.stoneSize + (mode === 'colour' ? ' ' + colour : '');
    groups.set(k, (groups.get(k) ?? 0) + 1);
    const role = s.metadata?.compositionRole;
    const paint = role === 'primary' ? '#fff1c1' : role === 'secondary' ? '#ff906b' : role === 'fill' ? '#60bcae' : '#b5c3c6';
    const accent = mode==='changes' && compared ? (compared.has(geometry(s))?'#e7e4d8':before?'#ff9b72':'#a2ed9e') : mode === 'scene' ? paint : mode === 'colour' ? colour : mode === 'mono' ? '#f4f2e7' : s.stoneSize === p.recipe.pair[0] ? '#94deca' : '#ffae84';
    return <circle key={s.id} cx={s.center.x} cy={s.center.y} r={(mode === 'holes' ? s.holeDiameterMm : spec(s.stoneSize).visible) / 2}
      onClick={pick ? () => pick(s) : undefined} fill={accent} stroke={selected === s.id ? '#ffd43b' : locked.has(s.id) ? '#ef88cf' : mode === 'colour' ? '#ffffff88' : 'none'} strokeWidth={selected === s.id ? .65 : .19} />;
  });
  return <section className="ae-card">
    <div className="ae-caption"><b>{title}</b><span>{p.stones.length} st</span></div>
    {!circles.length && <p>Inget förslag</p>}
    <svg aria-label={title} viewBox={box} className={pick ? 'ae-pick' : ''}>
      {mode === 'scene' && spaces?.map((q,i) => <circle key={'gap-'+i} cx={q.x} cy={q.y} r={q.radius} stroke="#b6a4ff" fill="none" strokeWidth=".22" strokeDasharray=".75 .6" pointerEvents="none" />)}
      {circles}
      {p.openings.map((h, i) => <circle key={i} cx={h.x} cy={h.y} r={h.radius} fill="none" stroke="#fcdb65" strokeWidth=".3" strokeDasharray="1 1" />)}
      {focus && <circle cx={focus.x} cy={focus.y} r="4" fill="none" stroke="#ffce53" strokeDasharray="1 .6" strokeWidth=".28" pointerEvents="none" />}
    </svg>
    <div className="ae-count">{mode === 'scene' ? (spaces ? <><span><i style={{ background: '#fff1c1' }} />Huvudlinje</span><span><i style={{ background: '#ff906b' }} />Sekundär linje</span><span><i style={{ background: '#60bcae' }} />Fyllning</span><span>Streckat · utvalda tomrum</span></> : 'Referens utan rollindelning') : [...groups.entries()].sort().map(([k, n]) => <span key={k}><i style={{ background: mode === 'colour' ? k.split(' ')[1] : mode === 'mono' ? 'white' : k.startsWith(p.recipe.pair[0]) ? '#94deca' : '#ffae84' }} />{n} {k}</span>)}</div>
  </section>;
}
export default function AutoStudio({ measurements, padding = 5, apply, settings, visualGap, autoRows, examples, start, close, initialDesign = 'balanced', initialPair = 'SS6+SS10', initialPolicy = 'auto' }: Props) {
  const [client] = useState(() => studioClient(start));
  const [session, setSession] = useState<Session>(), [past, setPast] = useState<Session[]>([]);
  const [anchor,setAnchor]=useState<string>();
  const [preview,setPreview]=useState<AutoProject>();
  const [future,setFuture]=useState<Session[]>([]);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [mode, setMode] = useState('size');
  const [prior, setPrior] = useState<Partial<Record<'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N', AutoProject>>>({});
  const [reference, setReference] = useState('legacy'), [zoom, setZoom] = useState('all');
  const [index, setIndex] = useState(0), [mat, setMat] = useState(596.9), [mirror, setMirror] = useState(false);
  const [width, setWidth] = useState(String(examples[0]!.width)), [pair, setPair] = useState(initialPair);
  const [policy, setPolicy] = useState<Recipe['mode']>(initialPolicy);
  const [input, setInput] = useState(examples[0]!);
  const revision = useRef(0);
  const p = session?.p, result = session?.result;
  const stone = p?.stones[index] ?? p?.stones[0];
  const locked = Boolean(p && (p.geometry.length || p.colours.length || p.openings.length));
  const last = past.at(-1)?.p;
  const prev = p && last && p.recipe.mode===last.recipe.mode && p.recipe.source===last.recipe.source &&
    p.recipe.pair.join()===last.recipe.pair.join() && p.recipe.width===last.recipe.width ? last : undefined;
  const d = reference.startsWith('d-') ? reference==='d-protected' ? result?.choices.auto : result?.choices[reference.slice(2)] : undefined;
  const earlier = reference === 'N' || reference === 'M' || reference === 'L' || reference === 'K' || reference === 'J' || reference === 'I' || reference === 'H' || reference === 'F' || reference === 'G' ? prior[reference] : undefined;
  const baseline = earlier ?? d ?? (reference === 'previous' && prev ? prev : result?.reference ?? p);
  const options = useMemo(() => result ? selectOptions(result, policy) : [], [result, policy]);
  const referenceOptions=useMemo(()=>result?.probe?options.filter(o=>difference(o,result.reference)):[],[result,options]);
  const test = useMemo(() => {
    if (!p) return;
    try {
      const pack = proof(p, Math.min(mat,292.1), mirror, mat, padding);
      const json = manifest(p, pack);
      return { pack, json };
    } catch (e) { return { error: errorText(e) }; }
  }, [p, mat, mirror, padding]);
  function store(next: Session, compare = true) {
    setAnchor(undefined);setPreview(undefined);
    setFuture([]);
    if (session) setPast(a => {
      let weight = 0;
      const keep: Session[] = [];
      for (const item of [...a, session].reverse()) {
        weight += item.p.recipe.source.length + item.p.stones.length * 250;
        if (keep.length && (weight > 24000000 || keep.length >= 18)) break;
        keep.unshift(item);
      }
      return keep;
    });
    if ((!next.result && mode === 'scene') || (!next.result?.probe && mode === 'changes')) setMode('size');
    setPrior({}); setSession(next); setMessage(''); setReference(compare ? 'previous' : 'legacy'); setZoom('all'); setIndex(0);
    setInput({ source: next.p.recipe.source, name: next.p.recipe.name, width: next.p.recipe.width });
    setWidth(String(next.p.recipe.width)); setPair(next.p.recipe.pair.join('+')); setPolicy(next.p.recipe.mode);
  }
  async function comparePrior(stage: 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M' | 'N') {
    if (!p || busy) return;
    const rev = ++revision.current;
    setBusy(true); setMessage('');
    try {
      const earlier = await client.run({ ...p.recipe, settings, comparison: stage });
      if (rev !== revision.current) return;
      const proposal = selectOptions(earlier, p.recipe.mode)[0];
      if (!proposal) throw Error('Ingen godkänd placering för valt storlekskrav.');
      setPrior(current => ({ ...current, [stage]: proposal })); setReference(stage);
    } catch (e) {
      if (rev === revision.current) setMessage('Etapp ' + stage + ' kunde inte visa ett förslag. ' + errorText(e));
    } finally { if (rev === revision.current) setBusy(false); }
  }
  function undo() {
    if (!past.length) return;
    store(past[past.length - 1]!, false);
    if(session) setFuture([session,...future]); setPast(past.slice(0, -1));
  }
  function redo() {
    if(!future.length) return;
    store(future[0]!,false);
    setFuture(future.slice(1));
  }
  function stop() {
    ++revision.current; client.cancel(); if (p) { setPair(p.recipe.pair.join('+')); setPolicy(p.recipe.mode); } setBusy(false); setMessage('Avbruten. Senaste placeringen är kvar.');
  }
  async function run(item: Example, newWidth: number, newPair: string, newMode: Recipe['mode'], file?: File, design = p?.recipe.design ?? 'balanced') {
    const rev = ++revision.current;
    client.cancel(); setBusy(true); setMessage('');
    try {
      if (p && (p.geometry.length || p.colours.length)) throw Error('Lås upp innan du ändrar hela motivet.');
      if (file) item = { name: file.name, width: newWidth, source: await decodeFile(file) };
      if (rev !== revision.current) return;
      const sameSource = item.source === examples[0]?.source;
      const r = await client.run({ ...item, measurements, visualGap: sameSource ? visualGap : undefined, autoRows: sameSource || autoRows==='protected' ? autoRows : 'curves', settings: sameSource ? settings : undefined,
        design, width: newWidth, pair: newPair.split('+') as [StoneSizeId, StoneSizeId], mode: newMode, profile: 'magic-flock-cricut-maker' });
      if (rev !== revision.current) return;
      const best = selectOptions(r, newMode)[0];
      if (!best) throw Error('Ingen giltig placering för det valet. Prova Fritt val. Tidigare förslag behålls.');
      if(p?.openings.length){
        if(p.recipe.source!==best.recipe.source) throw Error('Lås upp öppningarna innan du byter bild.');
        const ratio=newWidth/p.recipe.width;
        best.openings=p.openings.map(h=>({...h,x:10+(h.x-10)*ratio,y:10+(h.y-10)*ratio,radius:h.radius*ratio}));
        assertValid(best);
      }
      const switching = p && p.recipe.source === item.source && p.recipe.width === newWidth &&
        p.recipe.pair.join('+') === newPair && p.recipe.mode === newMode && p.recipe.design !== design;
      // An N, M, L or K comparison must follow the selected style. J and earlier are style-independent.
      const sameStyle = reference === 'N' || reference === 'M' || reference === 'L' || reference === 'K';
      const other = switching && sameStyle ? await client.run({ ...best.recipe, settings, comparison: reference }) : undefined;
      if (rev !== revision.current) return;
      store({ p: best, result: r }, Boolean(p && p.recipe.source === item.source && p.recipe.mode===newMode && p.recipe.width===newWidth && p.recipe.pair.join('+')===newPair));
      if(r.probe) {
        setMode(r.probe.colourPlan?'colour':'changes');setReference('legacy');
      } else if (switching) {
        const matched = other && selectOptions(other, newMode)[0];
        setPrior({ ...prior, N: reference === 'N' ? matched : undefined, M: reference === 'M' ? matched : undefined, K: reference === 'K' ? matched : undefined, L: reference === 'L' ? matched : undefined });
        if (sameStyle) setReference(matched ? reference : 'legacy');
        else if (earlier || reference === 'legacy') setReference(reference);
        if (!difference(p, best)) setMessage('Samma placering passar även den här stilen med dina inställningar.');
      }
    } catch (e) {
      if (rev === revision.current) {
        setMessage(errorText(e));
        if (p) { setPair(p.recipe.pair.join('+')); setPolicy(p.recipe.mode); }
      }
    }
    finally { if (rev === revision.current) setBusy(false); }
  }
  useEffect(() => {
    const timer = setTimeout(() => void run(examples[0]!, examples[0]!.width, initialPair, initialPolicy, undefined, initialDesign), 0);
    return () => { clearTimeout(timer); client.cancel(); };
    // This mounted session owns the initial request and its worker.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function act(make: () => AutoProject) {
    try {
      const next = make(); store({ p: next, result });
      setIndex(Math.max(0, next.stones.findIndex(a => a.id === stone?.id)));
    } catch (e) { setMessage(errorText(e) + (stone ? ' Vald sten vid ' + mm(stone.center.x) + ' × ' + mm(stone.center.y) + ' mm.' : '')); }
  }
  async function open(file: File) {
    const rev = ++revision.current; client.cancel(); setBusy(true);
    try {
      const next = openProject(await file.text());
      if (rev === revision.current) { store({ p: next }, false); setMessage('Sparade stenar öppnade utan omberäkning. Spara kopia behåller originalet.'); }
    } catch (e) { if (rev === revision.current) setMessage(errorText(e)); }
    finally { if (rev === revision.current) setBusy(false); }
  }
  function savePack() {
    if (!test?.pack) return;
    const enc = new TextEncoder();
    const data = createZip([...test.pack.files.map(f => ({ name: f.name, data: enc.encode(f.svg) })), { name: 'manifest.json', data: enc.encode(test.json) }]);
    download('PROV-Auto.zip', new Blob([new Uint8Array(data)], { type: 'application/zip' }));
  }
  const visible = p && extent(p.stones, true), cut = p && extent(p.stones, false);
  const bounds = extent([...(p?.stones ?? []), ...(baseline?.stones ?? [])], false);
  const marks = result?.landmarks ?? [];
  const feature = zoom.startsWith('mark-') ? marks[Number(zoom.slice(5))] : undefined;
  const focus = feature ?? (zoom === 'problem' ? p?.focus : zoom === 'stone' ? stone?.center : undefined);
  const box = focus ? [focus.x - 20, focus.y - 16, 40, 32] : [bounds.x - 4, bounds.y - 4, bounds.w + 8, bounds.h + 8];
  const dirty = Boolean(p && (JSON.stringify(measurements ?? {}) !== JSON.stringify(p.recipe.measurements ?? {}) || p.recipe.width !== Number(width) || p.recipe.pair.join('+') !== pair || policy !== p.recipe.mode));
  const select = (s: Stone) => { setIndex(p!.stones.indexOf(s)); setMessage(''); };
  const [lock, setLock] = useState<Lock>('part');
  const [colour, setColour] = useState('#db6683');
  const [onlyPart, setOnlyPart] = useState(false);
  const currentDesign = p?.recipe.design ?? 'balanced';
  const canEdit = Boolean(p && !busy && !dirty && !preview);
  const changes = preview?.stones.filter((s,i)=>p && distMoved(s,p.stones[i]!)>.0001);
  function distMoved(a:Stone,b:Stone){return Math.hypot(a.center.x-b.center.x,a.center.y-b.center.y);}
  const same=!!(result?.probe && p && baseline && !preview && !difference(baseline,p));
  const referenceTitle=result?.probe ? (result.choices.original?'Linjer · standard':result.choices.outline?'Kontur · återställd bild':'Samma förslag') : 'Klassisk Solid';
  return <div className="ae-root"  lang="sv" onKeyDown={e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !busy && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault(); undo();
    }
  }}>
    <header><em>Sten för sten</em><div className="ae-row"><small>Auto</small>
      <label className="ae-file">Öppna projekt<input type="file" accept=".json,.rstone,.rhinestone" onChange={e => { const f = e.target.files?.[0]; if (f) void open(f); e.target.value = ''; }} /></label>
      <button disabled={!canEdit} onClick={() => download('Auto-projekt.json', new Blob([JSON.stringify(p)], { type: 'application/json' }))}>Spara kopia</button>
      {close && <button onClick={close}>Stäng</button>}</div></header>
    <div className="ae-row ae-head"><h1>{p?.recipe.name ?? input.name}</h1>
      <div className="ae-row"><button onClick={undo} disabled={!past.length || busy}>↶ Ångra</button>
        <button onClick={redo} disabled={!future.length || busy}>Gör om</button>
        {apply && <button className="ae-main" disabled={!canEdit || !test?.pack || p?.recipe.source!==examples[0]?.source} onClick={()=>p && apply(p)}>Använd förslag</button>}
        {busy && <button onClick={stop}>Avbryt</button>}</div></div>
    <div className="ae-setup ae-row">
      {examples.length > 1 && <label>Provmotiv<select disabled={locked} value={examples.findIndex(e => e.source === input.source)} onChange={e => { const item = examples[Number(e.target.value)]!; void run(item, item.width, pair, policy); }}>
        <option value="-1" disabled>Egen fil</option>
        {examples.map((a, i) => <option key={i} value={i}>{a.name}</option>)}</select></label>}
      <label className="ae-file">＋ Egen bild<input disabled={locked} type="file" accept=".svg,.png,.jpg,.jpeg,.webp" onChange={e => { const f = e.target.files?.[0]; if (f) void run(input, Number(width), pair, policy, f); e.target.value = ''; }} /></label>
      <label>Bredd i mm<input type="number" step=".1" min="1" max="1000" disabled={!!p?.geometry.length || !!p?.colours.length} value={width} onChange={e => { if (busy) stop(); setWidth(e.target.value); }} /></label>
      <label>Stenar<select value={pair} disabled={locked} onChange={e => { const k = e.target.value; setPair(k); void run(input, Number(width), k, policy); }}>
        {[...new Set([...pairs, pair])].map(a => <option key={a} value={a}>{a.replace('+', ' + ')}</option>)}</select></label>
      <label>Storleksval<select disabled={locked} value={policy} onChange={e => {
        const v = e.target.value as Recipe['mode']; setPolicy(v);
        if (input.source) void run(input, Number(width), pair, v);
      }}><option value="auto">Fritt val</option><option value="both">Kräv båda</option><option value="small">Bara {pair.split('+')[0]}</option><option value="large">Bara {pair.split('+')[1]}</option></select></label>
      <button className="ae-main" disabled={!!p?.geometry.length || !!p?.colours.length || !input.source || busy} onClick={() => void run(input, Number(width), pair, policy)}>Beräkna</button>
    </div>
    {p && result && <div className="ae-row ae-tools" role="group" aria-label="Designstil">
      <small>Designstil</small>
      <button disabled={!canEdit || locked} aria-pressed={currentDesign === 'elegant'} onClick={() => currentDesign !== 'elegant' && void run(input, Number(width), pair, policy, undefined, 'elegant')}>Elegant</button>
      <button disabled={!canEdit || locked} aria-pressed={currentDesign === 'balanced'} onClick={() => currentDesign !== 'balanced' && void run(input, Number(width), pair, policy, undefined, 'balanced')}>Balanserad</button>
      <button disabled={!canEdit || locked} aria-pressed={currentDesign === 'coverage'} onClick={() => currentDesign !== 'coverage' && void run(input, Number(width), pair, policy, undefined, 'coverage')}>Maximal täckning</button>
      <span>{descriptions[currentDesign]}</span>
    </div>}
    <div role="status" className={'ae-status' + (message ? ' ae-warn' : '')}>{busy ? 'Beräknar i bakgrunden … Tidigare resultat ligger kvar tills det nya är kontrollerat.' : message || (
      dirty ? 'Ändrade inställningar. Beräkna för att visa ett nytt resultat.' : p ? 'Källbredd ' + mm(p.recipe.width) + ' mm  ·  Stenyta ' + mm(visible!.w) + ' × ' + mm(visible!.h) + ' mm  ·  Yttre hålmått ' + mm(cut!.w) + ' × ' + mm(cut!.h) + ' mm' : 'Välj ett provmotiv eller en egen bild.')}</div>
    {p && stone && baseline && <>
      {result?.probe && <div className="ae-row ae-tools" data-testid="protected-comparison">
        {result.probe.missingPaint && <b>Bildens färger har förenklats. Kontrollera lagren.</b>}
        {result.probe.recovered && <b>Linjer saknade underlag. Konturen visas från den återställda bilden.</b>}
        {same ? <b>Placeringarna är identiska. Visar bara en.</b> : mode==='changes' && <>
          <span>Orange visar tidigare lägen. Grönt visar nya.</span>
        </>}
        {result.probe.unavailable.length>0 && <span>Ej tillgängliga val · {result.probe.unavailable.map(k=>({area:'Fylld',curves:'Linjer',focus:'Detaljer',ink:'Inre linjer',registration:'Gemensam skala',contour:'Mörk kontur'}[k]??k)).join(', ')}</span>}
      </div>}
      <div className="ae-grid" style={same?{gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,300px),1fr))'}:undefined}>
        <figure className="ae-card ae-original">
          <figcaption className="ae-caption"><b>Original</b><span>{mm(p.recipe.width)} mm</span></figcaption>
          <Image unoptimized width={420} height={420} alt="Originalmotiv" src={p.recipe.source.startsWith('data:image/') ? p.recipe.source : 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(p.recipe.source)} />
        </figure>
        {!same && <Panel other={preview??p} before p={preview?p:baseline} title={preview?'Före ändringen':earlier ? 'Etapp ' + reference + (reference === 'K' || reference === 'L' || reference === 'M' || reference === 'N' ? ' · ' + designNames[currentDesign] : '') : d ? 'Auto · ' + names[d.method] : baseline === prev ? 'Före ändringen' : baseline === p ? 'Sparad placering' : referenceTitle} box={box.join(' ')} mode={mode} focus={focus} />}
        <Panel other={preview?p:baseline} p={preview??p} title={preview?'Markerad linje':(result ? 'Auto · ' : 'Sparad · ') + (p.recipe.design ? designNames[p.recipe.design] + ' · ' : '') + (names[p.method] ?? p.method) + (p.edits.length ? ' · justerad' : '')} box={box.join(' ')} mode={mode} selected={stone.id} pick={select} focus={focus} spaces={result?.spaces} />
      </div>
      <div className="ae-row ae-tools">
        <select aria-label="Visa" value={mode} onChange={e => setMode(e.target.value)}>{result?.probe && <option value="changes">Visa ändringar</option>}<option value="size">Färg per storlek</option>{result && <option value="scene">Komposition</option>}<option value="mono">En färg</option><option value="colour">Färg per lager</option><option value="holes">Hål</option></select>
        <select aria-label="Vänster jämförelse" value={reference} onChange={e => setReference(e.target.value)}>
          <option value="legacy">{result ? referenceTitle : 'Sparad placering'}</option>
          {prior.N && <option value="N">Etapp N · {designNames[currentDesign]}</option>}
          {prior.M && <option value="M">Etapp M · {designNames[currentDesign]}</option>}
          {prior.L && <option value="L">Etapp L · {designNames[currentDesign]}</option>}
          {prior.K && <option value="K">Etapp K · {designNames[currentDesign]}</option>}
          {prior.J && <option value="J">Etapp J</option>}
          {prior.I && <option value="I">Etapp I</option>}
          {prior.H && <option value="H">Etapp H</option>}
          {prior.G && <option value="G">Etapp G</option>}
          {prior.F && <option value="F">Etapp F</option>}
          {prev && <option value="previous">Före ändringen</option>}
          {result?.probe && referenceOptions.map(o=><option key={o.method} value={'d-'+o.method}>{names[o.method]}</option>)}
          {result && !result.probe && Object.keys(result.choices).filter(k=>{try{assertValid(result.choices[k]!);return true;}catch{return false;}}).map(k => <option key={k} value={'d-' + k}>O · {names[k]}</option>)}
        </select>
        <details><summary>Jämför tidigare versioner</summary>
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('N')}>Jämför med N</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('M')}>Jämför med M</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('L')}>Jämför med L</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('K')}>Jämför med K</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('J')}>Jämför med J</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('I')}>Jämför med I</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('H')}>Jämför med H</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('G')}>Jämför med G</button>}
        {result && <button disabled={!canEdit} onClick={() => void comparePrior('F')}>Jämför med F</button>}</details>
        {marks.length > 0 && <label>Karaktärsdrag <select aria-label="Karaktärsdrag" value={feature ? zoom : 'all'} onChange={e => setZoom(e.target.value)}>
          <option value="all">Visa i båda bilderna</option>
          {marks.map((m, i) => <option key={i} value={'mark-' + i}>{featureNames[m.kind]} · {mm(m.x)}, {mm(m.y)} mm</option>)}
        </select></label>}
        <button aria-pressed={anchor!==undefined} disabled={!canEdit} onClick={()=>setAnchor(anchor?undefined:stone.id)}>{anchor?'Avmarkera start':'Markera viktig linje'}</button>
        {anchor&&!preview&&<button disabled={!canEdit||anchor===stone.id} onClick={()=>{
          try{setPreview(accentLine(p,anchor,stone.id));setMessage('');}catch(e){setMessage(errorText(e));}
        }}>Välj slutsten och granska</button>}
        {preview&&<div role="status">
          {changes?.length} flyttade · övriga stenar oförändrade
          {changes?.map(s=><p key={s.id}>{s.id} → {mm(s.center.x)}, {mm(s.center.y)} mm</p>)}
          <button disabled={busy||dirty} onClick={()=>act(()=>preview)}>Jämna ut och lås raden</button>
          <button onClick={()=>{setAnchor(undefined);setPreview(undefined);}}>Avbryt ändring</button>
        </div>}
        <button disabled={!p.focus} aria-pressed={zoom === 'problem'} onClick={() => setZoom('problem')}>{p.focus?'Största luckan':'Ingen mätbar lucka'}</button>
        <button aria-pressed={zoom === 'stone'} onClick={() => setZoom('stone')}>Vald sten</button>
        <button onClick={() => setZoom('all')}>Helbild</button>
        <span>{difference(baseline, p)} ändrade platser</span>
      </div>
      {result && <div className="ae-row ae-options"><b>Förslag</b>
        {options.map(o => <button key={o.method} disabled={!canEdit || (locked && !onlyPart)} aria-pressed={p.method === o.method && !p.edits.length}
          onClick={() => act(() => onlyPart ? result.probe ? checkedSwap(p,o,partOf(stone)) : localChoice(p, o, stone.id) : o)}>{o.method === 'auto' && result.ranking?.[0] ? 'Valt · ' + names[result.ranking[0].key] : names[o.method]} · {o.stones.length}</button>)}
        <label className="ae-check"><input type="checkbox" checked={onlyPart} onChange={e => setOnlyPart(e.target.checked)} /> Bara vald del</label>
      </div>}
      {policy === 'auto' && !!result?.ranking?.length && <details>
        <summary>Så valde Auto bland {result.ranking.length} godkända förslag</summary>
        <p>Första raden är motorns val före dina ändringar. Lägre kostnad är bättre. Motorn väger in form, rytm, balans och stil. En lång rad har minst sex sammanhängande stenar.</p>
        {result.ranking.map(r => <p key={r.key}><b>{names[r.key]}</b> · obalans {(100*r.balance).toFixed(2)} % · avvikelse från radprofil {(100*r.reference).toFixed(2)}{r.run !== undefined && ' · '+(100*r.run).toFixed(1)+' % i långa rader'}{r.lanes?.length ? ' · '+r.lanes.length+' omplanerade rader' : ''} · helhetskostnad {r.cost.toFixed(4)}{r.removed ? ' · '+r.removed+' stenar utelämnade' : ''}</p>)}
      </details>}
      {result && !!result.warnings.length && <details open={result.warnings.some(w=>w.includes('gren saknas')||w.includes('Branch missing'))}><summary>Granska detaljer och färggränser innan du skär ({result.warnings.length})</summary>{result.warnings.map((w, i) => <p key={i}>{w.replace('Check fine details after raster sampling before cutting.', 'Granska bilden efter omsampling.').replace('Check isolated pixels (first locations in mm from image origin)', 'Enstaka pixlar före filtrering (mm från övre vänstra hörnet)').replace('Sub-stone detail at', 'Utelämnad detalj vid').replace('needs review.', 'behöver granskas.')}</p>)}</details>}
      <div className="ae-bottom">
        <section><h2>Justera en del</h2>
          <p>Klicka på en sten i Auto eller välj med piltangenterna. Gult markerar ditt val och rosa visar låsta positioner.</p>
          <div className="ae-row">
            <label>Sten nr<input type="number" disabled={!canEdit} value={index + 1} min="1" max={p.stones.length} onChange={e => setIndex(Math.max(0, Math.min(p.stones.length - 1, Math.floor(Number(e.target.value)) - 1)))} /></label>
            <span>Del {partOf(stone)} · {stone.stoneSize} · {mm(stone.center.x)} × {mm(stone.center.y)} mm</span>
            <label>Lås<select value={lock} onChange={e => setLock(e.target.value as Lock)}><option value="part">Hel del</option><option value="rest">Övriga delar</option><option value="stone">Position</option><option value="row">Rad med tre stenar</option><option value="colour">Färg på delen</option></select></label>
            <button disabled={!canEdit} onClick={() => act(() => protect(p, stone.id, lock))}>Lås</button>
            {locked && <button disabled={busy} onClick={() => act(() => ({ ...p, geometry: [], colours: [], openings: [], edits: [...p.edits, 'unlock'] }))}>Lås upp alla</button>}
          </div>
          <div className="ae-row">
            <button disabled={!canEdit} onClick={() => act(() => change(p, stone.id, 'smooth'))}>Jämna ut rad</button>
            <button disabled={!canEdit} onClick={() => act(() => change(p, stone.id, 'size'))}>Byt storlek</button>
            <button disabled={!canEdit} onClick={() => act(() => change(p, stone.id, 'opening'))}>Bevara öppning</button>
            <span>{p.openings.length} skyddade av {p.candidateHoles.length} hittade öppningar</span>
            <input type="color" aria-label="Ny färg" value={colour} onChange={e => setColour(e.target.value)} />
            <button disabled={!canEdit} onClick={() => { act(() => change(p, stone.id, 'colour', colour)); setMode('colour'); }}>Färga delen</button>
          </div>
        </section>
        <section><h2>Kontrollera provmall</h2>
          <p>Magic Flock · Cricut Maker · minst 0,508 mm mellan hålen. Profilen behöver provas fysiskt.</p>
          <div className="ae-row"><select aria-label="Matta" value={mat} onChange={e => setMat(Number(e.target.value))}>{[105, 200, 280, 292.1, 596.9].map(n => <option key={n} value={n}>{Math.min(292.1,n)} × {n} mm</option>)}</select>
            <label className="ae-check"><input type="checkbox" checked={mirror} onChange={e => setMirror(e.target.checked)} /> Spegla</label></div>
          <p>{test?.error || ('Digital kontroll godkänd · ' + test?.pack?.files.length + (test?.pack?.files.length === 1 ? ' mall.' : ' mallar.') + ' Separata SVG-filer per storlek, färg och matta.')}</p>
          <p>Marginal {padding} mm · {test?.pack?.files.map(f=>mm(f.width)+' × '+mm(f.height)+' mm').join(' · ')}</p>
          <button className="ae-main" disabled={!canEdit || !test?.pack} onClick={savePack}>Hämta provmallar · ZIP</button>
        </section>
      </div>
    </>}
    <footer>SVG, PNG, JPG och WebP bearbetas på din enhet. Sparade projekt innehåller även originalbilden. Skärmens skala är inte kalibrerad.</footer>
  </div>;
}
