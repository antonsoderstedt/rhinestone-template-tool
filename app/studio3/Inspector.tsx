'use client';
import { useState } from 'react';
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
  Layers,
  Lock,
  LockOpen,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { cleanRecipe, decor, styles, wings, fills as recipeFills, signs } from '../../studio2/atelierRecipes';
import {
  alter,
  clamp,
  crystal,
  fills,
  fonts,
  holes,
  nice,
  resize,
  swatches,
  brushes,
  type Layer,
  type Project,
} from './project';
import { ground } from './preview/ground';
import { path, type Scene } from './scene';
import { useJob } from './jobs';
import { makeText } from './lettering';
import c from './Studio.module.css';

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
          const n = input.value && Number.isFinite(v) ? clamp(step === 1 ? Math.round(v) : v, min, max) : value;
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
              (options === swatches
                ? ['Kristall', 'Rosa', 'Rubin', 'Ametist', 'Safir', 'Mint', 'Guld', 'Jet'][i]
                : col)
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
  initial,
  done,
  project,
}: {
  initial?: Layer;
  project: Project;
  done: (l: Layer) => void;
}) {
  const begin = useJob(project);
  const [word, setWord] = useState(initial?.text ?? '');
  const [font, setFont] = useState(initial?.font ?? 'archivo-black');
  const [curve, setCurve] = useState(initial?.curve ?? 0);
  const [material, setMaterial] = useState(initial?.material ?? 'vinyl');
  const [pending, setPending] = useState(false),
    [error, setError] = useState('');
  return (
    <form
      className={c.stack}
      onSubmit={async (e) => {
        e.preventDefault();
        const current = begin();
        setError('');
        setPending(true);
        try {
          const letter = await makeText(word, initial?.width ?? 160, font, curve, initial?.ss);
          if (!current()) return;
          done({ ...initial, ...letter, id: initial?.id ?? '', color: initial?.color ?? crystal, material });
        } catch (error) {
          setError((error as Error).message);
        } finally {
          setPending(false);
        }
      }}
    >
      <label className={c.input}>
        Din text
        <input
          type="text"
          placeholder="Skriv ett namn eller ett ord"
          value={word}
          onChange={(e) => setWord(e.target.value)}
          maxLength={64}
        />
      </label>
      <div className={c.row}>
        <button type="button" className={c.link} onClick={() => setWord('Habibi')}>
          Prova Habibi
        </button>
        <button className={c.link} type="button" onClick={() => setWord(word.toUpperCase())}>
          Versaler
        </button>
      </div>
      <Options value={font} values={fonts} label="Typsnitt" onChange={setFont} />
      <label className={c.input}>
        Båge · {curve}°
        <input type="range" min={-60} max={60} value={curve} onChange={(e) => setCurve(+e.target.value)} />
      </label>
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
      <button className={c.primary} disabled={!word.trim() || pending}>
        {pending ? 'Läser typsnitt…' : initial ? 'Uppdatera text' : 'Lägg till text'}
      </button>
    </form>
  );
}

type Props = {
  p: Project;
  scene: Scene;
  id: string;
  select: (id: string) => void;
  change: (p: Project, id?: string) => void;
  close: () => void;
  copy: () => void;
  remove: () => void;
  review: () => void;
};
export default function Inspector({ p, scene, id, select, change, close, copy, remove, review }: Props) {
  const layers = p.layers.filter((l) => l.side === p.garment.side);
  const l = layers.find((l) => l.id === id),
    e = scene.entries.find((entry) => entry.layer.id === id);
  const { zones } = ground(p.garment);
  const zone = l
    ? Object.keys(zones).find((k) => Math.hypot(l.x - zones[k][1], l.y - zones[k][2]) < 0.1)
    : undefined;
  const patch = (edits: Partial<Layer>) => change(alter(p, id, edits));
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
      <div className={c.between}>
        <h3>
          <Layers size={16} />
          Lager · {layers.length}
        </h3>
        <div className={c.row}>
          <button
            title="Flytta upp"
            aria-label="Flytta upp"
            disabled={!l || l.locked || l === layers.at(-1)}
            className={c.icon}
            onClick={() => reorder(1)}
          >
            <ArrowUp />
          </button>
          <button
            title="Flytta ned"
            aria-label="Flytta ned"
            disabled={!l || l.locked || l === layers[0]}
            className={c.icon}
            onClick={() => reorder(-1)}
          >
            <ArrowDown />
          </button>
          <button title="Stäng egenskaper" aria-label="Stäng egenskaper" className={c.closeMobile} onClick={close}>
            <X size={17} />
          </button>
        </div>
      </div>
      {layers.length === 0 && <p>Den här sidan är tom. Välj en bild, text eller form.</p>}
      <div className={c.layerList}>
        {[...layers].reverse().map((item) => {
          const a = scene.entries.find((r) => r.layer.id === item.id);
          return (
            <div key={item.id} data-active={item === l} className={c.layer}>
              <button onClick={() => select(item.id)} aria-pressed={item === l}>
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
                  </small>
                </span>
                {scene.issueIds.has(item.id) && <AlertTriangle size={14} color="#c04a25" />}
              </button>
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
    <aside className={c.properties} aria-label="Lager och egenskaper">
      {list}
      {scene.errors.length > 0 && (
        <button className={c.warn} onClick={review}>
          <AlertTriangle size={16} />
          {scene.errors[0]} Visa kontroll
        </button>
      )}
      {l ? (
        <section className={c.stack} key={l.id}>
          <div className={c.between}>
            <h3>{l.name}</h3>
            <div className={c.row}>
              <button className={c.icon} title="Duplicera" aria-label="Duplicera" onClick={copy}>
                <Copy />
              </button>
              <button className={c.icon} title="Ta bort" aria-label="Ta bort" disabled={l.locked} onClick={remove}>
                <Trash2 />
              </button>
            </div>
          </div>
          {l.locked ? (
            <button className={c.secondary} onClick={() => patch({ locked: false })}>
              <Lock size={15} />
              Lås upp lagret
            </button>
          ) : (
            <>
              {l.kind === 'text' && (
                <details>
                  <summary>
                    <Type size={15} />
                    Redigera text
                    <ChevronDown size={15} />
                  </summary>
                  <TextForm
                    project={p}
                    key={[l.text, l.font, l.curve, l.material].join()}
                    initial={l}
                    done={(letter) =>
                      patch({
                        name: letter.name,
                        text: letter.text,
                        rings: letter.rings,
                        font: letter.font,
                        curve: letter.curve,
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
                            x: !l.pair && Math.abs(l.x) < l.width / 2 ? -(l.width / 2 + 6) : l.x,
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
                    <div className={c.cols}>
                      <NumberBox
                        label="X från mitten"
                        value={l.x}
                        min={-1500}
                        max={1500}
                        onChange={(x) => patch({ x })}
                      />
                      <NumberBox
                        label="Y från toppen"
                        value={l.y}
                        min={-1500}
                        max={2000}
                        onChange={(y) => patch({ y })}
                      />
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
                      values={{ SS6: 'SS6', SS10: 'SS10', SS16: 'SS16' }}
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
                  <NumberBox
                    label={'Extra mellanrum (mm) · hål ' + nice(holes[l.ss], 2) + ' mm'}
                    value={l.extra}
                    max={50}
                    onChange={(extra) => patch({ extra })}
                  />
                </>
              )}
              <Palette
                value={l.color}
                set={(color) =>
                  patch({ color, ...(l.dots ? { dots: l.dots.map((d) => ({ ...d, color })) } : {}) })
                }
                label={l.dots ? 'Färga alla stenar' : l.material === 'vinyl' ? 'Vinylfärg' : 'Stenfärg'}
              />
              {(l.recipe || l.style === 'pave' || l.style === 'mixed') && (
                <Palette label="Accent" value={l.accent} set={(accent) => patch({ accent })} />
              )}
              {l.material === 'stone' && (
                <NumberBox
                  label={'Max stenar' + (l.pair ? ' per sida' : '')}
                  value={l.limit}
                  step={1}
                  min={l.recipe ? 40 : 1}
                  max={l.recipe ? 1500 : (l.dots?.length ?? 40000)}
                  onChange={(limit) => patch({ limit })}
                />
              )}
              {l.dots && (
                <p>
                  Fasta stenar · storleken på hålen bevaras. För en ny detaljnivå, byt storlek under Egen bild före
                  placering.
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
