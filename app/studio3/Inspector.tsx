'use client';
import { paint } from './alphabets/paint';
import { useMemo, useState } from 'react';
import { outlineSizes } from './registration/data';
import PatternEditor from './pattern/PatternEditor';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Gem,
  Lock,
  LockOpen,
  Trash2,
  Type,
} from 'lucide-react';
import { placementStats } from '@/src/lib/rhinestone-engine/studio3';
import { cleanRecipe, decor, styles, wings, fills as recipeFills, signs } from '../../studio2/atelierRecipes';
import {
  alter,
  arabicFont,
  clamp,
  crystal,
  fills,
  holes,
  isArabic,
  nice,
  resize,
  swatches,
  brushes,
  type Layer,
  type Project,
} from './project';
import { ground } from './preview/ground';
import Protection from './preview/Protection';
import { describePoints, outlineVinyl, path, type Entry, type Scene } from './scene';
import { useJob } from './jobs';
import { defaultTextSpacing, makeText } from './lettering';
import { FontPicker, LetterPreview } from './lettering/Samples';
import { GuideControl, type Guide } from './lettering/Guide';
import { movable } from './layout/arrange';
import type { LayerSelection } from './layout/layerSelection';
import { LayerTabs, MultiProperties, swatchName } from './layout/LayerTabs';
import c from './Studio.module.css';
import panel from './layout/LayerTabs.module.css';

export function NumberBox({
  value,
  label,
  min = 0,
  max = 1200,
  step = 0.1,
  onChange,
}: {
  value: number;
  label: string;
  min?: number;
  max?: number;
  step?: number;
  onChange: (n: number) => void;
}) {
  return (
    <label className={c.input}>
      {label}
      <input
        key={value}
        type="number"
        step={step}
        min={min}
        max={max}
        defaultValue={+value.toFixed(2)}
        onBlur={(e) => {
          const input = e.currentTarget,
            v = Number(input.value);
          const n =
            input.value && Number.isFinite(v) ? clamp(step === 1 ? Math.round(v) : v, min, max) : value;
          input.value = String(+n.toFixed(2));
          if (Math.abs(n - value) > 0.005) onChange(n);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            e.currentTarget.value = String(value);
            e.currentTarget.blur();
          }
        }}
      />
    </label>
  );
}
export function Options({
  value,
  values,
  label,
  onChange,
}: {
  value: string;
  values: Record<string, string>;
  label: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className={c.input}>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(values).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Palette({
  value,
  set,
  label = 'Färg',
  options = swatches,
}: {
  value: string;
  set: (color: string) => void;
  label?: string;
  options?: string[];
}) {
  return (
    <div className={c.stackSm}>
      <b>{label}</b>
      <div className={c.palette}>
        {options.map((col, i) => (
          <button
            key={col}
            type="button"
            aria-label={
              label +
              ' ' +
              (options === swatches ? swatchName(col) : col)
            }
            aria-pressed={value === col}
            style={{ background: col }}
            onClick={() => set(col)}
          >
            {col === value && <Check size={13} color={i === 2 || i === 7 ? 'white' : '#171628'} />}
          </button>
        ))}
        <label title="Egen färg">
          <input
            aria-label={'Egen ' + label.toLowerCase()}
            type="color"
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      </div>
    </div>
  );
}

export function TextForm({
  initial, draft, remember,
  done,
  project,
}: {
  initial?: Layer;
  draft?: string;
  remember?: (text: string) => void;
  project: Project;
  done: (l: Layer, onPath?: boolean, guideId?: string, source?: Layer) => void;
}) {
  const [word, setWord] = useState(initial?.text ?? draft ?? '');
  const [font, setFont] = useState(
    initial?.font && initial.font !== arabicFont ? initial.font : 'archivo-black'
  );
  const arabic = isArabic(word);
  const [manualTracking, setTracking] = useState(initial?.tracking);
  const tracking = arabic ? undefined : manualTracking;
  const [curve, setCurve] = useState(initial?.curve ?? 0);
  const [material, setMaterial] = useState(initial?.material ?? 'vinyl');
  const [guide, setGuide] = useState<Guide | undefined>(() =>
    initial?.textPath ? { points: initial.textPath, rotation: initial.rotation } : undefined
  );
  const width = guide?.anchor?.width ?? initial?.width ?? 160;
  const source = guide?.anchor?.source;
  // An edit replaces the immutable layer. Its ID alone can also be reused.
  const stale = !!source && (!project.layers.includes(source) || source.side !== project.garment.side);
  const begin = useJob(
    useMemo(
      () => ({ project, word, font, curve, material, guide, tracking }),
      [project, word, font, curve, material, guide, tracking]
    )
  );
  const [pending, setPending] = useState(false),
    [error, setError] = useState('');
  const changeWord = (next: string) => {
    setWord(next);
    remember?.(next);
    setError('');
  };
  return (
    <form
      className={c.stack}
      onSubmit={async (e) => {
        e.preventDefault();
        if (stale) return;
        const current = begin();
        setError('');
        setPending(true);
        try {
          const letter = await makeText(word, width, font, curve, initial?.ss, guide, tracking);
          if (!current()) return;
          const next = {
            ...initial,
            ...letter,
            id: initial?.id ?? '',
            color: initial?.color ?? crystal,
            material,
            textPath: guide?.points,
            rotation: guide?.rotation ?? initial?.rotation ?? 0,
          };
          if (source) done(next, true, source.id, source);
          else done(next);
        } catch (error) {
          if (current()) setError((error as Error).message);
        } finally {
          setPending(false);
        }
      }}
    >
      <label className={c.input}>
        Din text
        <input
          type="text"
          dir="auto"
          placeholder="Skriv ett namn eller ett ord"
          value={word}
          onChange={(e) => changeWord(e.target.value)}
          maxLength={64}
        />
      </label>
      <div className={c.row}>
        <button type="button" className={c.link} onClick={() => changeWord('Habibi')}>
          Prova Habibi
        </button>
        <span aria-hidden>·</span>
        {!word && (
          <button className={c.link} type="button" onClick={() => changeWord('حبيبي')}>
            Prova{' '}
            <bdi lang="ar" dir="rtl">
              حبيبي
            </bdi>
          </button>
        )}
        {word && !arabic && (
          <button className={c.link} type="button" onClick={() => changeWord(word.toUpperCase())}>
            Versaler
          </button>
        )}
      </div>
      {stale ? (
        <p role="alert" className={c.warn}>
          Penseldraget har ändrats. Välj linjen igen under Ändra textbana eller ta bort textbanan.
        </p>
      ) : (
        <LetterPreview
          text={word}
          width={width}
          font={font}
          curve={curve}
          tracking={tracking}
          ss={initial?.ss ?? 'SS6'}
          guide={guide}
          material={material}
          initial={initial}
        />
      )}
      {arabic ? (
        <small>
          Tajawal Bold · arabiska från höger till vänster. Använd ett eget lager för siffror och svensk text.
        </small>
      ) : (
        <FontPicker
          word={word}
          value={font}
          set={(id) => {
            setError('');
            setFont(id);
          }}
        />
      )}
      {!arabic && (
        <label className={c.input}>
          Teckenavstånd · {nice(tracking ?? defaultTextSpacing(font))}
          <input
            type="range"
            min={-4}
            max={30}
            step={0.5}
            value={tracking ?? defaultTextSpacing(font)}
            onChange={(event) => {
              setError('');
              setTracking(+event.target.value);
            }}
          />
          <small>Ordet behåller sin bredd. Mer luft ger mindre bokstäver.</small>
        </label>
      )}
      <GuideControl
        value={guide}
        stale={stale}
        project={project}
        editing={!!initial}
        set={(g) => {
          setError('');
          setGuide(g);
          if (g) setCurve(0);
        }}
      />
      {!guide && (
        <label className={c.input}>
          Båge · {curve}°
          <input
            type="range"
            min={-60}
            max={60}
            value={curve}
            onChange={(e) => {
              setError('');
              setCurve(+e.target.value);
            }}
          />
        </label>
      )}
      <div className={c.segments}>
        <button type="button" aria-pressed={material === 'vinyl'} onClick={() => setMaterial('vinyl')}>
          Vinyl
        </button>
        <button type="button" aria-pressed={material === 'stone'} onClick={() => setMaterial('stone')}>
          Strass
        </button>
      </div>
      {error && (
        <p role="alert" className={c.warn}>
          {error}
        </p>
      )}
      <button className={c.primary} disabled={!word.trim() || pending || stale}>
        {pending ? 'Läser typsnitt…' : initial ? 'Uppdatera text' : 'Lägg till text'}
      </button>
    </form>
  );
}

type Props = LayerSelection & {
  p: Project;
  scene: Scene;
  id: string;
  select: (id: string) => void;
  change: (p: Project, id?: string) => void;
  close: () => void;
  copy: () => void;
  remove: () => void;
  review: () => void;
  openAlphabet?: () => void;
};

function LayerQuality({ entry, scene }: { entry: Entry; scene: Scene }) {
  const [open, setOpen] = useState(false);
  const measurements = useMemo(() => {
    if (!open) return null;
    const issues = entry.dots.reduce((n, d) => n + Number(scene.bad.has(d.id)), 0);
    return { ...placementStats(entry.dots), issues, rows: describePoints(entry.dots) };
  }, [open, entry.dots, scene.bad]);
  return (
    <details onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span>Mått och kvalitet</span>
        <small>
          {nice(entry.dots.length)} {entry.dots.length === 1 ? 'sten' : 'stenar'}
        </small>
        <ChevronDown size={15} />
      </summary>
      {measurements && (
        <div className={c.stackSm}>
          {measurements.issues > 0 && (
            <p className={c.warn}>{nice(measurements.issues)} st kräver kontroll på plagget.</p>
          )}
          <div className={c.between}>
            <small>Minsta avstånd mellan hål</small>
            <b>{measurements.minimumGap === null ? '–' : nice(measurements.minimumGap, 3) + ' mm'}</b>
          </div>
          <div className={c.between}>
            <small>Skärlängd för hål</small>
            <b>{nice(measurements.cutLength)} mm</b>
          </div>
          {measurements.rows.slice(0, 8).map(({ ss, color, count }) => (
            <div key={ss + color} className={c.between}>
              <span className={c.row}>
                <Gem size={15} fill={color} />
                <small>
                  {ss} · {color}
                </small>
              </span>
              <b>{nice(count)} st</b>
            </div>
          ))}
          {measurements.rows.length > 8 && (
            <small>Och {measurements.rows.length - 8} fler kombinationer.</small>
          )}
          <small>
            Gäller detta lager{entry.layer.pair ? ' med båda spegelkopiorna' : ''}. Skärlängden räknar bara
            hålens omkrets. Negativt avstånd betyder överlapp.
          </small>
        </div>
      )}
    </details>
  );
}

const stoneOptions = { SS6: 'SS6', SS10: 'SS10', SS16: 'SS16' };
function VinylContour({ p, id, change }: Pick<Props, 'p' | 'id' | 'change'>) {
  const [size, setSize] = useState('SS6');
  const [clearance, setClearance] = useState(1);
  const [error, setError] = useState('');
  function insert() {
    try {
      const result = outlineVinyl(p, id, size, clearance);
      change(result.project, result.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kunde inte skapa konturen.');
    }
  }
  return (
    <div className={c.stackSm}>
      <div className={c.cols}>
        <Options label="Kontursten" values={outlineSizes} value={size} onChange={setSize} />
        <NumberBox label="Avstånd (mm)" value={clearance} min={0.6} max={25} onChange={setClearance} />
      </div>
      {['SS8', 'SS12'].includes(size) && <p>Provskär först. SS12 har preliminärt hålmått. Kontrollera SS8 mot dina stenar.</p>}
      <button type="button" className={c.secondary} onClick={insert}>
        <Gem size={15} />
        Lägg till strasskontur
      </button>
      <small>Stenarna får ett eget lager med minst {nice(clearance, 2)} mm till vinylen.</small>
      {error && (
        <p role="alert" className={c.warn}>
          {error}
        </p>
      )}
    </div>
  );
}

export default function Inspector({
  p, scene, id, select, change, close, copy, remove, review, openAlphabet,
  selectedIds, toggleSelection, pickMany,
}: Props) {
  const layers = p.layers.filter((l) => l.side === p.garment.side);
  const ids = selectedIds?.length ? selectedIds : id ? [id] : [];
  const marked = layers.filter((item) => ids.includes(item.id));
  const selectable = layers.filter((item) => movable(p, item)).map((item) => item.id);
  const many = marked.length > 1;
  const all = selectable.length > 0 && selectable.every((key) => ids.includes(key));
  const l = layers.find((l) => l.id === id),
    e = scene.entries.find((entry) => entry.layer.id === id);
  const { zones, face } = ground(p.garment);
  const [unit, setUnit] = useState('mm');
  const [origin, setOrigin] = useState('top');
  const factor = unit === 'mm' ? 1 : 10;
  const startX = face.x + (origin === 'left' ? -face.w / 2 : origin === 'right' ? face.w / 2 : 0);
  const startY = face.y + (origin === 'center' ? 0 : -face.h / 2);
  const zone = l
    ? Object.keys(zones).find((k) => Math.hypot(l.x - zones[k][1], l.y - zones[k][2]) < 0.1)
    : undefined;
  const patch = (edits: Partial<Layer>) => change(alter(p, id, edits, selectedIds?.length !== 1));
  const rec = (edits: object) => patch({ recipe: cleanRecipe({ ...l?.recipe, ...edits }) });
  const reorder = (offset: number) => {
    if (!l) return;
    const all = [...p.layers],
      at = all.indexOf(l),
      other = all.indexOf(layers[layers.indexOf(l) + offset]);
    if (other < 0) return;
    [all[at], all[other]] = [all[other], l];
    change({ ...p, layers: all });
  };
  const list = (
    <div className={c.stackSm}>
      {layers.length > 1 && <div className={c.between}>
        {pickMany && selectable.length > 0 && (
          <button
            className={c.link}
            aria-label={all ? 'Avmarkera alla lager' : 'Markera alla tillgängliga lager'}
            onClick={() => pickMany(all ? [] : selectable)}
          >
            {all ? 'Avmarkera alla' : 'Markera alla'}
          </button>
        )}
        <div className={c.row}>
          <button
            title="Flytta upp"
            aria-label="Flytta upp"
            disabled={!l || many || l.locked || l === layers.at(-1)}
            className={c.icon}
            onClick={() => reorder(1)}
          >
            <ArrowUp />
          </button>
          <button
            title="Flytta ned"
            aria-label="Flytta ned"
            disabled={!l || many || l.locked || l === layers[0]}
            className={c.icon}
            onClick={() => reorder(-1)}
          >
            <ArrowDown />
          </button>
        </div>
      </div>}
      {layers.length === 0 && <p>Den här sidan är tom. Välj en bild, text eller form.</p>}
      <div className={c.layerList}>
        {[...layers].reverse().map((item) => {
          const a = scene.entries.find((r) => r.layer.id === item.id);
          const included = ids.includes(item.id);
          const canPick = movable(p, item);
          return (
            <div key={item.id} data-active={included} className={c.layer + ' ' + (toggleSelection ? panel.row : '')}>
              <button
                title={item.name}
                aria-pressed={included}
                onClick={(event) => {
                  if (toggleSelection && canPick && (event.shiftKey || event.metaKey || event.ctrlKey))
                    toggleSelection(item.id);
                  else select(item.id);
                }}
              >
                <span className={c.thumb}>
                  {a && (
                    <svg
                      viewBox={[
                        -a.width * 0.57,
                        -a.height * 0.57,
                        Math.max(5, a.width * 1.14),
                        Math.max(5, a.height * 1.14),
                      ].join(' ')}
                      aria-hidden
                    >
                      {a.layer.material === 'vinyl' ? (
                        <path d={path(a.rings)} fill={item.color} fillRule="evenodd" />
                      ) : (
                        a.local
                          .filter((_, i) => i % Math.max(1, Math.ceil(a.local.length / 900)) === 0)
                          .map((d, i) => (
                            <circle
                              key={i}
                              cx={d.x}
                              cy={d.y}
                              r={Math.max(d.d * 0.66, a.width / 47)}
                              fill={d.color}
                            />
                          ))
                      )}
                    </svg>
                  )}
                </span>
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {item.hidden
                      ? 'Dolt'
                      : item.material === 'vinyl'
                        ? 'Vinyl'
                        : nice(a?.dots.length ?? 0) + ' st'}
                    {item.pair ? ' · Par' : ''}
                    {item.group ? ' · Grupp ' + item.group.slice(1) : ''}
                  </small>
                </span>
                {scene.issueIds.has(item.id) && <AlertTriangle size={14} color="#c04a25" />}
              </button>
              {toggleSelection && (
                <label
                  className={panel.check}
                  title={canPick ? 'Välj flera lager · Skift-klick' : 'Flerval gäller synliga, olåsta motiv.'}
                >
                  <input
                    type="checkbox"
                    aria-label={'Markera ' + item.name + ' tillsammans med andra lager'}
                    checked={included && canPick}
                    disabled={!canPick}
                    onChange={() => toggleSelection(item.id)}
                  />
                </label>
              )}
              <button
                title={item.locked ? 'Lås upp' : 'Lås'}
                aria-label={(item.locked ? 'Lås upp ' : 'Lås ') + item.name}
                onClick={() => change(alter(p, item.id, { locked: !item.locked }))}
              >
                {item.locked ? <Lock /> : <LockOpen />}
              </button>
              <button
                title={item.hidden ? 'Visa' : 'Dölj'}
                aria-label={(item.hidden ? 'Visa ' : 'Dölj ') + item.name}
                onClick={() => change(alter(p, item.id, { hidden: !item.hidden }))}
              >
                {item.hidden ? <EyeOff /> : <Eye />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
  return (
    <aside className={c.properties + ' ' + panel.panel} aria-label="Lager och egenskaper">
      <LayerTabs p={p} scene={scene} count={layers.length} ids={ids} select={select} pickMany={pickMany} close={close}>
        {list}
      </LayerTabs>
      {scene.errors.length > 0 && (
        <button className={c.warn} onClick={review}>
          <AlertTriangle size={16} />
          {scene.errors[0]} Visa kontroll
        </button>
      )}
      {many ? (
        <MultiProperties
          key={ids.join(',')}
          p={p}
          layers={marked}
          change={change}
          copy={copy}
          remove={remove}
        />
      ) : l ? (
        <section className={c.stack} key={l.id}>
          <div className={c.between}>
            <h3>{l.name}</h3>
            <div className={c.row}>
              <button className={c.icon} title="Duplicera" aria-label="Duplicera" onClick={copy}>
                <Copy />
              </button>
              <button
                className={c.icon}
                title="Ta bort"
                aria-label="Ta bort"
                disabled={l.locked}
                onClick={remove}
              >
                <Trash2 />
              </button>
            </div>
          </div>
          {e && e.dots.length > 0 && <LayerQuality entry={e} scene={scene} />}
          {l.locked ? (
            <button className={c.secondary} onClick={() => patch({ locked: false })}>
              <Lock size={15} />
              Lås upp lagret
            </button>
          ) : (
            <>
              {l.drawing && (
                <small>Öppna Rita och välj Redigera ritning för att ändra kurvor och avstånd.</small>
              )}
              {l.pattern && !l.hidden && <PatternEditor p={p} l={l} scene={scene} change={change} />}
              {l.letterDesign && openAlphabet && <button className={c.primary} onClick={openAlphabet}>Redigera strasstext</button>}
              {l.kind === 'text' && (
                <details>
                  <summary>
                    <Type size={15} />
                    Redigera text
                    <ChevronDown size={15} />
                  </summary>
                  <TextForm
                    project={p}
                    key={[
                      l.id,
                      l.text,
                      l.font,
                      l.curve,
                      l.tracking,
                      l.material,
                      l.rotation,
                      JSON.stringify(l.textPath),
                    ].join()}
                    initial={l}
                    done={(letter) =>
                      patch({
                        name: letter.name,
                        text: letter.text,
                        rings: letter.rings,
                        font: letter.font,
                        curve: letter.curve,
                        tracking: letter.tracking,
                        textPath: letter.textPath,
                        rotation: letter.rotation,
                        material: letter.material,
                      })
                    }
                  />
                </details>
              )}
              {l.kind !== 'fabric' && (
                <>
                  <Options
                    label="Placering"
                    values={{
                      '': 'Fritt',
                      ...Object.fromEntries(Object.entries(zones).map(([k, z]) => [k, z[0]])),
                    }}
                    value={zone ?? ''}
                    onChange={(k) => {
                      if (k) patch({ x: zones[k][1], y: zones[k][2], pair: l.pair && zones[k][1] !== 0 });
                    }}
                  />
                  <div className={c.cols}>
                    <NumberBox
                      label="Bredd (mm)"
                      value={l.width}
                      min={l.recipe ? 40 : 1}
                      max={l.recipe ? 220 : 1200}
                      onChange={(n) => patch(resize(l, n))}
                    />
                    <NumberBox
                      label="Vinkel (°)"
                      min={-360}
                      max={360}
                      value={l.rotation}
                      onChange={(rotation) => patch({ rotation })}
                    />
                  </div>
                  <div className={c.between}>
                    <label className={c.check}>
                      <input
                        type="checkbox"
                        checked={l.pair}
                        onChange={() =>
                          patch({
                            pair: !l.pair,
                            x:
                              !l.pair && Math.abs(l.x - face.x) < l.width / 2
                                ? face.x - (l.width / 2 + 6)
                                : l.x,
                          })
                        }
                      />
                      Spegelpar
                    </label>
                    <button className={c.link} aria-pressed={l.flip} onClick={() => patch({ flip: !l.flip })}>
                      <FlipHorizontal2 size={15} />
                      Vänd
                    </button>
                  </div>
                  <details>
                    <summary>
                      Exakt position
                      <ChevronDown size={15} />
                    </summary>
                    <div className={c.stackSm}>
                      <Options
                        label="Mät från"
                        value={origin}
                        values={{
                          top: 'Överkant · mitten',
                          left: 'Övre vänstra hörnet',
                          right: 'Övre högra hörnet',
                          center: 'Plaggets mitt',
                        }}
                        onChange={setOrigin}
                      />
                      <div className={c.segments}>
                        {['mm', 'cm'].map((u) => (
                          <button key={u} aria-pressed={u === unit} onClick={() => setUnit(u)}>
                            {u}
                          </button>
                        ))}
                      </div>
                      <div className={c.cols}>
                        <NumberBox
                          label={
                            origin === 'left'
                              ? 'X från vänster'
                              : origin === 'right'
                                ? 'X från höger'
                                : 'X från mitten'
                          }
                          value={(l.x - startX) / factor}
                          min={-2000 / factor}
                          max={2000 / factor}
                          onChange={(x) => patch({ x: x * factor + startX })}
                        />
                        <NumberBox
                          label={origin === 'center' ? 'Y från mitten' : 'Y från toppen'}
                          value={(l.y - startY) / factor}
                          min={-2000 / factor}
                          max={2000 / factor}
                          onChange={(y) => patch({ y: y * factor + startY })}
                        />
                      </div>
                      <small>Motivets mitt i {unit}. Positivt X går åt höger och positivt Y nedåt.</small>
                    </div>
                  </details>
                </>
              )}
              {(l.kind === 'shape' || l.kind === 'text') && (
                <div className={c.segments}>
                  <button aria-pressed={l.material === 'stone'} onClick={() => patch({ material: 'stone' })}>
                    Strass
                  </button>
                  <button aria-pressed={l.material === 'vinyl'} onClick={() => patch({ material: 'vinyl' })}>
                    Vinyl
                  </button>
                </div>
              )}
              {l.material === 'vinyl' && !l.hidden && <VinylContour p={p} id={l.id} change={change} />}
              {l.recipe && (
                <>
                  <div className={c.cols}>
                    <Options
                      label="Stil"
                      values={styles}
                      value={l.recipe.style}
                      onChange={(style) => rec({ style })}
                    />
                    <Options
                      label="Dekor"
                      values={decor}
                      value={l.recipe.decoration}
                      onChange={(decoration) => rec({ decoration })}
                    />
                  </div>
                  <Options
                    label="Detaljnivå"
                    values={{ 1: 'Enkel', 2: 'Balanserad', 3: 'Detaljerad' }}
                    value={String(l.recipe.detail)}
                    onChange={(detail) => rec({ detail: Number(detail) })}
                  />
                  {l.recipe.kind === 'butterfly' && (
                    <Options
                      label="Vingar"
                      values={wings}
                      value={l.recipe.wing}
                      onChange={(wing) => rec({ wing })}
                    />
                  )}
                  {l.recipe.kind === 'zodiac' && (
                    <Options
                      label="Stjärntecken"
                      values={signs}
                      value={l.recipe.sign}
                      onChange={(sign) => rec({ sign })}
                    />
                  )}
                  <button className={c.secondary} onClick={() => patch({ seed: (l.seed % 999999) + 1 })}>
                    Ny variant av motivet
                  </button>
                </>
              )}
              {l.material === 'stone' && !l.dots && (
                <>
                  <div className={c.cols}>
                    <Options
                      label="Sten"
                      values={
                        l.recipe ? stoneOptions : Object.fromEntries(Object.keys(holes).map((ss) => [ss, ss]))
                      }
                      value={l.ss}
                      onChange={(ss) => patch({ ss })}
                    />
                    {l.recipe ? (
                      <Options
                        label="Fyllning"
                        values={recipeFills}
                        value={l.recipe.fill}
                        onChange={(fill) => rec({ fill })}
                      />
                    ) : (
                      <Options
                        label={l.kind === 'stroke' ? 'Pensel' : 'Fyllning'}
                        values={l.kind === 'stroke' ? brushes : fills}
                        value={l.style}
                        onChange={(style) => patch({ style })}
                      />
                    )}
                  </div>
                  {l.kind === 'fabric' && (
                    <Protection
                      garment={p.garment}
                      value={l.protection}
                      set={(protection) => patch({ protection })}
                    />
                  )}
                  {l.style === 'infill' && (
                    <small>
                      SS6 fyller luckorna mellan {l.ss === 'SS6' ? 'SS10' : l.ss}. Accentfärgen används för{' '}
                      {l.ss === 'SS6' ? 'SS10' : 'SS6'}.
                    </small>
                  )}
                  {['rings', 'spiral', 'fadeRadial'].includes(l.style) && (
                    <div className={c.stackSm}>
                      <small>
                        {l.style === 'rings'
                          ? 'Jämna ringar från mitten. Byt fördelning för att vrida stenarna.'
                          : l.style === 'spiral'
                            ? 'En spiral inifrån och ut. Byt fördelning för att vrida starten.'
                            : 'Tätast i mitten och glesare mot kanterna.'}
                      </small>
                      <button
                        type="button"
                        className={c.secondary}
                        onClick={() => patch({ seed: (l.seed % 999999) + 1 })}
                      >
                        Ny fördelning
                      </button>
                    </div>
                  )}
                  <NumberBox
                    label={'Extra mellanrum (mm) · hål ' + nice(holes[l.ss], 2) + ' mm'}
                    value={l.extra}
                    max={50}
                    onChange={(extra) => patch({ extra })}
                  />
                </>
              )}
              <Palette
                value={l.letterDesign?.color ?? l.color}
                set={(color)=>patch(paint(l,color))}
                label={l.letterDesign ? 'Textens grundfärg' : l.dots ? 'Färga alla stenar' : l.material === 'vinyl' ? 'Vinylfärg' : 'Stenfärg'}
              />
              {l.material === 'stone' &&
                !l.dots &&
                !(l.kind === 'fabric' && l.style === 'pave') &&
                (l.recipe || ['pave', 'mixed', 'infill'].includes(l.style)) && (
                  <Palette label="Accent" value={l.accent} set={(accent) => patch({ accent })} />
                )}
              {l.material === 'stone' && !l.letterDesign && (
                <NumberBox
                  label={'Max stenar' + (l.pair ? ' per sida' : '')}
                  value={l.limit}
                  step={1}
                  min={l.recipe ? 40 : 1}
                  max={l.recipe ? 1500 : (l.dots?.length ?? 40000)}
                  onChange={(limit) => patch({ limit })}
                />
              )}
              {l.dots && !l.pattern && !l.drawing && !l.letterDesign && !l.repeat && (
                <p>
                  Fasta stenar · storleken på hålen bevaras. För en ny detaljnivå, byt storlek under Egen bild
                  före placering.
                </p>
              )}
              {e && (
                <small>
                  {nice(e.width)} × {nice(e.height)} mm{l.pair ? ' per sida' : ''}
                </small>
              )}
            </>
          )}
        </section>
      ) : (
        <p>Välj ett lager för att ändra storlek, färg eller placering.</p>
      )}
    </aside>
  );
}
