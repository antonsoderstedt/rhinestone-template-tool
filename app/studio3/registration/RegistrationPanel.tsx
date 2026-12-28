import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Check, RefreshCw } from 'lucide-react';
import type { Direction } from '@/src/lib/rhinestone-engine/studio3/registration';
import type { HtvDesignEntry } from '../../lib/workspaceVault';
import { transferCut, useCutProfile } from '../production/CutProfile';
import { faceLabel, type Side } from '../export';
import { ground } from '../preview/ground';
import { gap, nice, type Project } from '../project';
import { assemble, outlineVinyl } from '../scene';
import { listDrafts } from '../storage';
import { outlineSizes, staleOutline, zoneNames } from './data';
import { designZones, savedHtv, sourceWarnings, vinylCopy } from './handoff';
import { positionVinyl, rebuildOutline, setClearance } from './kit';
import SourceUpdate from './SourceUpdate';
import Results from './Results';
import s from './Registration.module.css';

type Props = {
  p: Project;
  id: string;
  projectKey?: string;
  change: (p: Project, id?: string) => boolean | void;
};
const message = (err: unknown) => (err instanceof Error ? err.message : 'Kontrollera projektet.');
const directions: Record<Direction, string> = {
  left: 'Till vänster',
  right: 'Till höger',
  above: 'Ovanför',
  below: 'Nedanför',
};

function Transfer({
  p,
  change,
  designs,
  requested,
}: { designs: HtvDesignEntry[]; requested: string } & Pick<Props, 'p' | 'change'>) {
  const [chosen, pick] = useState(requested);
  const [placement, setPlacement] = useState('');
  const [chosenSide, setSide] = useState<Side>();
  const [area, setArea] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, tell] = useState('');
  const [preview, show] = useState<{ base: Project; next: Project; issues: string[] }>();
  const source = designs.find((d) => d.designId === chosen);
  const zones = source ? designZones(source) : [];
  const zone = zones.find((z) => z === placement) ?? zones[0];
  const side = chosenSide ?? (zone === 'full-back' ? 'back' : 'front');
  const zonesOnGarment = useMemo(() => ground({ ...p.garment, side }).zones, [p.garment, side]);
  // The centre of a trouser's full extent is often air between the legs.
  const target = area || (zonesOnGarment.thighL ? 'thighL' : 'free');
  const ready = preview?.base === p ? preview : undefined;
  async function prepare() {
    if (!source || !zone) return;
    setBusy(true);
    tell('');
    show(undefined);
    try {
      const next = await vinylCopy(p, source, zone, side, target);
      const issues = assemble(next).errors;
      show({ base: p, next, issues });
    } catch (e) {
      tell(message(e));
    } finally {
      setBusy(false);
    }
  }
  function accept() {
    if (!ready) return;
    const next = ready.next;
    const changed = sourceWarnings(
      { ...next, registration: { gap, sources: next.registration!.sources.slice(-1) } },
      savedHtv(),
    );
    if (changed.length) {
      tell(changed[0]);
      show(undefined);
      return;
    }
    if (change(next, next.layers[p.layers.length].id)) {
      show(undefined);
      tell('Kopian finns nu i Lager. Originalet ligger kvar i HTV.');
    }
  }
  return (
    <details open={!!requested}>
      <summary>Hämta vinyl från HTV</summary>
      <div className={s.stack}>
        <p>
          Kopiera en sparad zon till {p.name}. Storlek, hål och färger följer med. Flytta och färga former
          här. Ändra ord och typsnitt i HTV och jämför sedan kopian.
        </p>
        <fieldset
          disabled={busy}
          className={s.stack}
          onChange={() => {
            tell('');
            show(undefined);
          }}
        >
          <label>
            HTV-projekt
            <select
              value={chosen}
              onChange={(e) => {
                pick(e.target.value);
                setPlacement('');
                setSide(undefined);
                setArea('');
              }}
            >
              <option value="">Välj sparat projekt</option>
              {chosen && !source && <option value={chosen}>Projektet saknas</option>}
              {designs.map((d) => (
                <option key={d.designId} value={d.designId}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          {source && zone && (
            <>
              <label>
                Från zon
                <select
                  value={zone}
                  onChange={(e) => {
                    setPlacement(e.target.value);
                    setSide(undefined);
                    setArea('');
                  }}
                >
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {zoneNames[z]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Till sida
                <select
                  value={side}
                  onChange={(e) => {
                    setSide(e.target.value as Side);
                    setArea('');
                  }}
                >
                  <option value="front">Fram</option>
                  <option value="back">Bak</option>
                </select>
              </label>
              <label>
                Centrera på
                <select value={target} onChange={(e) => setArea(e.target.value)}>
                  {Object.entries(zonesOnGarment).map(([k, [title]]) => (
                    <option key={k} value={k}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </fieldset>
        {source && !zone && <p>Visa minst ett lager i HTV och spara igen.</p>}
        {source && zone && !ready && (
          <button onClick={prepare} disabled={busy}>
            {busy ? 'Läser former…' : 'Kontrollera kopian'}
          </button>
        )}
        {ready && (
          <div className={s.stack}>
            <strong>{faceLabel(ready.next.garment.side)} · verklig storlek</strong>
            {ready.next.layers.slice(p.layers.length).map((l) => (
              <p key={l.id}>
                <span className={s.swatch} style={{ background: l.color }} />
                {l.name} · {nice(l.width, 2)} mm bred
              </p>
            ))}
            {ready.issues.length > 0 && (
              <p className={s.warn}>{ready.issues[0]} Justera placeringen efter att du lagt till kopian.</p>
            )}
            <button onClick={accept} className={s.primary}>
              <Check size={15} />
              Lägg till lager
            </button>
            <button onClick={() => show(undefined)}>Avbryt</button>
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
        <Link href="/htv" target="_blank">
          Öppna HTV <ArrowUpRight size={15} />
        </Link>
      </div>
    </details>
  );
}

function Align({ p, change, id }: Props) {
  const [input, setInput] = useState(nice(p.registration?.gap ?? gap, 3));
  const [ss, size] = useState('SS6');
  const [notice, tell] = useState('');
  const visible = p.layers.filter((l) => l.side === p.garment.side && !l.hidden);
  const vinyl = visible.find((l) => l.id === id && l.material === 'vinyl');
  const outlines = visible.filter((l) => l.outlineLink);
  const n = Number(input.trim().replace(',', '.'));
  function apply(make: () => Project, newLayer = false) {
    tell('');
    try {
      const next = make();
      change(next, newLayer ? next.layers.at(-1)?.id : undefined);
    } catch (e) {
      tell(message(e));
    }
  }
  return (
    <div className={s.stack}>
      <label>
        Glipa till hålkanten (mm)
        <input inputMode="decimal" value={input} onChange={(e) => setInput(e.target.value)} />
      </label>
      <p>
        Minst {nice(p.registration?.gap ?? gap, 3)} mm gäller på båda sidor. Mått från {nice(gap, 3)} till 25
        mm.
      </p>
      <button disabled={n === (p.registration?.gap ?? gap)} onClick={() => apply(() => setClearance(p, n))}>
        Kontrollera med ny glipa
      </button>
      <details>
        <summary>Placera vinyl intill strass</summary>
        <p>
          Flytta all synlig vinyl på {faceLabel(p.garment.side).toLowerCase()}sidan. Glipan mäts mellan de
          yttre ramarna och blir minsta tillåtna avstånd på båda sidor.
        </p>
        <div className={s.grid}>
          {(Object.keys(directions) as Direction[]).map((dir) => (
            <button key={dir} onClick={() => apply(() => positionVinyl(p, dir, n))}>
              {directions[dir]}
            </button>
          ))}
        </div>
      </details>
      {vinyl && (
        <div className={s.stack}>
          <label>
            Kontur runt {vinyl.name}
            <select value={ss} onChange={(e) => size(e.target.value)}>
              {Object.entries(outlineSizes).map(([v, label]) => (
                <option key={v} value={v}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {['SS8', 'SS12'].includes(ss) && (
            <p>
              Provskär i din flock. SS12 har preliminärt hålmått och SS8 behöver kontrolleras mot dina stenar.
            </p>
          )}
          <button onClick={() => apply(() => outlineVinyl(p, vinyl.id, ss, n).project, true)}>
            Skapa strasskontur
          </button>
        </div>
      )}
      {outlines.map((l) => (
        <div key={l.id} className={s.card}>
          <strong>{l.name}</strong>
          <p>
            {staleOutline(l, visible) ? 'Inaktuell kontur' : 'Kopplad kontur'} · {nice(l.outlineLink!.gap, 3)}{' '}
            mm
          </p>
          <button disabled={l.locked} onClick={() => apply(() => rebuildOutline(p, l.id, n))}>
            <RefreshCw size={15} />
            Räkna om med {input} mm
          </button>
          <button
            disabled={l.locked}
            onClick={() =>
              apply(() => ({
                ...p,
                layers: p.layers.map((item) => (item === l ? { ...item, outlineLink: undefined } : item)),
              }))
            }
          >
            Frigör och behåll konturen
          </button>
        </div>
      ))}
      {notice && (
        <p role="alert" className={s.warn}>
          {notice}
        </p>
      )}
    </div>
  );
}

export default function RegistrationPanel(props: Props) {
  const router = useRouter();
  const settings = useCutProfile();
  const { p, change, projectKey } = props;
  const [designs, setDesigns] = useState<HtvDesignEntry[]>([]);
  const [requested, request] = useState('');
  const [notice, tell] = useState('');
  useEffect(() => {
    const refresh = () => {
      setDesigns(savedHtv());
      request(new URLSearchParams(location.search).get('htv') ?? '');
    };
    const timer = window.setTimeout(refresh, 0);
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);
  async function openCombined() {
    try {
      const draft = (await listDrafts()).find((d) => d.key === projectKey);
      if (!draft || JSON.stringify(draft.project) !== JSON.stringify(p))
        throw Error('Vänta tills projektet är sparat lokalt och försök igen.');
      const params = new URLSearchParams({ studio3: draft.key, revision: draft.revision });
      const token = transferCut(draft.key, draft.revision, settings);
      if (token) params.set('cut', token);
      router.push('/combine?' + params);
    } catch (e) {
      tell(message(e));
    }
  }
  const sources = p.registration?.sources ?? [];
  return (
    <div className={s.panel}>
      <p>
        Samla vinyl, tryck och strass på samma plagg. Markera ett vinyllager för att skapa en strasskontur.
      </p>
      <Transfer key={requested} p={p} change={change} designs={designs} requested={requested} />
      {sources.map((source) => {
        if (!source.ids.some((id) => p.layers.some((l) => l.id === id))) return null;
        const design = designs.find((d) => source.designId === d.designId);
        return (
          <div className={s.card} key={source.ids[0]}>
            <strong>
              {design?.name ?? 'HTV'} · {zoneNames[source.zone] ?? source.zone} · {faceLabel(source.side)}
            </strong>
            {design && <SourceUpdate p={p} source={source} design={design} change={change} />}
            <p>Frigör kopian för att behålla egna ändringar och sluta följa HTV-projektet.</p>
            <button
              onClick={() =>
                change({
                  ...p,
                  registration: {
                    gap: p.registration!.gap,
                    sources: sources.filter((item) => item !== source),
                  },
                })
              }
            >
              Frigör och behåll kopian
            </button>
          </div>
        );
      })}
      <Align key={String(p.registration?.gap) + '-' + p.garment.side} {...props} />
      <Results p={p} blocked={sourceWarnings(p, designs)} />
      <button onClick={openCombined}>
        Öppna i Kombinera <ArrowUpRight size={15} />
      </button>
      {notice && (
        <p role="alert" className={s.warn}>
          {notice}
        </p>
      )}
    </div>
  );
}
