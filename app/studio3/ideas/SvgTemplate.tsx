'use client';

import { useEffect, useMemo, useState } from 'react';
import { loadWorkshop } from '../production/local';
import { gap, holes, nice } from '../project';
import { Apply, Inspect, type Actions } from './Preview';
import { planSvgHoles, readSvgHoles, svgLimit, type HoleSource } from './svgHoles';
import c from './ideas.module.css';

type Props = Pick<Actions, 'available' | 'onApply' | 'selected'> & { file: File; onClose: () => void };
type Loaded = { file: File; source: HoleSource } | { file: File; error: string };
type Plan = ReturnType<typeof planSvgHoles>;
type Scale = 'source' | 'page' | 'field';
const mm = (v: number) => nice(v, 4);
const dimensions = (w: number, h: number) =>
  w && h ? mm(w) + ' × ' + mm(h) + ' mm' : w ? mm(w) + ' mm bred' : h ? mm(h) + ' mm hög' : 'Saknas';

function Sizes({ rows, set }: { rows: Plan['rows']; set: (key: string, ss: string) => void }) {
  const [samples] = useState(() => {
    try {
      return loadWorkshop(window.localStorage).value.samples;
    } catch {
      return null;
    }
  });
  const [start, move] = useState(0);
  const offset = start < rows.length ? start : 0;
  return (
    <section className={c.stack} aria-label="Stenstorlekar per håldiameter">
      <strong>Vilka stenar använder du?</strong>
      <small>SS anger stenstorleken. Hålen behåller sina diametrar även om du väljer en annan SS.</small>
      <small>
        Hålet måste vara större än stenen och högst 2 mm större. Kontrollera förslagen med en provskärning.
      </small>
      {rows.slice(offset, offset + 6).map((row) => {
        const trial = samples?.[row.ss]?.diameter;
        const label = row.known ? 'från filen' : row.trial ? 'matchar provserien' : 'kontrollera SS';
        return (
          <label key={row.key}>
            <span>
              Ø {mm(row.diameter)} mm · {nice(row.count, 0)} hål · {label}
            </span>
            <select
              value={row.ss}
              disabled={!row.allowed.length}
              onChange={(e) => set(row.key, e.target.value)}
            >
              <option disabled value="">
                Välj SS för de här hålen
              </option>
              {Object.keys(holes).map((ss) => (
                <option disabled={!row.allowed.includes(ss)} key={ss}>
                  {ss}
                </option>
              ))}
            </select>
            {row.ss && !row.allowed.includes(row.ss) && (
              <small>
                Ø {mm(row.diameter)} mm passar inte {row.ss}. Kontrollera skalan och välj rätt SS.
              </small>
            )}
            {trial !== undefined && (
              <small>
                Ditt sparade prov för {row.ss} är {mm(trial)} mm.
                {Math.abs(trial - row.diameter) > 0.00001 && ' Det skiljer sig från filen.'}
              </small>
            )}
          </label>
        );
      })}
      {rows.length > 6 && (
        <div className={c.row}>
          <button className={c.chip} type="button" disabled={!offset} onClick={() => move(offset - 6)}>
            Föregående
          </button>
          <small>
            {offset + 1}–{Math.min(offset + 6, rows.length)} av {rows.length}
          </small>
          <button
            className={c.chip}
            type="button"
            disabled={offset + 6 >= rows.length}
            onClick={() => move(offset + 6)}
          >
            Nästa
          </button>
        </div>
      )}
      {samples === null && <small>Sparade provmått kunde inte läsas i den här webbläsaren.</small>}
      <small>
        Du kan prova en annan håldiameter i Exportera → Provskärning. Valet gäller då hela stenstorleken i den
        exporten.
      </small>
    </section>
  );
}

function Review({
  source,
  name,
  available,
  selected,
  onApply,
}: Pick<Actions, 'available' | 'selected' | 'onApply'> & {
  source: HoleSource;
  name: string;
}) {
  const [kind, scale] = useState<Scale>(source.needsWidth ? 'field' : 'source');
  const [width, measure] = useState('');
  const [labels, label] = useState<Record<string, string>>({});
  const [paint, color] = useState(true);
  const [confirmed, confirm] = useState(false);
  const manual = kind !== 'source';
  const review = useMemo(() => {
    const n = width.trim().replace(',', '.');
    if (kind !== 'source' && !n) return {};
    try {
      const input =
        kind === 'source' ? undefined : { kind, width: /^(?:\d+\.?\d*|\.\d+)$/.test(n) ? +n : NaN };
      return { plan: planSvgHoles(source, name, input, labels, paint) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Kontrollera filens skala.' };
    }
  }, [kind, width, source, name, labels, paint]);
  const plan = review.plan;
  const incompatible = plan?.rows.find((row) => !row.allowed.length);
  const check = manual || source.extra > 0;
  const field = kind === 'field';
  const tooLarge =
    available && plan && (plan.item.width! > available.width || plan.item.height! > available.height);
  function resetWidth(value: string) {
    measure(value);
    label({});
    confirm(false);
  }
  return (
    <div className={c.stack}>
      <strong>{nice(source.raw.stones.length, 0)} hål · SVG-mall</strong>
      {source.needsWidth && <p>Filen saknar säkert mått i mm. Välj vilken bredd du känner till.</p>}
      <label>
        Skala
        <select
          value={kind}
          onChange={(e) => {
            scale(e.target.value as Scale);
            resetWidth('');
          }}
        >
          {!source.needsWidth && <option value="source">Behåll filens mått</option>}
          <option value="field">Jag vet hålfältets bredd</option>
          {!!source.page.width && <option value="page">Jag vet sidans bredd</option>}
        </select>
      </label>
      {manual && (
        <>
          <label>
            {field ? 'Hålfältets bredd (mm)' : 'Sidans bredd (mm)'}
            <input inputMode="decimal" value={width} onChange={(e) => resetWidth(e.target.value)} />
          </label>
          <small>
            {field
              ? 'Mät från det vänstra hålets ytterkant till det högra hålets ytterkant.'
              : 'Mät hela sidan med marginaler.'}{' '}
            Måttet bestämmer skalan för både hål och avstånd.
          </small>
        </>
      )}
      {review.error && (
        <div role="alert" className={c.alert}>
          {review.error}
        </div>
      )}
      {plan && (
        <>
          <div className={c.stack} aria-live="polite">
            <small>Sida med marginaler · {dimensions(plan.page.width, plan.page.height)}</small>
            <strong>Hålfält · {dimensions(plan.item.width!, plan.item.height!)}</strong>
            <small>Endast hålfältet placeras på plagget. Avstånden följer vald skala.</small>
            {plan.minimumGap !== null && (
              <small>Minsta mellanrum mellan hål · {mm(plan.minimumGap)} mm</small>
            )}
          </div>
          <Inspect item={plan.item} />
          {tooLarge && (
            <div className={c.alert}>
              Hålfältet är större än {available.label} ({dimensions(available.width, available.height)}). Välj
              en större yta för att behålla skalan.
            </div>
          )}
          {!!source.extra && (
            <div className={c.alert}>
              {source.extra} andra objekt, till exempel ramar eller text, utelämnas. Bara hålen följer med.
            </div>
          )}
          {!!plan.conflicts && (
            <div className={c.alert} role="alert">
              {plan.conflicts} hål sitter för tätt. Lämna minst {mm(gap)} mm mellan hålkanterna i originalet.
            </div>
          )}
          {plan.hasPaint && (
            <label className={c.check}>
              <input
                type="checkbox"
                checked={paint}
                onChange={(e) => {
                  color(e.target.checked);
                  confirm(false);
                }}
              />
              Använd SVG-färger där stenfärg saknas
            </label>
          )}
          <Sizes
            rows={plan.rows}
            set={(key, ss) => {
              label({ ...labels, [key]: ss });
              confirm(false);
            }}
          />
          {incompatible ? (
            <div role="alert" className={c.alert}>
              Ingen stenstorlek i studion passar hål på Ø {mm(incompatible.diameter)} mm. Kontrollera skalan
              och att cirklarna visar skärhål.
            </div>
          ) : (
            plan.rows.some((row) => !row.allowed.includes(row.ss)) && (
              <div className={c.alert}>Välj stenstorlek för alla hål först.</div>
            )
          )}
          {plan.ready && check && (
            <label className={c.check}>
              <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} />
              Jag har kontrollerat hålfältet och diametrarna
            </label>
          )}
          {plan.ready && (!check || confirmed) && (
            <Apply items={[plan.item]} onApply={onApply} selected={selected} outside={!!tooLarge} />
          )}
        </>
      )}
    </div>
  );
}

async function read(file: File, active: () => boolean): Promise<Loaded | undefined> {
  if (file.size > svgLimit) return { file, error: 'Välj en SVG på högst 12 MB.' };
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { file, error: 'Kunde inte läsa filen. Välj en lokal SVG-fil.' };
  }
  if (!active()) return;
  try {
    return { file, source: readSvgHoles(text) };
  } catch (error) {
    return { file, error: error instanceof Error ? error.message : 'SVG-mallen kunde inte läsas.' };
  }
}

export default function SvgTemplate({ file, onClose, ...actions }: Props) {
  const [loaded, set] = useState<Loaded>();
  useEffect(() => {
    let active = true;
    void read(file, () => active).then((result) => {
      if (active && result) set(result);
    });
    return () => {
      active = false;
    };
  }, [file]);
  return (
    <section className={c.stack} aria-label="Granska SVG-mall">
      <div className={c.row}>
        <strong>{file.name}</strong>
        <button type="button" className={c.chip} onClick={onClose}>
          Ta bort SVG
        </button>
      </div>
      {loaded?.file !== file ? (
        <p role="status">Läser hål lokalt…</p>
      ) : 'error' in loaded ? (
        <div role="alert" className={c.alert}>
          {loaded.error}
        </div>
      ) : (
        <Review source={loaded.source} name={file.name} {...actions} />
      )}
    </section>
  );
}
