'use client';
import { useMemo, useState } from 'react';
import { alter, nice, type Project } from '../project';
import { ground, garmentOrigin } from '../preview/ground';
import { assemble } from '../scene';
import { productionPlan, faceLabel } from '../export';
import {
  makeLayout,
  measureText,
  needsFit,
  refitLayout,
  validatePunch,
  type Area,
  type Mark,
  partLabels,
} from './data';
import { proposeParts, type Treatment } from './design';
import c from '../Studio.module.css';
import w from '../Workshop.module.css';

type Props = { p: Project; id: string; change: (p: Project, id?: string) => boolean | void };
type Review = { base: Project; next: Project; lines: string[]; errors: string[]; key: string };
export default function PartsPanel({ p, id, change }: Props) {
  const g = p.garment;
  const layer = p.layers.find((l) => l.id === id && !l.hidden && l.side === g.side && !l.locked);
  const [punch, editPunch] = useState(layer?.punch);
  const [draft, setDraft] = useState(() => p.panels ?? makeLayout(g));
  const [side, setSide] = useState(g.side);
  const arc = p.layers.find((l) => l.sleeveArc && !l.hidden && l.side === 'back' && l.kind === 'text');
  const label = p.layers.find((l) => l.neckLabel && !l.hidden && l.side === 'back' && l.kind === 'text');
  const [word, write] = useState(arc?.text ?? 'RHINESTONE STUDIO');
  const [neck, setNeck] = useState(label?.text ?? 'STUDIO');
  const [busy, setBusy] = useState(false);
  const [error, warn] = useState('');
  const [proposal, show] = useState<Review>();
  const key = JSON.stringify([draft, word, neck, punch]);
  const preview = proposal?.base === p && key === proposal.key ? proposal : undefined;
  const stale = needsFit(draft, g);
  const { face, zones } = ground({ ...g, side });
  const origin = garmentOrigin(face);
  const dots = useMemo(
    () => assemble({ ...(preview?.next ?? p), garment: { ...g, side } }).dots,
    [preview, p, g, side],
  );
  const unit = Math.max(face.w, face.h) / 220;
  const here = (m: Mark) => m.side === side;
  const marks = draft.marks.filter(here),
    keep = draft.keep.filter(here);
  const refit = (reuse: boolean) => {
    setDraft(refitLayout(draft, g, reuse));
    warn('');
    show(undefined);
  };
  const edit = (m: Mark, patch: Partial<Area>) => {
    if ('round' in m) setDraft({ ...draft, keep: draft.keep.map((a) => (a === m ? { ...a, ...patch } : a)) });
    else setDraft({ ...draft, marks: draft.marks.map((a) => (a === m ? { ...a, ...patch } : a)) });
  };
  const number = (label: string, n: number, onChange: (v: number) => void) => (
    <label className={c.input}>
      {label}
      <input
        type="number"
        step="any"
        value={Number.isFinite(n) ? n : ''}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
    </label>
  );
  function fields(m: Mark, a?: Area) {
    return (
      <div className={c.stackSm}>
        <label className={c.input}>
          Namn
          <input maxLength={48} value={m.label} onChange={(e) => edit(m, { label: e.target.value })} />
        </label>
        <div className={c.cols}>
          {number('X', m.x, (x) => edit(m, { x }))}
          {number('Y', m.y, (y) => edit(m, { y }))}
        </div>
        {a && (
          <div className={c.cols}>
            {number(a.round ? 'Diameter' : 'Bredd', a.w, (x) => edit(a, a.round ? { w: x, h: x } : { w: x }))}
            {!a.round && number('Höjd', a.h, (h) => edit(a, { h }))}
          </div>
        )}
        {(a || marks.indexOf(m) >= 3) && (
          <button
            className={c.link}
            onClick={() =>
              setDraft({
                ...draft,
                marks: draft.marks.filter((v) => v !== m),
                keep: draft.keep.filter((v) => v !== m),
              })
            }
          >
            Ta bort {m.label}
          </button>
        )}
      </div>
    );
  }
  async function inspect(action: Treatment) {
    setBusy(true);
    show(undefined);
    warn('');
    try {
      const candidate = await proposeParts(p, draft, action, action === 'label' ? neck : word);
      if (punch) validatePunch(punch);
      const next = punch ? alter(candidate, id, { punch }) : candidate;
      const plan = next.layers.some((l) => !l.hidden) ? productionPlan(next) : undefined;
      const counts = new Map<string, number>();
      for (const sheet of plan?.sheets ?? []) {
        const key =
          faceLabel(sheet.side) +
          ' · ' +
          (partLabels[sheet.name.split('/')[2]] ?? (sheet.material === 'vinyl' ? 'Vinyl' : 'Hela sidan'));
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      show({
        base: p,
        next,
        key,
        errors: plan?.errors ?? [],
        lines: [
          ...(plan?.sides
            .filter((s) => s.stoneCount)
            .map((s) => faceLabel(s.side) + ' · ' + nice(s.stoneCount, 0) + ' stenar') ?? []),
          ...Array.from(counts, ([name, count]) => name + ' · ' + count + ' ark'),
        ],
      });
      if (action === 'arc' || action === 'label') setSide('back');
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Kunde inte granska delarna.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={c.stack}>
      {punch && (
        <section className={w.frame}>
          <b>Skyddsyta · {layer?.name}</b>
          <small>
            Utstansningen är fast på plagget. Flytta den i mm från ursprungsläget. Alla hål kontrolleras på
            nytt.
          </small>
          <div className={c.cols}>
            {number('Flytta X', punch.x, (x) => editPunch({ ...punch, x }))}
            {number('Flytta Y', punch.y, (y) => editPunch({ ...punch, y }))}
          </div>
          {number('Frizon (mm)', punch.reach, (reach) => editPunch({ ...punch, reach }))}
          <button className={c.secondary} onClick={() => editPunch(layer?.punch)}>
            Återställ skyddsytan
          </button>
          <button
            className={c.link}
            onClick={() => {
              if (change(alter(p, id, { punch: undefined }), id) !== false) editPunch(undefined);
            }}
          >
            Frigör skyddsytan
          </button>
          <small>Vid frigöring kan nya stenar hamna i öppningen. Redan borttagna stenar förblir borta.</small>
        </section>
      )}
      <div className={w.tools}>
        {(['front', 'back'] as const).map((s) => (
          <button key={s} className={c.secondary} aria-pressed={s === side} onClick={() => setSide(s)}>
            {faceLabel(s)}
          </button>
        ))}
      </div>
      <small>{measureText({ ...g, side })}</small>
      <svg
        className={w.preview}
        role="img"
        aria-label={'Plaggdelar · ' + faceLabel(side)}
        viewBox={[-face.w / 2 - 12 * unit, -12 * unit, face.w + 24 * unit, face.h + 24 * unit].join(' ')}
      >
        <g transform={'translate(' + -origin.x + ' ' + -origin.y + ')'}>
          <path
            d={face.rings.map((r) => 'M' + r.map((pt) => pt.join(' ')).join('L') + 'Z').join(' ')}
            stroke="#8391b7"
            fill="#303956"
            strokeWidth={unit}
            fillRule="evenodd"
          />
          {dots
            .filter((_, i) => i % Math.max(1, Math.ceil(dots.length / 2600)) === 0)
            .map((d) => (
              <circle key={d.id} cx={d.x} cy={d.y} r={Math.max(d.d / 2, 0.8 * unit)} fill={d.color} />
            ))}
          {punch && side === g.side && Number.isFinite(punch.x + punch.y + punch.reach) && (
            <g
              transform={'translate(' + punch.x + ' ' + punch.y + ')'}
              fill="#feac7699"
              fillRule="evenodd"
              stroke="#ffaf73"
              strokeWidth={Math.max(unit, punch.reach * 2)}
            >
              {punch.rings && (
                <path
                  d={punch.rings.map((r) => 'M' + r.map((v) => v.x + ' ' + v.y).join('L') + 'Z').join(' ')}
                />
              )}
              {punch.disks && (
                <path
                  d={punch.disks
                    .map(
                      (v) =>
                        'M' +
                        (v.x - v.d / 2) +
                        ' ' +
                        v.y +
                        'a' +
                        v.d / 2 +
                        ' ' +
                        v.d / 2 +
                        ' 0 1 0 ' +
                        v.d +
                        ' 0a' +
                        v.d / 2 +
                        ' ' +
                        v.d / 2 +
                        ' 0 1 0 ' +
                        -v.d +
                        ' 0Z',
                    )
                    .join(' ')}
                />
              )}
            </g>
          )}
        </g>
        {keep.map(
          (a, i) =>
            Number.isFinite(a.x + a.y + a.w + a.h) &&
            a.w > 0 &&
            a.h > 0 && (
              <rect
                key={i}
                x={a.x - a.w / 2}
                y={a.y - a.h / 2}
                width={a.w}
                height={a.h}
                rx={a.round ? a.w / 2 : 0}
                fill="#ff96b9"
                stroke="#ff96b9"
                strokeWidth={unit}
              />
            ),
        )}
        {marks.map(
          (m, i) =>
            Number.isFinite(m.x + m.y) && (
              <g key={i} transform={'translate(' + m.x + ' ' + m.y + ')'}>
                {draft.split && i < 3 && (draft.legs ? i === 1 : i !== 1) && (
                  <line
                    y1={-m.y}
                    y2={face.h - m.y}
                    stroke="#cdbffa"
                    strokeDasharray={4 * unit}
                    strokeWidth={unit}
                  />
                )}
                <circle r={8 * unit} fill="#b6efe2" />
                <text textAnchor="middle" fontSize={10 * unit} y={3 * unit} fill="#131634">
                  {i + 1}
                </text>
              </g>
            ),
        )}
      </svg>
      <small>
        Numrerade passpunkter och rosa stenfria områden. X mäts från mitten, Y från överkanten i mm. Tät dekor
        visas i urval.
      </small>
      {stale && (
        <div role="alert" className={w.error}>
          Plagget har ändrats. Hämta nya mått och kontrollera båda sidorna.
        </div>
      )}
      {stale && draft.legs === makeLayout(g).legs && (
        <button className={c.secondary} onClick={() => refit(true)}>
          Behåll passpunkter och fria områden
        </button>
      )}
      <button className={c.secondary} onClick={() => refit(false)}>
        Hämta nya mått och standardpunkter
      </button>
      <small>
        Fria områden behåller sina mått och lägen i mm. Kontrollera deras placering på båda sidorna.
      </small>
      <label className={c.check}>
        <input
          type="checkbox"
          checked={draft.split}
          onChange={(e) => setDraft({ ...draft, split: e.target.checked })}
        />
        Dela strassark per {draft.legs ? 'ben vid punkt 2' : 'ärm vid punkt 1 och 3'}
      </label>
      <details>
        <summary>Passpunkter · {marks.length}</summary>
        <div className={c.stackSm}>
          {marks.map((m, i) => (
            <details className={w.frame} key={i}>
              <summary>
                {i + 1}. {m.label}
              </summary>
              {fields(m)}
            </details>
          ))}
          <button
            className={c.secondary}
            onClick={() =>
              setDraft({
                ...draft,
                marks: [...draft.marks, { side, label: 'Passpunkt', x: 0, y: Math.round(face.h / 2) }],
              })
            }
          >
            Lägg till passpunkt
          </button>
        </div>
      </details>
      <details>
        <summary>Stenfria områden · {keep.length}</summary>
        <small>All-over lämnar ytan fri. Flytta övriga stenar om de hamnar innanför.</small>
        <div className={c.stackSm}>
          {keep.map((a, i) => (
            <details className={w.frame} key={i}>
              <summary>
                {a.label} · {a.x}, {a.y}
              </summary>
              {fields(a, a)}
            </details>
          ))}
          <div className={w.tools}>
            {[true, false].map((round) => (
              <button
                key={String(round)}
                className={c.secondary}
                onClick={() =>
                  setDraft({
                    ...draft,
                    keep: [
                      ...draft.keep,
                      {
                        side,
                        round,
                        label: round ? 'Nit' : 'Ficka',
                        x: 0,
                        y: Math.round(face.h / 2),
                        w: round ? 14 : 90,
                        h: round ? 14 : 85,
                      },
                    ],
                  })
                }
              >
                {round ? '+ Rund' : '+ Rektangel'}
              </button>
            ))}
          </div>
        </div>
      </details>
      {p.layers.some((l) => l.sleeveArc || l.neckLabel) && (
        <small>
          Ändrade passpunkter räknar om textbågar och etiketter, även dolda. Ett nytt textförslag ersätter
          motsvarande synliga text.
        </small>
      )}
      <button disabled={stale || busy} className={c.primary} onClick={() => inspect('fit')}>
        Granska mått och skyddsytor
      </button>
      {draft.legs ? (
        <section className={w.frame}>
          <b>Heltäckande jeans</b>
          <small>
            SS10 på fram- och baksida. Sömmar och fickor får 6 mm frizon. Mät nitarna och justera de rosa
            ytorna före skärning.
          </small>
          <button disabled={stale || busy} className={c.secondary} onClick={() => inspect('denim')}>
            Prova på båda sidor
          </button>
        </section>
      ) : (
        zones.armL && (
          <section className={w.frame}>
            <label className={c.input}>
              Ärm till ärm över ryggen
              <input maxLength={64} value={word} onChange={(e) => write(e.target.value)} />
            </label>
            <button disabled={stale || busy} className={c.secondary} onClick={() => inspect('arc')}>
              Prova textbåge
            </button>
            <label className={c.input}>
              Separat nacketikett
              <input maxLength={64} value={neck} onChange={(e) => setNeck(e.target.value)} />
            </label>
            <button disabled={stale || busy} className={c.secondary} onClick={() => inspect('label')}>
              Prova nacketikett
            </button>
          </section>
        )
      )}
      {busy && <small role="status">Kontrollerar ark och hål…</small>}
      {error && (
        <div role="alert" className={w.error}>
          {error}
        </div>
      )}
      {preview && (
        <section className={w.frame} aria-live="polite">
          <b>Förslag · båda sidor</b>
          {preview.lines.map((line) => (
            <small key={line}>{line}</small>
          ))}
          {preview.errors.map((msg) => (
            <div key={msg} className={w.error}>
              {msg}
            </div>
          ))}
          {!preview.errors.length && (
            <>
              <small>
                {preview.lines.length
                  ? 'Hålens läge och diameter stämmer med mallen. Kontrollera passformen på papper.'
                  : 'Spara passpunkterna och lägg till motiv när du är redo.'}
              </small>
              <button
                className={c.primary}
                onClick={() => {
                  if (
                    change(
                      preview.next,
                      preview.next.layers.length > p.layers.length ? preview.next.layers.at(-1)?.id : id,
                    )
                  )
                    show(undefined);
                }}
              >
                Använd förslaget
              </button>
            </>
          )}
          <button className={c.link} onClick={() => show(undefined)}>
            Avbryt förslaget
          </button>
        </section>
      )}
      {p.panels && (
        <button className={c.link} onClick={() => change({ ...p, panels: undefined }, id)}>
          Ta bort uppdelning och fria områden
        </button>
      )}
    </div>
  );
}
