'use client';
import { useMemo, useState } from 'react';
import { ChevronDown, CircleDot, Heart, Lasso, PenLine, Plus, Save, Trash2 } from 'lucide-react';
import { destinations, markNames, type Settings } from '../crystal/free/brief';
import { ground } from '../preview/ground';
import { type Point, type Project } from '../project';
import { assemble } from '../scene';
import { Palette } from '../Inspector';
import { buildPattern, sample, savedSamples, type Choice, type Favorite, type Sample } from './build';
import Controls, { NumberField } from './Controls';
import PatternPreview from './PatternPreview';
import PatternEditor from './PatternEditor';
import c from '../Studio.module.css';
import s from './Pattern.module.css';

type Props = {
  p: Project;
  id: string;
  zone?: string;
  change: (p: Project, id?: string) => boolean | void;
  region?: Point[];
  onTrace?: (mode: 'sketch' | 'lasso') => void;
  clearTrace?: () => void;
  tracing?: boolean;
  traceMode?: 'sketch' | 'lasso';
};
const names = {
  ...markNames,
  radial: 'Koncentriska ringar',
  flow: 'Vågor och rader',
  scatter: 'Strössel',
  field: 'Stenfält',
  leopard: 'Leopard',
};
const quick = ['radial', 'flow', 'spiral', 'scatter', 'path', 'leopard'] as const;
function MotifIcon({ kind }: { kind: (typeof quick)[number] }) {
  const marks = {
    radial: (
      <>
        {[4, 8, 12].map((r) => (
          <circle key={r} r={r} cx={15} cy={15} />
        ))}
      </>
    ),
    flow: <path d="M2 12Q8 2 15 12T28 12M2 18Q8 8 15 18T28 18" />,
    spiral: (
      <path d="M15 15a2 2 0 1 0 4 0 4 4 0 0 0-8 0 6 6 0 1 0 12 0 8 8 0 0 0-16 0 10 10 0 1 0 20 0A12 12 0 0 0 3 15" />
    ),
    scatter: (
      <path
        d="M5 3h.1M12 7h.1M20 4h.1M24 11h.1M2 17h.1M15 14h.1M7 12h.1M10 22h.1M19 20h.1M25 26h.1M14 27h.1"
        strokeWidth={3}
      />
    ),
    path: <path d="M4 26C28 26 1 4 26 4" />,
    leopard: (
      <path d="M3 6Q9 2 13 7T8 13Q2 11 3 6M16 10Q19 3 26 7Q29 14 20 16Q15 16 16 10M7 21Q11 14 16 21Q18 27 11 27Q5 26 7 21Z" />
    ),
  };
  return (
    <svg
      viewBox="0 0 30 30"
      aria-hidden
      stroke="currentColor"
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
      strokeDasharray={kind === 'scatter' || kind === 'leopard' ? undefined : '0.2 3.6'}
    >
      {marks[kind]}
    </svg>
  );
}

const storageKey = 'studio3.manualPatterns.v1';
function favorites() {
  try {
    return savedSamples(localStorage.getItem(storageKey) ?? '[]');
  } catch {
    return [];
  }
}
function Favorites({ value, set }: { value: Sample; set: (sample: Sample) => void }) {
  const [items, refresh] = useState<Favorite[]>(favorites);
  const [name, rename] = useState('');
  const [message, say] = useState('');
  const label = name.trim() || names[value.leopard ? 'leopard' : value.part.kind];
  function save(rows: Favorite[], message: string) {
    try {
      if (rows.length > 32) throw Error();
      const raw = JSON.stringify(rows);
      if (savedSamples(raw).length !== rows.length) throw Error();
      localStorage.setItem(storageKey, raw);
      refresh(rows);
      say(message);
    } catch {
      say('Kunde inte spara här. Kontrollera lagringsutrymmet eller ta bort en favorit.');
    }
  }
  return (
    <details className={s.details}>
      <summary>
        <Heart size={14} />
        Mina mönster · {items.length}
        <ChevronDown size={15} />
      </summary>
      <small>Favoriter sparas i den här webbläsaren. Placeringen följer plagget du arbetar med.</small>
      <label className={c.input}>
        Namn på favorit
        <input
          value={name}
          maxLength={52}
          placeholder={names[value.leopard ? 'leopard' : value.part.kind]}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <button
        type="button"
        className={c.secondary}
        onClick={() => {
          const current = favorites();
          save(
            [{ name: label, sample: value }, ...current.filter((r) => r.name !== label)],
            'Sparade ' + label + '.'
          );
        }}
      >
        <Save size={15} />
        {items.some((r) => r.name === label) ? 'Uppdatera favorit' : 'Spara favorit'}
      </button>
      {message && <small role="status">{message}</small>}
      {items.map(({ name, sample }) => (
        <div key={name} className={c.between}>
          <button
            type="button"
            className={c.link}
            onClick={() => {
              set(sample);
              rename(name);
              say('Valde ' + name + '.');
            }}
          >
            {name}
          </button>
          <button
            type="button"
            className={c.icon}
            aria-label={'Ta bort favorit ' + name}
            onClick={() =>
              save(
                favorites().filter((r) => r.name !== name),
                'Tog bort ' + name + '.'
              )
            }
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
    </details>
  );
}

export default function PatternPanel({
  p,
  id,
  zone,
  change,
  region,
  onTrace,
  clearTrace,
  tracing,
  traceMode,
}: Props) {
  const [v, set] = useState(() => sample('radial'));
  const selection = v.leopard ? 'leopard' : v.part.kind;
  const [o, options] = useState<Partial<Settings>>({ target: zone ? 'zone' : 'auto' });
  const [place, choose] = useState(zone);
  const patch = (values: Partial<Sample>) => set({ ...v, ...values });
  const { zones } = useMemo(() => ground(p.garment), [p.garment]);
  const scene = useMemo(() => assemble(p), [p]);
  const current = p.layers.find(
    (l) => l.id === id && l.side === p.garment.side && l.pattern && !l.hidden && !l.locked
  );
  const [editing, edit] = useState(false);
  const [message, say] = useState('');
  const kindOf = (kind: Choice) => {
    const next = sample(kind);
    set({ ...next, color: v.color, accent: v.accent, sizes: v.sizes, budget: v.budget });
    say('');
  };
  const drawn = region && region.length >= 2;
  // A trace overrides placement only while it exists. Cancel on the canvas
  // or apply the design and the previous placement becomes usable again.
  const target = (tracing || drawn) && traceMode ? traceMode : o.target;
  const preview = useMemo(() => {
    if (editing && current) return {};
    if (tracing) return { error: 'Rita på plagget för att se mönstret här.' };
    try {
      const result = buildPattern({ p, id, scene, zone: place, region }, v, { ...o, target });
      return { result };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Prova ett mindre mönster.' };
    }
  }, [p, id, scene, place, region, v, o, tracing, target, editing, current]);
  const q = preview.result;
  const vinyl = o.material === 'vinyl';
  const guide = ['sketch', 'seam', 'neck', 'sleeves'].includes(target ?? '');
  if (editing && current)
    return (
      <div className={c.stack}>
        <button type="button" className={c.secondary} onClick={() => edit(false)}>
          Tillbaka till nya mönster
        </button>
        <PatternEditor p={p} scene={scene} l={current} change={change} inline={() => edit(false)} />
      </div>
    );
  return (
    <div className={c.stack}>
      {current && (
        <button
          type="button"
          className={c.secondary}
          onClick={() => {
            if (tracing || drawn) clearTrace?.();
            edit(true);
          }}
        >
          Ändra valt mönster
        </button>
      )}
      <div className={s.dock}>
        {q ? (
          <PatternPreview p={q.p} scene={q.scene} ids={q.added.map((l) => l.id)} count={q.count} />
        ) : (
          <p role="status" className={s.notice}>
            {preview.error}
          </p>
        )}
        <button
          type="button"
          className={c.primary}
          disabled={!q}
          onClick={() => {
            if (q && change(q.p, q.id) !== false) {
              say('Tillagt. Välj lagret och Redigera mönster för att ändra det.');
              clearTrace?.();
            }
          }}
        >
          <Plus size={16} />
          Lägg till mönster
        </button>
      </div>
      {message && <small role="status">{message}</small>}
      {q && (!!q.stats.skipped || !!q.stats.thinned || !!q.stats.missing.length) && (
        <small>
          {q.stats.skipped > 0 && q.stats.skipped + ' lägen utanför fri yta. '}
          {q.stats.thinned > 0 && 'Antalet har anpassats till din gräns. '}
          {q.stats.missing.length > 0 && 'Saknar plats för ' + q.stats.missing.join(', ') + '.'}
        </small>
      )}
      <div className={s.marks}>
        {quick.map((kind) => (
          <button type="button" key={kind} aria-pressed={kind === selection} onClick={() => kindOf(kind)}>
            <MotifIcon kind={kind} />
            {kind === 'radial' ? 'Ringar' : kind === 'flow' ? 'Vågor' : names[kind]}
          </button>
        ))}
      </div>
      <label className={c.input}>
        Mönstertyp
        <select value={selection} onChange={(e) => kindOf(e.target.value as Choice)}>
          {Object.entries(names)
            .filter(([k]) => k !== 'void')
            .map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
        </select>
      </label>
      <Favorites value={v} set={set} />
      <label className={c.input}>
        Placering på tyget
        <select
          value={target}
          onChange={(e) => {
            clearTrace?.();
            options({ ...o, target: e.target.value as Settings['target'] });
          }}
        >
          {Object.entries(destinations).map(([k, label]) => (
            <option key={k} value={k} disabled={k === 'lasso' && !drawn}>
              {k === 'sketch' && !drawn ? 'Längs valt penseldrag' : label}
            </option>
          ))}
        </select>
      </label>
      {target === 'zone' && (
        <label className={c.input}>
          Område
          <select value={place ?? ''} onChange={(e) => choose(e.target.value)}>
            <option value="">Välj område</option>
            {Object.entries(zones).map(([k, z]) => (
              <option key={k} value={k}>
                {z[0]}
              </option>
            ))}
          </select>
        </label>
      )}
      {onTrace && (
        <div className={c.cols}>
          <button className={c.secondary} type="button" onClick={() => onTrace('lasso')}>
            <Lasso size={14} />
            Ringa in
          </button>
          <button className={c.secondary} type="button" onClick={() => onTrace('sketch')}>
            <PenLine size={14} />
            Rita linje
          </button>
        </div>
      )}
      {(tracing || drawn) && (
        <button type="button" className={c.link} onClick={clearTrace}>
          Rensa markering
        </button>
      )}
      <div className={c.cols}>
        <label className={c.input}>
          Placera på
          <select
            value={o.hand ?? 'both'}
            onChange={(e) => options({ ...o, hand: e.target.value as Settings['hand'] })}
          >
            <option value="both">Hela ytan</option>
            <option value="left">Vänster</option>
            <option value="right">Höger</option>
          </select>
        </label>
        <label className={c.input}>
          Material
          <select
            value={o.material ?? 'stone'}
            onChange={(e) => options({ ...o, material: e.target.value as Settings['material'] })}
          >
            <option value="stone">Strass</option>
            <option value="vinyl">Vinyl</option>
            <option value="hybrid">Vinyl + strass</option>
          </select>
        </label>
      </div>
      {vinyl && <small>Vinyl kräver en sluten form, till exempel ett hjärta eller en egen kontur.</small>}
      {o.material && o.material !== 'stone' && (
        <Palette label="Vinylfärg" value={o.foil ?? '#202134'} set={(foil) => options({ ...o, foil })} />
      )}
      <label className={c.check}>
        <input
          type="checkbox"
          checked={o.protect ?? true}
          onChange={(e) => options({ ...o, protect: e.target.checked })}
        />
        Skydda sömmar och fickor
      </label>
      <Controls key={selection} vinyl={vinyl} guide={guide} value={v} set={patch} leopard={v.leopard} />
      {!vinyl && <Palette label="Stenfärg" value={v.color} set={(color) => patch({ color })} />}
      {!v.leopard && (
        <label className={c.input}>
          Dekoration
          <select value={v.decor} onChange={(e) => patch({ decor: e.target.value as Sample['decor'] })}>
            <option value="none">Ingen</option>
            {(['star', 'diamond', 'heart', 'leaf', 'flower'] as const).map((k) => (
              <option key={k} value={k}>
                {markNames[k]}
              </option>
            ))}
          </select>
        </label>
      )}
      {(v.leopard || v.decor !== 'none') && (
        <>
          <NumberField
            label={v.leopard ? 'Fläckar per rad' : 'Antal dekorationer'}
            n={v.repeats}
            set={(repeats) => patch({ repeats })}
            min={1}
            max={12}
          />
          {!vinyl && <Palette label="Accent" value={v.accent} set={(accent) => patch({ accent })} />}
        </>
      )}
      <NumberField label="Tomrum i mitten (%)" n={v.opening} set={(opening) => patch({ opening })} max={85} />
      <small>
        <CircleDot size={12} style={{ display: 'inline' }} /> Lagren går att ändra igen när du öppnar
        projektet.
      </small>
    </div>
  );
}
