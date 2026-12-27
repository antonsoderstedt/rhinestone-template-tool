'use client';
import { useMemo, useState } from 'react';
import { Check, ChevronDown, SlidersHorizontal, Trash2 } from 'lucide-react';
import { markNames } from '../crystal/free/brief';
import type { Layer, Project } from '../project';
import type { Scene } from '../scene';
import Controls, { NumberField } from './Controls';
import { editPattern, readPattern } from './edit';
import type { Pattern } from './spec';
import PatternPreview from './PatternPreview';
import c from '../Studio.module.css';
import s from './Pattern.module.css';

type Props = { p: Project; l: Layer; scene: Scene; change: (p: Project, id?: string) => boolean | void };
function Edit({ p, l, scene, change, done }: Props & { done: () => void }) {
  const [draft, set] = useState<{ source: Layer; state: Pattern }>();
  const edited = draft?.source === l;
  const v = useMemo(() => (edited ? draft.state : readPattern(l)), [l, draft, edited]);
  function patch(change: Partial<Pattern>) {
    set({ source: l, state: { ...v, ...change } });
  }
  const preview = useMemo(() => {
    if (!edited)
      return {
        candidate: {
          p,
          scene,
          count: scene.entries.find((e) => e.layer === l)?.dots.length ?? 0,
          skipped: 0,
        },
      };
    try {
      return { candidate: editPattern(p, l.id, v) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : 'Kunde inte ändra mönstret.' };
    }
  }, [v, p, l, scene, edited]);
  const q = preview.candidate;
  return (
    <div className={c.stack}>
      <b>
        {markNames[v.part.kind]} · {l.material === 'vinyl' ? 'vinyl' : 'strass'}
      </b>
      <div className={[s.dock, s.editDock].join(' ')}>
        {q ? (
          <PatternPreview p={q.p} scene={q.scene} ids={[l.id]} count={q.count} />
        ) : (
          <small>{preview.error}</small>
        )}
        <button
          className={c.primary}
          disabled={!q || !edited}
          type="button"
          onClick={() => {
            if (q && edited && change(q.p, l.id) !== false) done();
          }}
        >
          <Check size={15} />
          Uppdatera mönster
        </button>
        <button className={c.link} type="button" onClick={done}>
          Avbryt
        </button>
      </div>
      {!!q?.skipped && <small>{q.skipped} lägen utan plats har uteslutits.</small>}
      <small>Lagret byggs om när du godkänner. Separata ändringar av enskilda stenar kan ersättas.</small>
      <Controls value={v} vinyl={l.kind === 'shape'} guide={!!v.frame.guide} set={patch} />
      {v.mask.map((point, i) => (
        <div className={c.stackSm} key={i}>
          <div className={c.between}>
            <b>Tomrum {i + 1}</b>
            <button
              type="button"
              aria-label={'Ta bort tomrum ' + (i + 1)}
              className={c.icon}
              onClick={() => patch({ mask: v.mask.filter((_, j) => j !== i) })}
            >
              <Trash2 size={14} />
            </button>
          </div>
          <div className={c.cols}>
            {(['x', 'y', 'w', 'h'] as const).map((axis) => (
              <NumberField
                key={axis}
                step={0.5}
                min={axis === 'x' || axis === 'y' ? 0 : 1}
                n={point[axis]}
                label={{ x: 'X (%)', y: 'Y (%)', w: 'Bredd (%)', h: 'Höjd (%)' }[axis]}
                set={(n) => patch({ mask: v.mask.map((m, j) => (j === i ? { ...m, [axis]: n } : m)) })}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export default function PatternEditor(props: Props & { inline?: () => void }) {
  const [open, show] = useState(false);
  if (props.inline) return <Edit {...props} done={props.inline} />;
  return (
    <details className={s.details} open={open} onToggle={(e) => show(e.currentTarget.open)}>
      <summary>
        <SlidersHorizontal size={15} />
        Redigera mönster
        <ChevronDown size={15} />
      </summary>
      {open && <Edit {...props} done={() => show(false)} />}
    </details>
  );
}
