import { useMemo, useState } from 'react';
import { Download, PackageMinus, Undo2 } from 'lucide-react';
import { calibrationSample } from '../export';
import { holes, nice, profile } from '../project';
import { download, filename } from '../storage';
import { bookOrder, type Workshop, type estimate } from './materials';
import c from '../Studio.module.css';
import s from './Production.module.css';

export type Withdrawal = { before: Workshop; after: Workshop };
type Props = { shop: Workshop; save: (next: Workshop) => boolean };
type Estimate = ReturnType<typeof estimate>;
const money = (value: number) => nice(value, 2) + ' kr';

export function Field({ label, value, set, min = 0, max = 1e8, integer = false }: {
  label: string; value?: number; set: (value: number | undefined) => void; min?: number; max?: number; integer?: boolean;
}) {
  const [error, warn] = useState('');
  return (
    <label className={s.field}>
      <span>{label.startsWith('Uttag') ? label : label.split(' SS')[0]}</span>
      <input key={String(value)} aria-label={label} inputMode={integer ? 'numeric' : 'decimal'}
        defaultValue={value === undefined ? '' : String(value).replace('.', ',')} placeholder="–"
        aria-invalid={!!error}
        onBlur={event => {
          const input = event.currentTarget;
          const raw = input.value.trim().replace(',', '.');
          const number = !raw ? undefined : /^\d*\.?\d+$/.test(raw) ? Number(raw) : NaN;
          const valid = number === undefined ? min === 0 :
            Number.isFinite(number) && number >= min && number <= max && (!integer || Number.isInteger(number));
          warn(valid ? '' : 'Ange ' + (integer ? 'heltal ' : '') + nice(min) + '–' + nice(max) + '.');
          if (valid && number !== value) set(number);
          input.value = value === undefined ? '' : String(value).replace('.', ',');
        }}
        onChange={() => warn('')}
        onKeyDown={e => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }} />
      {error && <small role="alert">{error}</small>}
    </label>
  );
}

function pickList(quote: Estimate, copies: number, revision:string, reuse:boolean, minutes?:number) {
  return [
    'Plocklista · ' + copies + ' plagg · orderrevision ' + revision,
    profile.cutter + ' · ' + profile.name + (reuse ? ' · återanvänd flockmallar' : ' · nya flockmallar per plagg'),
    minutes === undefined ? 'Arbetstid ej angiven' : 'Arbetstid för ordern ' + minutes + ' min',
    ...quote.lines.map(row => [
      row.ss, row.color, row.article, row.need + ' st', row.withReserve + ' med reserv',
      row.missing === undefined ? 'Okänt saldo' : 'Saknas ' + row.missing + ' st',
    ].filter(Boolean).join(' · ')),
    'Flock ' + nice(quote.area.flock, 5) + ' m² · Vinyl ' + nice(quote.area.vinyl, 5) + ' m²',
    (quote.missingPrices ? 'Känd del av kostnaden ' : 'Materialkostnad ') + money(quote.cost),
  ].join('\n');
}

export function Materials({ project, revision, name, shop, save, quote, copies, setCopies, reuse, setReuse, canCut, writable, previous, remember }: Props & {
  project:string; revision:string; name: string; quote: Estimate; copies: number; setCopies: (n: number) => void;
  reuse: boolean; setReuse: (v: boolean) => void; canCut: boolean; writable: boolean;
  previous?: Withdrawal; remember: (value?: Withdrawal) => void;
}) {
  const [review, setReview] = useState('');
  const [minutes, setMinutes] = useState<number>();
  const [amounts, changeAmounts] = useState<Record<string,number>>({});
  const confirm = review === revision;
  function ask(value:boolean) { setReview(value ? revision : ''); changeAmounts({}); }
  const last = shop.orders?.find(item=>item.project===project);
  const canReview = canCut && writable && quote.lines.length > 0 && quote.lines.every(line=>line.available!==undefined);
  const canUse = canReview && quote.lines.every(line=>
    line.available! >= (amounts[line.key]??line.need));
  const actual = quote.lines.reduce((sum,row)=>sum+(amounts[row.key]??row.need),0);
  const undo = previous?.after === shop;
  return (
    <div className={s.flow}>
      <div className={s.settings}>
        <Field label="Antal plagg" value={copies} min={1} max={1000} integer set={v => { ask(false); setCopies(v!); }} />
        <Field label="Reserv (%)" value={shop.reserve} integer max={100} set={v => save({ ...shop, reserve: v ?? 0 })} />
        <label className={s.tick}>
          <input type="checkbox" checked={reuse} onChange={e => setReuse(e.target.checked)} />
          Återanvänd flockmallarna
        </label>
        <div className={s.total}>
          <span>{quote.missingPrices ? 'Kända kostnader' : 'Materialkostnad'}</span>
          <strong>{money(quote.cost)}</strong>
          <small>{quote.missingPrices ? 'Pris saknas för ' + quote.missingPrices + ' rader' :
            money(quote.cost / copies) + ' per plagg'}</small>
        </div>
      </div>
      <div className={s.line}>
        <div className={s.grow}>
          <strong>Orderrevision {revision}</strong>
          {last && <p>{last.revision===revision?'Senaste uttag gäller denna revision.':'Senaste uttag gäller en tidigare revision.'}
            {' '}{nice(last.actual)} st av {nice(last.planned)} planerade · {last.copies} plagg · {new Date(last.booked).toLocaleDateString('sv-SE')}
            {last.minutes!==undefined && ' · '+last.minutes+' min'}</p>}
        </div>
        <Field label="Arbetstid för ordern (min)" value={minutes} set={setMinutes} integer />
      </div>
      {!canCut && <p className={s.danger}>Ofullständig beräkning. Rätta felen innan du planerar materialinköp.</p>}
      {quote.lines.map(row => {
        const info = shop.inventory[row.key] ?? {};
        const update = (values: typeof info) => {
          ask(false);
          save({ ...shop, inventory: { ...shop.inventory, [row.key]: { ...info, ...values } } });
        };
        const id = row.ss + ' ' + row.color;
        return (
          <div className={s.bin} key={row.key}>
            <div>
              <strong><i style={{ background: row.color }} />{row.ss} · {row.color}</strong>
              <p>{nice(row.need)} st · {nice(row.withReserve)} med reserv</p>
            </div>
            <label className={s.field}>Artikel
              <input key={info.article ?? ''} aria-label={'Artikel ' + id} placeholder="Valfri" maxLength={65}
                defaultValue={info.article} onBlur={e => {
                  const article = e.target.value.trim();
                  if (article !== (info.article ?? '')) update({ article });
                }} />
            </label>
            <Field label={'I lager ' + id} value={info.available} integer set={available => update({ available })} />
            <Field label={'Pris per 100 ' + id} value={info.per100} set={per100 => update({ per100 })} />
            <span className={row.missing ? s.danger : s.amount}>
              {row.missing === undefined ? 'Saldo okänt' : row.missing ? 'Köp ' + nice(row.missing) + ' st' : 'Räcker'}
            </span>
          </div>
        );
      })}
      {(['flock', 'vinyl'] as const).map(material => quote.area[material] > 0 && (
        <div className={s.line} key={material}>
          <div className={s.grow}>
            <strong>{material === 'flock' ? 'Flock' : 'Vinyl'}</strong>
            <p>{nice(quote.area[material], 5)} m² · inkl. arkens marginaler</p>
          </div>
          <Field label={(material === 'flock' ? 'Flock' : 'Vinyl') + ' kr/m²'} value={shop.prices[material]}
            set={price => save({ ...shop, prices: { ...shop.prices, [material]: price } })} />
        </div>
      ))}
      <p>Priser anges i kronor. Kalkylen räknar med reservstenar och rektangulära ark.
        Plagg, provbitar, extra spill, arbete och överföringstejp tillkommer.
        Välj extra skärfiler för serien under Skärark → Antal och kopior.</p>
      <div className={s.bar}>
        <button className={c.secondary} disabled={!canCut} onClick={() =>
          download(pickList(quote, copies, revision, reuse, minutes), 'text/plain', filename(name) + '-plocklista.txt')}>
          <Download size={15} />Hämta plocklista
        </button>
        {quote.lines.length > 0 && (undo ?
          <button className={c.secondary} onClick={() => {
            if (save(previous.before)) remember(undefined);
          }}><Undo2 size={15} />Ångra uttag</button> :
          confirm && canReview ? <>
            <p>Stäm av det faktiska uttaget per färg. Förslaget är utan reserv.</p>
            {quote.lines.map(row=><Field key={row.key} label={'Uttag · '+row.ss+' '+row.color}
              value={amounts[row.key]??row.need} integer min={1}
              set={n=>changeAmounts(prev=>({...prev,[row.key]:n!}))} />)}
            <strong>{canUse ? 'Dra av '+nice(actual)+' stenar?' : 'Uttaget överstiger lagersaldot.'}</strong>
            <button className={c.primary} disabled={!canUse} onClick={() => {
              const next = bookOrder(shop,quote,{project,revision,copies,reuse,minutes},amounts);
              if (save(next)) remember({ before: shop, after: next });
              ask(false);
            }}>Bekräfta uttag</button>
            <button className={c.link} onClick={() => ask(false)}>Avbryt</button>
          </> : <button className={c.secondary} disabled={!canReview} onClick={() => ask(true)}>
            <PackageMinus size={15} />Bokför förbrukning
          </button>)}
      </div>
      <p role="status">{undo ? 'Uttaget har bokförts. Ångra här innan du ändrar lokala värden eller stänger exporten.' :
        'Lager och priser sparas i den här webbläsaren. För att bokföra ett uttag krävs tillräckligt saldo för själva motivet. Nedladdning ändrar aldrig lagret.'}</p>
    </div>
  );
}

function SampleCard({ ss, shop, save }: Props & { ss: string }) {
  const sample = useMemo(() => {
    try {
      return calibrationSample(ss);
    } catch {
      return null;
    }
  }, [ss]);
  const result = shop.samples[ss] ?? {};
  const update = (patch: typeof result) => save({
    ...shop, samples: { ...shop.samples, [ss]: { ...result, ...patch } },
  });
  if (!sample) return <p className={s.danger}>Provbit för {ss} kunde inte verifieras.</p>;
  return (
    <div className={s.sample}>
      <div className={s.flow}>
        <h3>{ss} · {sample.count} hål</h3>
        <p>{nice(sample.w, 2)} × {nice(sample.h, 2)} mm · profilens startmått {nice(holes[ss], 2)} mm</p>
        <button className={c.secondary} onClick={() => download(sample.data, 'image/svg+xml', sample.name)}>
          <Download size={15} />Hämta provbit {ss}
        </button>
      </div>
      <div className={s.samples} aria-label={'Håldiametrar ' + ss}>
        {sample.values.map(d => <div key={d} data-picked={result.diameter === d}>
          {[0, 1, 2].map(i => <span key={i} style={{ width: d * 3.6, height: d * 3.6 }} />)}
          <strong>{nice(d, 2)}</strong>
        </div>)}
      </div>
      <div className={s.flow}>
        <label className={s.field}>Bäst passning {ss}
          <select value={result.diameter ?? ''} onChange={e =>
            update({ verified:undefined, diameter: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">Ej utprovad</option>
            {sample.values.map(d => <option key={d} value={d}>{nice(d, 2)} mm</option>)}
          </select>
        </label>
        <label className={s.tick}>
          <input type="checkbox" disabled={!result.diameter} checked={!!result.verified}
            onChange={e=>update({verified:e.target.checked && result.diameter
              ? {cutter:profile.cutter,material:profile.name,diameter:result.diameter} : undefined})} />
          Jag har provskurit {ss} på {profile.cutter} i {profile.name}
        </label>
        <label className={s.field}>Provanteckning {ss}
          <input key={result.notes ?? ''} defaultValue={result.notes} placeholder="Maskin, material, tryck" maxLength={160}
            onBlur={e => {
              const notes = e.target.value.trim();
              if (notes !== (result.notes ?? '')) update({ notes });
            }} />
        </label>
      </div>
    </div>
  );
}

export function Trials({ shop, save, sizes, using, setUsing }: Props & {
  sizes: string[]; using: boolean; setUsing: (v: boolean) => void;
}) {
  const current = sizes.some(ss => !!shop.samples[ss]?.diameter);
  return (
    <div className={s.flow}>
      <h3>Provskär i {profile.name}</h3>
      <p>Importera provbiten utan att skala om. Kontrollera storleken, fäst alla hål tillsammans och skär i din flock.
        Prova tre stenar i varje kolumn. Välj det minsta hål där alla tre lägger sig rätt och släpper vid överföring.
        Bilden visar ordningen i mm, från vänster till höger.</p>
      {sizes.length === 0 && <p>Inga stenlager. Provskär vinylen separat och kontrollera att den är speglad en gång.</p>}
      {sizes.map(ss => <SampleCard key={ss} ss={ss} shop={shop} save={save} />)}
      {sizes.length > 0 && <>
        <label className={s.tick}>
          <input type="checkbox" checked={using && current} disabled={!current} onChange={e => setUsing(e.target.checked)} />
          Använd valda provmått i detta öppna projekt
        </label>
        <p>Provresultat sparas endast i den här webbläsaren. Valda mått följer med till Passning och gäller alla stenar av respektive storlek,
          även importerade hål. Övriga behåller projektets mått. Alla avstånd kontrolleras igen.
          Projektet förblir oförändrat och skärfilerna är fortfarande märkta PROV.</p>
      </>}
    </div>
  );
}
