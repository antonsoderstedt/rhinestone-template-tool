'use client';
import { useMemo, useState } from 'react';
import {
  defaultPattern,
  flatPattern,
  beads,
  validatePattern,
  type PaperPattern,
} from '@/src/lib/rhinestone-engine/studio3/curved';
import { holes, nice, type Project } from '../project';
import { NumberBox } from '../Inspector';
import { archive } from '../export';
import { download } from '../storage';
import { tileShape, patternFiles } from './files';
import w from '../Workshop.module.css';
import c from '../Studio.module.css';

const labels = {
  heel: 'Häl',
  brim: 'Hattbrätte',
  mirror: 'Spegelbitar',
  scale: 'Fjäll',
  beads: 'Pärlmönster',
};
const message = (e: unknown) => (e instanceof Error ? e.message : 'Kontrollera måtten.');
function calculate(d: PaperPattern) {
  try {
    if (d.mode === 'heel' || d.mode === 'brim') return { plan: flatPattern(d) };
    return { map: beads(d) };
  } catch (e) {
    return { error: message(e) };
  }
}
export default function CurvedPanel({ p, change }: { p: Project; change: (p: Project) => boolean | void }) {
  const [d, set] = useState(p.curved ?? defaultPattern);
  const [error, warn] = useState('');
  const [saved, tell] = useState(false);
  const [previous, remember] = useState(p.curved ?? defaultPattern);
  const { map, plan, error: issue } = useMemo(() => calculate(d), [d]);
  const paper = d.mode === 'heel' || d.mode === 'brim';
  function patch(values: Partial<PaperPattern>) {
    const revert = !!issue && !!values.mode && values.mode !== d.mode;
    const next = { ...(revert ? previous : d), ...values };
    try {
      validatePattern(next);
      remember(next);
    } catch {
      /* Keep the last valid hidden fields. */
    }
    set(next);
    warn(revert ? 'Ofullständiga mått återställdes till senaste giltiga värden.' : '');
    tell(false);
  }
  function field(
    k: Exclude<keyof PaperPattern, 'mode' | 'colors' | 'grid' | 'ss'>,
    label: string,
    min: number,
    max: number,
  ) {
    return (
      <NumberBox
        label={label}
        min={min}
        max={max}
        value={d[k]}
        step={k === 'parts' ? 1 : 0.5}
        onChange={(n) => patch({ [k]: n })}
      />
    );
  }
  function save(trial = false) {
    try {
      const files = patternFiles(d, trial);
      download(archive(files), 'application/zip', labels[d.mode] + (trial ? '-prov' : '-montering') + '.zip');
      warn('');
    } catch (e) {
      warn(message(e));
    }
  }
  return (
    <div className={c.stack}>
      <div className={w.note}>
        Försök med plana delar i mm. Skriv ut i 100 % och mät kontrollstrecket på 50 mm. Passformen behöver
        provas på föremålet.
      </div>
      <label className={c.input}>
        Vad vill du göra?
        <select value={d.mode} onChange={(e) => patch({ mode: e.target.value as PaperPattern['mode'] })}>
          {Object.entries(labels).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      {plan && (
        <>
          <svg
            className={w.preview}
            role="img"
            aria-label="En del med två passpunkter"
            viewBox={[-8, -8, plan.w + 16, plan.h + 16].join(' ')}
          >
            <polygon
              points={plan.ring.map((pt) => pt.x + ',' + pt.y).join(' ')}
              stroke="#c3c2ed"
              strokeWidth={0.5}
              fill="#333e65"
            />
            {plan.centres.map((v, i) => (
              <circle key={i} cx={v.x} cy={v.y} r={v.d / 2} fill="white" />
            ))}
            {plan.joints.map((q, i) => (
              <path
                key={i}
                transform={'translate(' + q.x + ' ' + q.y + ')'}
                stroke="#f59ec9"
                strokeWidth={1}
                d="M-3 0H3M0 -3V3"
              />
            ))}
          </svg>
          <b>
            {d.parts} delar · {nice(plan.centres.length * d.parts, 0)} stenar
          </b>
          <small>
            Överkant {nice(plan.hi)} mm · underkant {nice(plan.lo)} mm per del.{' '}
            {plan.band
              ? 'Band med överlapp ' + nice(plan.band) + ' mm. Sista delen möter första.'
              : 'Lämna ' + d.opening + ' mm fritt vid snörningen.'}{' '}
            Rikta in lika nummer vid de rosa kryssen.
          </small>
        </>
      )}
      {d.mode === 'heel' && (
        <>
          <small>
            Mät runt skon upptill och nedtill inklusive öppningen. Mät höjden längs hälen. Delarna är plana
            trapetser.
          </small>
          <div className={c.cols}>
            {field('top', 'Övre omkrets', 30, 500)}
            {field('bottom', 'Nedre omkrets', 30, 500)}
            {field('height', 'Höjd längs ytan', 15, 300)}
            {field('opening', 'Fri snörning', 0, 485)}
          </div>
        </>
      )}
      {d.mode === 'brim' && (
        <>
          <small>Modellen utgår från en rund öppning och jämnbrett brätte.</small>
          {field('rim', 'Inre omkrets', 250, 850)}
          <div className={c.cols}>
            {field('depth', 'Brättets bredd', 10, 200)}
            {field('overlap', 'Bandöverlapp', 0, 100)}
          </div>
        </>
      )}
      {paper ? (
        <>
          <div className={c.cols}>
            {field('parts', 'Antal delar', 2, 16)}
            {field('margin', 'Fri kant', 1, 25)}
          </div>
          <label className={c.input}>
            Stenstorlek
            <select value={d.ss} onChange={(e) => patch({ ss: e.target.value })}>
              {Object.keys(holes).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        </>
      ) : (
        <>
          {map && (
            <>
              <svg
                role="img"
                className={w.preview}
                aria-label="Monteringsritning"
                viewBox={[-2, -2, map.w + 4, map.h + 4].join(' ')}
              >
                {map.tiles
                  .filter((v) => v.i >= 0)
                  .map((v, i) => (
                    <path
                      key={i}
                      d={tileShape(d.mode, d.pitch)}
                      transform={'translate(' + v.x + ' ' + v.y + ')'}
                      fill={d.colors[v.i]}
                      stroke="#151530"
                      strokeWidth=".2"
                    />
                  ))}
              </svg>
              <b>
                {nice(map.w)} × {nice(map.h)} mm · {map.counts.reduce((a, b) => a + b, 0)} delar
              </b>
            </>
          )}
          <label className={c.input}>
            Rutnät · A–D för färg, punkt för tom plats
            <textarea
              className={w.text}
              style={{ minHeight: 132, fontFamily: 'monospace' }}
              spellCheck={false}
              value={d.grid}
              onChange={(e) => patch({ grid: e.target.value.toUpperCase() })}
            />
          </label>
          {field('pitch', 'Rutstorlek (mm)', 2, 30)}
          <div className={c.cols}>
            {d.colors.map((v, i) => (
              <label key={i} className={c.input}>
                {'ABCD'[i]} · {map?.counts[i] ?? 0} st
                <input
                  type="color"
                  value={v}
                  onChange={(e) =>
                    patch({ colors: d.colors.map((color, j) => (i === j ? e.target.value : color)) })
                  }
                />
              </label>
            ))}
          </div>
          <small>
            Montera för hand enligt färgnyckeln. Överlapp och infästning behöver provas separat. Ritningen
            innehåller inga skärhål.
          </small>
        </>
      )}
      {(issue || error) && (
        <div role="alert" className={w.error}>
          {issue || error}
        </div>
      )}
      <button
        className={c.secondary}
        disabled={!!issue}
        onClick={() => {
          if (change({ ...p, curved: d })) tell(true);
        }}
      >
        Spara måtten i projektet
      </button>
      {saved && <small role="status">Sparat</small>}
      <button className={c.primary} disabled={!!issue} onClick={() => save()}>
        {paper ? 'Hämta pappersmallar' : 'Hämta monteringsritning'}
      </button>
      {paper && (
        <>
          <small>Prova gärna pappersmallen på föremålet före skärning.</small>
          <button className={c.secondary} disabled={!plan?.centres.length} onClick={() => save(true)}>
            Hämta provark för runda hål
          </button>
          {plan && !plan.centres.length && (
            <small>Öka ytan eller minska kantmarginalen för att få plats med stenar.</small>
          )}
        </>
      )}
      <small>
        Hämta filerna här. Den vanliga plaggtillverkningen och 3D-utskrift på nät är separata arbetsflöden.
      </small>
      <button className={c.link} onClick={() => patch(p.curved ?? defaultPattern)}>
        Återställ inställningarna
      </button>
    </div>
  );
}
