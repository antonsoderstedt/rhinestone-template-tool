'use client';
import { useState } from 'react';
import { Focus, ScanLine } from 'lucide-react';
import Viewer from './Viewer';
import PatternPreview from '../pattern/PatternPreview';
import { nice, type Project } from '../project';
import { dotBounds } from '../scene';
import { previewSpacing, type previewRepeat } from './model';
import { Size } from './Editors';
import c from '../Studio.module.css';
import s from './Repeat.module.css';

type Review = ReturnType<typeof previewRepeat>;
export function Proof({
  review,
  index,
  choose,
}: {
  review: Review;
  index: number;
  choose: (k: number) => void;
}) {
  const { p, scene, ids, product } = review;
  const r = review.layer.repeat!;
  const { dots, seams, skipped, minimumGap, histogram, outline, bad } = product;
  const count = scene.dots.filter((d) => ids.includes(d.owner)).length;
  const [inspect, setInspect] = useState(false);
  const board = r.mode === 'board',
    close = (board ? !inspect : inspect) || !!bad.length;
  const b = dotBounds(dots);
  return (
    <div className={c.stackSm}>
      {close ? (
        <Viewer
          dots={dots}
          active={board ? index : undefined}
          choose={board ? choose : undefined}
          outline={outline}
          bad={bad}
        />
      ) : (
        <PatternPreview p={p} scene={scene} ids={ids} count={count} />
      )}
      <div className={c.between}>
        <b>
          {nice(b.w)} × {nice(b.h)} mm · {nice(dots.length, 0)} stenar
        </b>
        {!bad.length && (
          <button className={c.link} onClick={() => setInspect(!inspect)}>
            {close ? (
              <>
                <Focus size={14} />
                Placering
              </>
            ) : (
              <>
                <ScanLine size={14} />
                {board ? 'Välj plats' : 'Granska'}
              </>
            )}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {bad.length > 0 ? (
          <p className={s.alert}>
            Orange visar för täta stenar.{' '}
            {seams.length > 0 &&
              'Kontrollera skarven mellan ' +
                seams
                  .slice(0, 4)
                  .map(([i, j]) => i + 1 + ' och ' + (j + 1))
                  .join(', ') +
                '.'}
          </p>
        ) : minimumGap != null && dots.length > 1 ? (
          <p>
            Minsta kantavstånd {nice(minimumGap, 2)} mm{r.mode === 'copies' ? ' · skarvarna är fria' : ''}
          </p>
        ) : null}
        {r.mode === 'copies' && (
          <p>
            {product.anchors.length - r.detached.length} länkade kopior
            {r.detached.length ? ' · ' + r.detached.length + ' frigjorda platser' : ''}
          </p>
        )}
        {r.mode === 'scatter' && (
          <p>
            {dots.length} av {r.count} ryms.{' '}
            {histogram
              .map((n, i) => r.mix[i].ss + ' × ' + n + ' (' + nice((n / dots.length) * 100) + ' %)')
              .join(' · ')}
          </p>
        )}
        {r.mode === 'row' && skipped > 0 && (
          <p>{skipped} för täta lägen vid böjar, täta rader eller korsningar har hoppats över.</p>
        )}
        {count !== dots.length && <p>På plagget visas {nice(count, 0)} stenar med spegling och skydd.</p>}
      </div>
    </div>
  );
}
export type Change = (p: Project, id?: string) => boolean | undefined;
export function Spacing({ p, id, change }: { p: Project; id: string; change: Change }) {
  const [open, show] = useState(false);
  const [ss, size] = useState('SS10');
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary>Byt storlek och jämför avstånd</summary>
      {open && (
        <div className={c.stackSm}>
          <Size label="Ny storlek för hela lagret" ss={ss} set={size} />
          <Compare key={ss} p={p} id={id} ss={ss} change={change} />
        </div>
      )}
    </details>
  );
}
function Compare({ p, id, ss, change }: { p: Project; id: string; ss: string; change: Change }) {
  const [after, show] = useState(false);
  const [approved, approve] = useState<Project>();
  let review;
  try {
    review = previewSpacing(p, id, ss);
  } catch (err) {
    return <p role="alert">{String((err as Error).message)}</p>;
  }
  const { before, after: result, original, bad, proposed, blocked, maxMove } = review;
  const frame = dotBounds([...original, ...proposed]);
  const b = after ? result : before;
  return (
    <>
      <div className={c.segments}>
        <button aria-pressed={!after} onClick={() => show(false)}>
          Före
        </button>
        <button aria-pressed={after} onClick={() => show(true)}>
          Förslag
        </button>
      </div>
      <Viewer dots={after ? proposed : original} box={frame} bad={after ? [] : bad} />
      <b>
        {nice(b.w)} × {nice(b.h)} mm · {original.length} stenar
      </b>
      <p>
        {bad.length
          ? bad.length +
            ' stenar blir för täta med ' +
            ss +
            '. Orange visar vilka. Förslaget flyttar centrum högst ' +
            nice(maxMove, 2) +
            ' mm.'
          : 'Alla centrum kan ligga kvar med ' + ss + '.'}
      </p>
      {blocked ? (
        <p className={s.alert} role="alert">
          {blocked}
        </p>
      ) : (
        <>
          <label className={c.check}>
            <input
              type="checkbox"
              checked={approved === p}
              onChange={(e) => approve(e.target.checked ? p : undefined)}
            />
            Jag godkänner förslaget som en ny kopia. Originalet döljs.
          </label>
          <button className={c.primary} disabled={approved !== p} onClick={() => change(review.p, review.id)}>
            Använd {ss} på en kopia
          </button>
        </>
      )}
    </>
  );
}
