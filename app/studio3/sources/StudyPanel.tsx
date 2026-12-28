import { useEffect, useState } from 'react';
import { originalFaces, originalSizes } from '@/src/lib/rhinestone-engine/studio3/originals/catalog';
import { measures, studyProject, type Study } from './study';
import type { Project } from '../project';
import { download } from '../storage';
import { Dots, mm } from '../alphabets/Preview';
import c from '../Studio.module.css';
import w from '../Workshop.module.css';

type Result = Awaited<ReturnType<typeof studyProject>>;
export default function StudyPanel({
  value,
  change,
  open,
}: {
  value: Study;
  change: (s: Study) => void;
  open: (p: Project) => void;
}) {
  const [result, show] = useState<{ input: Study; example?: Result; plain?: Result; error?: string }>();
  const patch = (s: Partial<Study>) => change({ ...value, ...s });
  useEffect(() => {
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const example = await studyProject(value);
        const plain =
          value.ring || value.raised
            ? await studyProject({ ...value, raised: false, ring: false })
            : undefined;
        if (live) show({ input: value, example, plain });
      } catch (e) {
        if (live) show({ input: value, error: e instanceof Error ? e.message : 'Kontrollera ordet.' });
      }
    }, 190);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [value]);
  const ready = result?.input === value ? result : undefined;
  const sample = ready?.example;
  function preview(data: Result, title: string) {
    const max = {
      w: Math.max(sample!.box.w, ready?.plain?.box.w ?? 0),
      h: Math.max(sample!.box.h, ready?.plain?.box.h ?? 0),
    };
    const width = Math.max(max.w, data.box.w) + 12,
      height = Math.max(max.h, data.box.h) + 12;
    return (
      <div>
        <small>
          {title} · {mm(data.box.w)} mm · {data.dots.length} stenar
        </small>
        <svg
          role="img"
          className={w.preview}
          style={{ height: 115 }}
          aria-label={title}
          viewBox={[data.box.x - width / 2, data.box.y - height / 2, width, height].join(' ')}
        >
          {[...new Set(data.dots.map((d) => d.color))].map((color) => (
            <g key={color} fill={color}>
              <Dots points={data.dots.filter((d) => d.color === color)} d={data.dots[0].d} />
            </g>
          ))}
        </svg>
      </div>
    );
  }
  return (
    <div className={w.frame}>
      <strong>Bygg ett eget textprov</strong>
      <small>Välj bokstäver, form och mått från din idé. Bara provet följer med vid delning.</small>
      <label className={c.input}>
        Provord
        <input maxLength={24} value={value.word} onChange={(e) => patch({ word: e.target.value })} />
      </label>
      <label className={c.input}>
        Bokstavsstil
        <select value={value.source} onChange={(e) => patch({ source: e.target.value })}>
          {originalFaces.map((f) => (
            <option key={f.id} value={f.id}>
              {f.label} · {f.style}
            </option>
          ))}
        </select>
      </label>
      <div className={c.cols}>
        <label className={c.input}>
          Stenstorlek
          <select value={value.ss} onChange={(e) => patch({ ss: e.target.value })}>
            {originalSizes.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className={c.input}>
          Maxbredd (mm)
          <input
            type="number"
            min="1"
            max="1000"
            placeholder="Fritt"
            value={value.limit || ''}
            onChange={(e) => patch({ limit: Number(e.target.value) })}
          />
        </label>
      </div>
      <label className={c.input}>
        Måttkälla
        <select value={value.measure} onChange={(e) => patch({ measure: e.target.value })}>
          {measures.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </label>
      {(['raised', 'ring', 'cards'] as const).map((k) => (
        <label key={k} className={c.check}>
          <input type="checkbox" checked={value[k]} onChange={(e) => patch({ [k]: e.target.checked })} />
          {
            {
              raised: 'Böj ordet · 18 % mer utrymme',
              ring: 'Lägg krans på eget lager',
              cards: 'Öppna som lösa kort i textverktyget',
            }[k]
          }
        </label>
      ))}
      {ready?.error && <span role="alert">{ready.error}</span>}
      {ready?.plain && preview(ready.plain, 'Grundform')}
      {sample && (
        <>
          {preview(sample, 'Ditt prov')}
          {sample.over ? (
            <span role="status" className={c.warn}>
              Över {value.limit} mm. Välj mindre stenar, ta bort kransen eller ändra måttet.
            </span>
          ) : (
            <>
              <button className={c.secondary} onClick={() => open(sample.project)}>
                Öppna prov som nytt projekt
              </button>
              <button
                className={c.link}
                onClick={() =>
                  download(JSON.stringify(sample.project), 'application/json', 'textprov.studio3.json')
                }
              >
                Hämta redigerbart prov utan källuppgifter
              </button>
            </>
          )}
        </>
      )}
      <small>Spara källan nedan om du vill behålla valen i teknikbiblioteket.</small>
    </div>
  );
}
