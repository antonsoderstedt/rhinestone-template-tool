'use client';
import { useState } from 'react';
import { Layers2, Spline } from 'lucide-react';
import type { Seam } from '@/src/lib/rhinestone-engine/studio3/wordSeam';
import { NumberField } from '../pattern/Controls';
import PatternPreview from '../pattern/PatternPreview';
import { ground } from '../preview/ground';
import { nice, type Point, type Project } from '../project';
import { assemble, dotBounds } from '../scene';
import { captureGuide } from '../repeat/model';
import { coloredDots, seamProposal, splitProposal, type WordInput } from './wordModel';
import c from '../Studio.module.css';
import m from './Letters.module.css';

type Props = WordInput & { change: (next: Project, id?: string) => boolean };
type Mode = 'seam' | 'split';
function path(shape: string, w: number, h: number) {
  if (shape === 'v')
    return [
      { x: -w / 2, y: -h / 2 },
      { x: 0, y: h / 2 },
      { x: w / 2, y: -h / 2 },
    ];
  if (shape === 'arc')
    return Array.from({ length: 65 }, (_, i) => {
      const t = i / 64;
      return { x: w * (t - 0.5), y: h * (4 * t * (1 - t) - 0.5) };
    });
  return [
    { x: -w / 2, y: 0 },
    { x: w / 2, y: 0 },
  ];
}
export default function WordTools(props: Props) {
  const target = props.p.layers.find((l) => l.id === props.id && l.letterDesign);
  const [mode, open] = useState<Mode | undefined>(target?.letterDesign?.seam ? 'seam' : undefined);
  return (
    <div className={c.stackSm}>
      <div className={c.cols}>
        <button
          className={c.secondary}
          aria-pressed={mode === 'seam'}
          onClick={() => open(mode === 'seam' ? undefined : 'seam')}
        >
          <Spline size={15} />
          Följ söm
        </button>
        <button
          className={c.secondary}
          aria-pressed={mode === 'split'}
          disabled={props.parts.length < 2}
          onClick={() => open(mode === 'split' ? undefined : 'split')}
        >
          <Layers2 size={15} />
          Dela ord
        </button>
      </div>
      {mode && (
        <Proposal key={mode + props.id + JSON.stringify(target?.letterDesign?.seam)} {...props} mode={mode} />
      )}
    </div>
  );
}
function Proposal(props: Props & { mode: Mode }) {
  const { p, id, parts, mode, change } = props;
  const target = p.layers.find((l) => l.id === id && l.letterDesign);
  const saved = target?.letterDesign?.seam;
  const split = mode === 'split';
  const paths = p.layers.filter(
    (l) =>
      l.side === p.garment.side &&
      !l.hidden &&
      !l.locked &&
      !l.pair &&
      !l.punch &&
      l.material === 'stone' &&
      (l.kind === 'stroke' || l.drawing),
  );
  const selected = paths.find((l) => l.id === id) ?? paths[0];
  const [shape, pick] = useState(saved ? 'saved' : (selected?.id ?? 'arc'));
  const source = paths.find((l) => l.id === shape);
  const zones = ground(p.garment).zones;
  const [zone, place] = useState(zones.kneeL ? 'kneeL' : zones.mid ? 'mid' : 'free');
  const [, x, y] = zones[zone] ?? zones.free;
  const center = target ? { x: target.x, y: target.y } : { x, y };
  const [width, resize] = useState<number>();
  const [height, bend] = useState(12);
  const [values, update] = useState<Omit<Seam, 'guide'>>({
    anchor: saved?.anchor ?? 'middle',
    start: saved?.start ?? 0,
    offset: saved?.offset ?? 0,
    tilt: saved?.tilt ?? 100,
    reverse: saved?.reverse ?? false,
  });
  function set(patch: Partial<typeof values>) {
    update({ ...values, ...patch });
  }
  const w = width ?? Math.min(1200, Math.ceil(dotBounds(coloredDots(props)).w) + 16);
  const [issue, report] = useState('');
  function proposal() {
    if (split) return { ...splitProposal(props, center), trial: undefined };
    let guide: Point[];
    if (shape === 'saved' && saved) guide = saved.guide;
    else if (source) guide = captureGuide(p, shape, assemble(p));
    else guide = path(shape, w, height);
    return seamProposal(props, { ...values, guide }, source ? { x: 0, y: 0 } : center, source?.id);
  }
  let review: ReturnType<typeof proposal> | undefined,
    problem = '';
  try {
    review = proposal();
  } catch (err) {
    problem = (err as Error).message;
  }
  const trial = review?.trial;
  const blocked = problem || review?.blocked;
  const action = split
    ? 'Lägg till ' + parts.length + ' bokstavslager'
    : target
      ? 'Uppdatera längs söm'
      : 'Lägg ordet längs söm';
  return (
    <>
      <b>{split ? 'Ett lager per bokstav' : 'Placera text längs en söm'}</b>
      {split ? (
        <span className={m.info}>
          {parts.map((g) => g.character).join(' · ')}
          <br />
          {target
            ? 'Originalordet döljs och kan tas fram i Lager. Alla centrum ligger kvar.'
            : 'Varje förekomst får egna stenar som kan flyttas och färgas separat.'}
        </span>
      ) : (
        <>
          <label className={c.input}>
            Välj söm
            <select value={shape} onChange={(e) => pick(e.target.value)}>
              {saved && <option value="saved">Sparad söm</option>}
              {paths.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
              <option value="arc">Båge</option>
              <option value="v">V-ringning</option>
              <option value="flat">Rak</option>
            </select>
          </label>
          <span className={m.info}>
            {source
              ? 'Penseldraget döljs när du godkänner placeringen.'
              : 'Rita en öppen linje eller söm i Rita för att välja en egen bana här.'}
          </span>
          {!source && shape !== 'saved' && (
            <div className={c.cols}>
              <NumberField label="Sömbredd (mm)" min={5} max={1200} n={w} step={0.1} set={resize} />
              {shape !== 'flat' && (
                <NumberField label="Sömdjup (mm)" min={-200} max={200} n={height} step={0.1} set={bend} />
              )}
            </div>
          )}
          <label className={c.input}>
            Justera längs sömmen
            <select value={values.anchor} onChange={(e) => set({ anchor: e.target.value as Seam['anchor'] })}>
              <option value="left">Från början</option>
              <option value="middle">Centrera</option>
              <option value="right">Från slutet</option>
            </select>
          </label>
          <div className={c.cols}>
            <NumberField
              label="Längs söm (mm)"
              min={-1200}
              max={1200}
              step={0.1}
              n={values.start}
              set={(start) => set({ start })}
            />
            <NumberField
              label="Från söm (mm)"
              min={-200}
              max={200}
              step={0.1}
              n={values.offset}
              set={(offset) => set({ offset })}
            />
          </div>
          <label className={c.input}>
            Följ lutningen · {nice(values.tilt)} %
            <input
              type="range"
              min={0}
              max={100}
              value={values.tilt}
              onChange={(e) => set({ tilt: +e.target.value })}
            />
          </label>
          <label className={c.check}>
            <input
              type="checkbox"
              checked={values.reverse}
              onChange={(e) => set({ reverse: e.target.checked })}
            />
            Vänd sömmens riktning
          </label>
        </>
      )}
      {!target && (split || !source) && (
        <label className={c.input}>
          Placera ordet
          <select value={zone} onChange={(e) => place(e.target.value)}>
            {Object.entries(zones).map(([k, [label]]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      )}
      {review && <PatternPreview p={review.p} scene={review.scene} ids={review.ids} count={review.count} />}
      {trial && (
        <span className={m.info}>
          Ord {nice(trial.width)} mm · utrymme {nice(trial.length)} mm
          {trial.tilt < values.tilt && (
            <>. Lutningen minskades till {nice(trial.tilt)} % för att hålla hålen isär.</>
          )}
        </span>
      )}
      {(blocked || issue) && (
        <div className={c.warn} role="alert">
          {blocked || issue}
        </div>
      )}
      <button
        className={c.primary}
        disabled={!!blocked || !review}
        onClick={() => {
          if (review && !blocked && !change(review.p, review.id))
            report('Kunde inte uppdatera projektet. Kontrollera lagren.');
        }}
      >
        {action}
      </button>
    </>
  );
}
