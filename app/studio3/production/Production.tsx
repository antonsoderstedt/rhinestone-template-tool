'use client';

import { useEffect, useMemo, useReducer, useState } from 'react';
import { Check, ClipboardCheck, Download, Shirt, FileDown, Layers2, LocateFixed, PackageOpen, Scissors, Users } from 'lucide-react';
import { garmentName } from '../preview/ground';
import { fingerprint } from '../registration/data';
import { savedHtv,sourceWarnings } from '../registration/handoff';
import { archive, defaultMat, productionPlan, seriesFiles, type Side } from '../export';
import { useCutProfile, ProfileNote } from './CutProfile';
import { MatControls } from './Mat';
import { nice, type Project } from '../project';
import { assemble, reduceConflicts, type Scene } from '../scene';
import { download, filename } from '../storage';
import { Placement, Sheets, SideCard, type Locate } from './Placement';
import { CollectionPanel } from './CollectionPanel';
import { Names } from './Names';
import { Materials, Trials, type Withdrawal } from './Workshop';
import { emptyWorkshop, estimate, type Workshop } from './materials';
import { loadWorkshop, saveWorkshop, type Snapshot } from './local';
import c from '../Studio.module.css';
import s from './Production.module.css';

type Props = {
  p: Project;
  projectKey?: string;
  scene: Scene;
  change: (project: Project) => void;
  onLocate?: Locate;
  onCopy?: (variant: Project) => void;
};

const tabs = [
  ['Översikt', ClipboardCheck],
  ['Material & lager', PackageOpen],
  ['Placering', LocateFixed],
  ['Skärark', Layers2],
  ['Provskärning', Scissors],
  ['Namnlista', Users],
  ['Kollektion', Shirt],
] as const;
type Tab = (typeof tabs)[number][0];

function load(): Snapshot & { warning?: string } {
  try {
    return loadWorkshop(localStorage);
  } catch {
    return { raw: null, value: emptyWorkshop(),
      warning: 'Lokala värden kunde inte läsas. Lager och priser kan bara visas tillfälligt.' };
  }
}

function Repair({ p, scene, change }: Props) {
  const [show, set] = useState(false);
  const { fixed, failure } = useMemo(() => {
    try {
      return { fixed: show ? reduceConflicts(p) : p, failure: '' };
    } catch (error) {
      return { fixed: p, failure: error instanceof Error ? error.message : 'Rensningen avbröts. Alla lager är kvar.' };
    }
  }, [p, show]);
  const after = useMemo(() => show ? assemble(fixed) : scene, [fixed, scene, show]);
  const removed = scene.dots.length - after.dots.length;
  if (failure) return <p role="alert">{failure}</p>;
  if (!show) return <button className={c.secondary} onClick={() => set(true)}>Beräkna rensning av den här sidan</button>;
  return (
    <div className={s.flow}>
      <p>{removed ? nice(removed) +
        ' stenar tas bort från olåsta lager. Berörda lager blir enskilda stenar. Du kan ångra.' :
        'Inga olåsta stenar kan tas bort.'} {after.errors.join(' ')}</p>
      {removed > 0 && <button className={c.secondary} onClick={() => {
        change(fixed);
        set(false);
      }}>Ta bort {nice(removed)} stenar</button>}
    </div>
  );
}

export default function Review({ p, projectKey, scene, change, onLocate, onCopy }: Props) {
  const [tab, open] = useState<Tab>('Översikt');
  const [side, select] = useState<Side>(p.garment.side);
  const [state, update] = useState(load);
  const [previous, remember] = useState<Withdrawal>();
  const {mat, setMat, measured: overrides, setMeasured} = useCutProfile();
  const [series, setSeries] = useState(false);
  const [copies, setCopies] = useState(1);
  const [reuse, setReuse] = useState(true);

  const [notice, setNotice] = useState('');
  const shop = state.value;
  const original = useMemo(() => productionPlan(p), [p]);
  const linked = !!p.registration?.sources.length;
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!linked) return;
    const recheck = () => refresh();
    window.addEventListener('storage', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      window.removeEventListener('storage', recheck);
      window.removeEventListener('focus', recheck);
    };
  }, [linked]);
  const stale = linked ? sourceWarnings(p, savedHtv()) : [];
  const sizes = useMemo(() => Array.from(new Set(original.stock.map(row => row.ss))), [original]);
  const using = sizes.some(ss=>!!overrides[ss]) && sizes.every(ss => overrides[ss] === shop.samples[ss]?.diameter);
  function setUsing(enabled: boolean) {
    const picked: Record<string, number> = {};
    if (enabled) for (const ss of sizes) {
      const d = shop.samples[ss]?.diameter;
      if (d) picked[ss] = d;
    }
    setMeasured(picked);
  }
  const plan = useMemo(() => Object.keys(overrides).length || mat !== defaultMat
    ? productionPlan(p, overrides, mat) : original, [p, overrides, original, mat]);
  const batch = useMemo(() => {
    if (!series || copies === 1 || plan.errors.length) return { files: plan.files };
    try { return { files: seriesFiles(plan, copies, reuse) }; }
    catch (error) { return { files: [], error: error instanceof Error ? error.message : 'Välj en mindre serie.' }; }
  }, [series, copies, plan, reuse]);
  const quote = useMemo(() => estimate(plan, shop, copies, reuse), [plan, shop, copies, reuse]);
  const project = useMemo(()=>fingerprint(projectKey || p.name),[projectKey,p.name]);
  const revision = useMemo(()=>fingerprint([p,mat,overrides,copies,reuse,shop.reserve]),[p,mat,overrides,copies,reuse,shop.reserve]);
  const count = plan.stock.reduce((sum, row) => sum + row.count, 0);
  const ready = !plan.errors.length && !!plan.sheets.length;
  // Old punches are unlinked dot layers. The original name is a hint only,
  // never a reason to change existing geometry or block its export.
  const legacyPunch = p.layers.some(l =>
    !l.hidden && !l.punch && l.kind === 'dots' && /^(Utstansade stenar|Stansa ut med övre lagret)/.test(l.name));
  const missing = quote.lines.reduce((sum, row) => sum + (row.missing ?? 0), 0);
  const unknown = quote.lines.filter(row => row.available === undefined).length;

  function save(next: Workshop) {
    if (state.warning) {
      update({ ...state, value: next });
      return false;
    }
    try {
      update(saveWorkshop(localStorage, state.raw, next));
      return true;
    } catch {
      update({ ...state, warning: 'Kunde inte spara ändringen. Kontrollera lagringen och andra öppna flikar.' });
      return false;
    }
  }
  function exportZip() {
    try {
      if (p.registration?.sources.length && sourceWarnings(p,savedHtv()).length) {
        setNotice('Öppna Passning och kontrollera den ändrade HTV-källan före export.');
        return;
      }
      download(archive(batch.files), 'application/zip', filename(p.name) + (series && copies > 1 ? '-serie-' + copies : '') + '-prov.zip');
      setNotice('');
    } catch {
      setNotice('ZIP-filen kunde inte skapas. Öppna Skärark för att hämta varje SVG separat.');
    }
  }

  if(stale.length) return <div className={s.panel}><div className={s.content}>
    <p role="alert" className={c.warn}>{stale[0]} Öppna Verkstad → Passning och välj en ny version eller frigör kopian.</p>
    <button className={c.secondary} onClick={()=>download(JSON.stringify(p), 'application/json', filename(p.name) + '.studio3.json')}>Hämta projektfil</button>
  </div></div>;
  return (
    <div className={s.panel} onClickCapture={event => {
      if (!linked || !sourceWarnings(p, savedHtv()).length) return;
      event.preventDefault();
      event.stopPropagation();
      refresh();
    }}>
      <nav className={s.tabs} aria-label="Produktion">
        {tabs.filter(([label]) => label !== 'Namnlista' || p.layers.some(l => l.kind === 'text' || l.letterDesign)).map(([label, Icon]) => <button key={label} aria-pressed={tab === label} onClick={() => open(label)}>
          <Icon size={16} />{label}
        </button>)}
      </nav>
      <div className={s.content} key={tab}>
        {legacyPunch && <p className={c.warn} role="status">
          Äldre utstansning kan ha hål som går över maskens kant. Kontrollera öppningen före export.
          Vid behov kan du dölja resultatet, visa originallagren och stansa ut igen.
        </p>}
        {state.warning && <div role="alert" className={c.warn}>
          {state.warning}
          <button className={c.link} onClick={() => { setUsing(false); update(load()); }}>Läs om</button>
        </div>}
        {tab === 'Översikt' && <>
          <div className={s.lead}>
            <div>
              <h3>{p.name}</h3>
              <p>{garmentName(p.garment)} · {p.garment.photos ? 'Sidans mått visas under Placering' : p.garment.measurement ? 'Egna mått' : 'Uppskattade mått'}</p>
            </div>
            {ready ? <div className={c.good}><Check size={16} />Geometrin kontrollerad · endast prov</div> :
              <div className={c.warn} role="alert">{plan.sides.some(row => row.errors.length) ?
                'Kontrollera markerade sidor före export.' : plan.errors.join(' ')}</div>}
          </div>
          <div className={s.overview}>
            {plan.sides.map(row => <SideCard key={row.side} p={p} row={row} scene={scene} onLocate={onLocate}
              choose={() => { select(row.side); open('Placering'); }} />)}
            <div className={s.summary}>
              <div><small>Stenar per plagg</small><strong>{nice(count)}</strong></div>
              <div><small>Skärark per design</small><strong>{ready ? plan.sheets.length : '–'}</strong></div>
              <div><small>Material för {copies} plagg</small>
                <strong>{!ready || quote.missingPrices ? '–' : nice(quote.cost, 2) + ' kr'}</strong></div>
              <p>{!ready ? 'Kalkylen är preliminär.' : [
                missing ? 'Saknas minst ' + nice(missing) + ' stenar.' : '',
                unknown ? 'Saldo saknas för ' + unknown + ' rader.' : '',
                quote.missingPrices ? 'Fyll i priser för kalkylen.' : '',
              ].filter(Boolean).join(' ') || 'Materialkalkylen är ifylld.'}</p>
              <button className={c.link} onClick={() => open('Material & lager')}>Se materialåtgång</button>
            </div>
          </div>
          {!!scene.bad.size && <Repair p={p} scene={scene} change={change} />}
          <div className={s.bar}>
            <p className={s.grow}>Alla synliga lager på båda sidor ingår. Strassmallar är rättvända och vinyl är redan speglad.
              Kontrollera plagget, måtten efter import och passningen på en provbit.</p>
            <button className={c.secondary} onClick={() => open('Skärark')}>Visa skärfiler</button>
          </div>
        </>}
        {tab === 'Material & lager' && <Materials revision={revision} project={project} name={p.name} shop={shop} save={save} quote={quote}
          copies={copies} setCopies={setCopies} reuse={reuse} setReuse={setReuse} canCut={ready} writable={!state.warning}
          previous={previous} remember={remember} />}
        {tab === 'Placering' && <Placement p={p} scene={scene} plan={plan} select={select}
          row={plan.sides.find(r => r.side === side)!} onLocate={onLocate} />}
        {tab === 'Skärark' && <>
          <ProfileNote mat={mat} measured={overrides} />
          <MatControls p={p} mat={mat} setMat={setMat} plan={plan} copies={copies} setCopies={setCopies}
            series={series} setSeries={setSeries} reuse={reuse} setReuse={setReuse}/>
          <Sheets p={p} scene={scene} plan={plan} />
        </>}
        {tab === 'Kollektion' && <CollectionPanel p={p} onCopy={onCopy}/>}
        {tab === 'Namnlista' && <Names p={p} onCopy={onCopy} />}
        {tab === 'Provskärning' && <Trials sizes={sizes} shop={shop} save={next => {
          setUsing(false);
          return save(next);
        }} using={using} setUsing={setUsing} />}
      </div>
      {Object.keys(overrides).length > 0 && <div className={s.bar}>
        <strong>Provmått · {Object.entries(overrides).map(([ss, d]) => ss + ' ' + nice(d, 2) + ' mm').join(' · ')}</strong>
        <button className={c.link} onClick={() => setUsing(false)}>Återgå till projektets mått</button>
      </div>}
      {!ready && tab !== 'Översikt' && <button className={c.warn} onClick={() => open('Översikt')}>
        {plan.errors[0]} Visa översikt
      </button>}
      {notice && <p role="alert" className={s.danger}>{notice}</p>}
      {batch.error && <div className={s.bar}>
        <span className={s.danger} role="alert">{batch.error}</span>
        <button className={c.link} onClick={() => setSeries(false)}>En uppsättning</button>
      </div>}
      {tab === 'Namnlista' || tab === 'Kollektion' ? <div className={s.actions}>
        <p>Originalprojektet ändras inte. Hämta kopiorna innan du lämnar fliken.</p>
        <button className={c.secondary} onClick={() => open('Översikt')}>Till översikt</button>
      </div> : <div className={s.actions}>
        <button className={c.secondary} onClick={() =>
          download(JSON.stringify(p), 'application/json', filename(p.name) + '.studio3.json')}>
          <FileDown size={16} />Spara redigerbart projekt
        </button>
        <button className={c.primary} disabled={!ready || !!batch.error} onClick={exportZip}>
          <Download size={16} />Hämta provmallar och guide · ZIP{series && copies > 1 ? ' · ' + copies + ' plagg' : ''}
        </button>
      </div>}
    </div>
  );
}
