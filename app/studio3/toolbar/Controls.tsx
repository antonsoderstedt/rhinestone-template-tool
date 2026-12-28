import { useState } from 'react';
import { Check, Link2, Unlink, MoveHorizontal, MoveVertical } from 'lucide-react';
import { fills as recipeFills } from '../../../studio2/atelierRecipes';
import { FamilyPicker } from '../alphabets/FamilyPicker';
import { defaultGroup, groups, matchFace, querySize } from '../alphabets/categories';
import { Sample } from '../alphabets/Sample';
import cards from '../alphabets/SourcePicker.module.css';
import { defaultTracking, editLetters } from '../alphabets/build';
import { sizes, sources, type LetterDesign } from '../alphabets/data';
import { sportExtra, withSportExtra } from '../alphabets/families';
import { FamilyGallery, VariantSelect, useFamilies } from '../lettering/FamilyGallery';
import { defaultTextSpacing } from '../lettering';
import { combineLabels, type CombineMode } from '../layout/combine';
import type { Arrangement } from '../layout/arrange';
import { nice, brushes, fills, holes, swatches, clamp, type Layer } from '../project';
import type { Scene } from '../scene';
import { layerDesign, stoneChoices, type Edit } from './edits';
import c from '../Studio.module.css';
import s from './Toolbar.module.css';

export function Slider({
  label,
  value,
  min,
  max,
  step = 0.1,
  unit = '',
  set,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  set: (n: number) => void;
}) {
  const [typing, write] = useState<string>();
  return (
    <div className={s.slider}>
      <span>{label}</span>
      <label>
        <input
          type="number"
          aria-label={label + ' · värde'}
          min={min}
          max={max}
          step={step}
          value={typing ?? +value.toFixed(2)}
          onChange={(e) => {
            write(e.currentTarget.value);
            const n = e.currentTarget.valueAsNumber;
            if (Number.isFinite(n) && n >= min && n <= max) set(n);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          onBlur={(e) => {
            write(undefined);
            const raw = e.currentTarget.valueAsNumber;
            if (!Number.isFinite(raw) || typing === undefined) return;
            const n = clamp(+(Math.round(raw / step) * step).toFixed(2), min, max);
            if (n !== value) set(n);
          }}
        />
        {unit}
      </label>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => {
          write(undefined);
          set(e.currentTarget.valueAsNumber);
        }}
      />
    </div>
  );
}
// Keep the range in sync when a swatch or the system colour picker changes.
function hue(value: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  const top = Math.max(r, g, b),
    diff = top - Math.min(r, g, b);
  if (!diff) return 0;
  const part = top === r ? (g - b) / diff : top === g ? 2 + (b - r) / diff : 4 + (r - g) / diff;
  return (Math.round(60 * part) + 360) % 360;
}
function spectrum(angle: number) {
  const channel = (shift: number) => {
    const part = (angle / 60 + shift) % 6;
    return Math.round(38 + 202 * clamp(Math.min(part, 4 - part), 0, 1))
      .toString(16)
      .padStart(2, '0');
  };
  return '#' + channel(2) + channel(0) + channel(4);
}
export function Colour({ value, set }: { value: string; set: (color: string) => void }) {
  return (
    <div className={s.colour}>
      <div>
        {swatches.map((col, i) => (
          <button
            key={col}
            title={col}
            aria-label={['Kristall', 'Rosa', 'Röd', 'Lila', 'Blå', 'Mint', 'Guld', 'Svart'][i]}
            aria-pressed={value === col}
            style={{ background: col }}
            onClick={() => set(col)}
          >
            {value === col && <Check size={17} color={i === 2 || i === 7 ? 'white' : '#212238'} />}
          </button>
        ))}
      </div>
      <label>
        Nyans
        <input
          type="range"
          className={s.hue}
          aria-label="Nyans"
          aria-valuetext={value}
          min={0}
          max={359}
          value={hue(value)}
          onChange={(e) => set(spectrum(e.currentTarget.valueAsNumber))}
        />
      </label>
      <label>
        <input aria-label="Välj egen färg" type="color" value={value} onChange={(e) => set(e.target.value)} />
        Egen färg <strong>{value.toUpperCase()}</strong>
      </label>
    </div>
  );
}
export function Stones({
  choices,
  value,
  set,
}: {
  choices: readonly string[];
  value: string;
  set: (ss: string) => void;
}) {
  return (
    <>
      <div className={s.stones}>
        {choices.map((ss) => (
          <button key={ss} aria-pressed={ss === value} onClick={() => set(ss)}>
            <span style={{ width: holes[ss] * 5, height: holes[ss] * 5 }} />
            {ss}
          </button>
        ))}
      </div>
      {choices.length > 1 && (
        <input
          type="range"
          aria-label="Stenstorlek"
          min={0}
          max={choices.length - 1}
          step={1}
          value={choices.indexOf(value)}
          aria-valuetext={value}
          onChange={(e) => set(choices[e.target.valueAsNumber])}
        />
      )}
      <small>
        {value} · hål {nice(holes[value], 2)} mm
        {choices.length === 1 ? ' · fast storlek i det här alfabetet' : ''}
      </small>
    </>
  );
}
function RegisteredFonts({
  design,
  pick,
}: {
  design: LetterDesign;
  pick: (patch: Partial<LetterDesign>) => void;
}) {
  const [query, search] = useState('');
  const size = querySize(query);
  const matches = sources.filter((f) => matchFace(f, query, '', size));
  return (
    <>
      <label className={c.input}>
        Fler strasstypsnitt
        <input
          type="search"
          placeholder="Namn, stil eller SS"
          value={query}
          onChange={(e) => search(e.currentTarget.value)}
        />
      </label>
      <div className={cards.catalog} role="group" aria-label="Fler strasstypsnitt">
        {matches.map((f) => {
          const ss = f.sizes.includes(size || design.ss)
            ? size || design.ss
            : f.sizes.find((k) => sizes.includes(k));
          if (!ss) return null;
          const original = f.id.startsWith('original:');
          return (
            <button
              type="button"
              key={f.id}
              className={cards.face}
              aria-pressed={design.mode === 'registered' && design.source === f.id && design.ss === ss}
              onClick={() => {
                const variant = { ...design, mode: 'registered' as const, source: f.id, ss, factor: 1 };
                pick({
                  mode: 'registered',
                  source: f.id,
                  ss,
                  glyphs: [],
                  widthOverride: 0,
                  factor: 1,
                  pairs: [],
                  ...(design.mode === 'own' ? { tracking: defaultTracking(variant) } : {}),
                });
              }}
            >
              <Sample key={ss} face={f} ss={ss} word={f.sample} large={original && !!design.large} />
              <strong>{f.label}</strong>
              <span>
                {original ? f.style : groups[defaultGroup(f.id)]} · {ss}
              </span>
            </button>
          );
        })}
      </div>
      {!matches.length && (
        <small role="status">Inga träffar. Prova ett annat namn eller en annan stenstorlek.</small>
      )}
    </>
  );
}
function Fonts({ font, word, set }: { font: string; word: string; set: (id: string) => void }) {
  const { groups } = useFamilies();
  return (
    <>
      <VariantSelect groups={groups} value={font} set={set} />
      <FamilyGallery groups={groups} word={word} value={font} set={set} />
    </>
  );
}
function Choices({
  options,
  value,
  set,
}: {
  options: Record<string, string>;
  value: string;
  set: (key: string) => void;
}) {
  return (
    <div className={s.choices}>
      {Object.entries(options).map(([k, label]) => (
        <button key={k} onClick={() => set(k)} aria-pressed={k === value}>
          {label}
        </button>
      ))}
    </div>
  );
}
type Props = {
  panel: string;
  layer: Layer;
  scene: Scene;
  count: number;
  edit?: Edit;
  set: (e: Edit) => void;
};
export default function Controls({ panel, layer: l, scene, count, edit, set }: Props) {
  const [locked, link] = useState(true);
  const current = edit?.kind === 'style' || edit?.kind === 'text' ? { ...l, ...edit.patch } : l;
  const d = edit?.kind === 'letters' ? edit.design : layerDesign(l);
  const letters = (patch: Partial<LetterDesign>, bend = false) =>
    set({ kind: 'letters', design: editLetters(d!, patch), bend });
  const text = (patch: Extract<Edit, { kind: 'text' }>['patch']) =>
    set({ kind: 'text', patch: { ...(edit?.kind === 'text' ? edit.patch : {}), ...patch } });
  const style = (patch: Partial<Layer>) =>
    set({ kind: 'style', patch: { ...(edit?.kind === 'style' ? edit.patch : {}), ...patch } });
  const arrange = (action: Arrangement) => set({ kind: 'arrange', action });
  const action = edit?.kind === 'arrange' ? edit.action : undefined;
  const scale = scene.entries.find((item) => item.layer.id === l.id);
  const extra = d && sportExtra(d);
  switch (panel) {
    case 'word':
      return (
        <>
          <label className={c.input}>
            {d?.mode === 'warp' && d.paired ? 'Övre raden' : 'Text'}
            {d && d.mode !== 'warp' ? (
              <textarea
                rows={2}
                maxLength={64}
                value={d.word}
                onChange={(e) => letters({ word: e.target.value, widthOverride: 0 })}
              />
            ) : (
              <input
                maxLength={64}
                value={d?.word ?? current.text ?? ''}
                onChange={(e) =>
                  d ? letters({ word: e.target.value, widthOverride: 0 }) : text({ text: e.target.value })
                }
              />
            )}
          </label>
          {d?.mode === 'warp' && d.paired && (
            <label className={c.input}>
              Nedre raden
              <input value={d.second} onChange={(e) => letters({ second: e.target.value })} />
            </label>
          )}
        </>
      );
    case 'font':
      return d ? (
        <>
          <FamilyPicker design={d} onPick={(design) => set({ kind: 'letters', design })} />
          <RegisteredFonts design={d} pick={letters} />
        </>
      ) : (
        <Fonts font={current.font!} word={current.text!} set={(font) => text({ font })} />
      );
    case 'bend':
      return d?.mode === 'warp' ? (
        <>
          <Slider
            label="Övre kurva"
            unit="mm"
            min={-100}
            max={100}
            value={d.upper}
            set={(upper) => letters({ upper })}
          />
          <Slider
            label="Nedre kurva"
            unit="mm"
            min={-100}
            max={100}
            value={d.lower}
            set={(lower) => letters({ lower })}
          />
        </>
      ) : (
        <>
          <Slider
            label="Böjning"
            unit="°"
            min={d ? -55 : -60}
            max={d ? 55 : 60}
            step={1}
            value={d?.bend ?? current.curve ?? 0}
            set={(n) => (d ? letters({ bend: n }, true) : text({ curve: n }))}
          />
          <button className={c.secondary} onClick={() => (d ? letters({ bend: 0 }) : text({ curve: 0 }))}>
            Rak text
          </button>
        </>
      );
    case 'space':
      return d ? (
        <>
          {extra === undefined ? (
            <Slider
              label="Bokstavsavstånd"
              min={0}
              max={50}
              unit="mm"
              value={d.tracking}
              set={(tracking) => letters({ tracking, widthOverride: 0 })}
            />
          ) : (
            <>
              <Slider
                label="Extra bokstavsavstånd"
                min={0}
                max={15}
                step={0.5}
                unit="mm"
                value={extra}
                set={(n) =>
                  set({ kind: 'letters', design: withSportExtra(d, clamp(Math.round(2 * n) / 2, 0, 15)) })
                }
              />
              <Choices
                value={String(extra)}
                options={{ 0: 'Förlaga · 0 mm', 5: 'Standard · +5 mm' }}
                set={(n) => set({ kind: 'letters', design: withSportExtra(d, Number(n)) })}
              />
            </>
          )}
          {d.word.includes('\n') && (
            <Slider
              label="Radavstånd"
              min={0}
              max={100}
              unit="mm"
              value={d.lineSpacing}
              set={(lineSpacing) => letters({ lineSpacing, widthOverride: 0 })}
            />
          )}
        </>
      ) : (
        <>
          <Slider
            label="Teckenavstånd"
            min={-4}
            max={30}
            step={0.5}
            value={current.tracking ?? defaultTextSpacing(current.font!)}
            set={(tracking) => text({ tracking })}
          />
          <small>Textens bredd är låst. Bokstäverna anpassas när du ändrar avståndet.</small>
        </>
      );
    case 'size': {
      const min = l.recipe ? (l.recipe.pair ? 86 : 40) : 5,
        max = l.recipe ? 220 : 1200;
      const width = edit?.kind === 'size' ? edit.width : l.width;
      const ratio = (scale?.height || 1) / l.width;
      const height = edit?.kind === 'size' && edit.height !== undefined ? edit.height : width * ratio;
      const free = l.kind === 'shape' && l.rings && !l.pattern && !l.dots;
      return (
        <>
          <Slider
            label="Bredd"
            min={min}
            max={max}
            unit="mm"
            step={l.recipe ? 1 : 0.1}
            value={width}
            set={(n) => set({ kind: 'size', width: n, height: locked ? undefined : height })}
          />
          {free && (
            <button
              className={c.link}
              aria-pressed={locked}
              onClick={() => {
                link(!locked);
                set({ kind: 'size', width, height: locked ? height : undefined });
              }}
            >
              {locked ? <Link2 size={16} /> : <Unlink size={16} />}
              {locked ? 'Behåll proportioner' : 'Ändra fritt'}
            </button>
          )}
          {!l.recipe && (!l.dots || !locked) ? (
            <Slider
              label="Höjd"
              unit="mm"
              min={locked ? min * ratio : 5}
              max={locked ? max * ratio : 1200}
              value={height}
              set={(n) =>
                set(locked ? { kind: 'size', width: n / ratio } : { kind: 'size', width, height: n })
              }
            />
          ) : (
            <small>Proportionerna följer bredden. Stenarnas hålmått behålls.</small>
          )}
        </>
      );
    }
    case 'color':
      return (
        <>
          {(l.dots || count > 1) && (
            <small>
              {d ? 'Ändra grundfärgen. En kontrastfärg behålls.' : 'Färgen gäller hela markeringen.'}
            </small>
          )}
          <Colour
            value={edit?.kind === 'paint' ? edit.color : l.color}
            set={(color) => set({ kind: 'paint', color })}
          />
        </>
      );
    case 'stone':
      return (
        <Stones
          choices={stoneChoices(l)}
          value={d?.ss ?? current.ss}
          set={(ss) => (d ? letters({ ss, widthOverride: 0 }) : style({ ss }))}
        />
      );
    case 'gaps':
      return (
        <Slider
          label="Extra mellanrum"
          value={current.extra}
          min={0}
          max={50}
          unit="mm"
          set={(n) => style({ extra: n })}
        />
      );
    case 'material':
      return (
        <Choices
          value={current.material}
          options={{ stone: 'Strass', vinyl: 'Vinyl' }}
          set={(material) => style({ material: material as Layer['material'] })}
        />
      );
    case 'fill':
      return current.recipe ? (
        <Choices
          value={current.recipe.fill}
          options={recipeFills}
          set={(fill) =>
            style({ recipe: { ...current.recipe!, fill: fill as NonNullable<Layer['recipe']>['fill'] } })
          }
        />
      ) : (
        <Choices
          value={current.style}
          options={l.kind === 'stroke' ? brushes : fills}
          set={(v) => style({ style: v })}
        />
      );
    case 'position':
      return (
        <>
          <Slider
            label="X från mitten"
            min={-1000}
            max={1000}
            unit="mm"
            value={current.x - scene.face.x}
            set={(x) => style({ x: x + scene.face.x })}
          />
          <Slider
            label="Y från överkanten"
            min={-1000}
            max={2000}
            unit="mm"
            value={current.y - scene.face.y + scene.face.h / 2}
            set={(y) => style({ y: y + scene.face.y - scene.face.h / 2 })}
          />
          <button className={c.secondary} onClick={() => style({ x: scene.face.x, y: scene.face.y })}>
            Centrera på plagget
          </button>
        </>
      );
    case 'rotate':
      return (
        <>
          <Slider
            label="Vinkel"
            unit="°"
            min={-360}
            max={360}
            step={1}
            value={current.rotation}
            set={(rotation) => style({ rotation })}
          />
          <Choices
            options={{ '-90': '−90°', 0: '0°', 90: '90°', 180: '180°' }}
            value={String(current.rotation)}
            set={(v) => style({ rotation: Number(v) })}
          />
        </>
      );
    case 'flip':
      return (
        <div className={s.choices}>
          {(['x', 'y'] as const).map((axis) => (
            <button
              key={axis}
              aria-pressed={action?.type === 'mirror' && action.axis === axis}
              onClick={() => arrange({ type: 'mirror', axis })}
            >
              {axis === 'x' ? (
                <>
                  <MoveHorizontal size={17} />
                  Vågrätt
                </>
              ) : (
                <>
                  <MoveVertical size={17} />
                  Lodrätt
                </>
              )}
            </button>
          ))}
        </div>
      );
    case 'order':
      return (
        <Choices
          options={{ front: 'Längst fram', back: 'Längst bak' }}
          value={action?.type === 'order' ? (action.front ? 'front' : 'back') : ''}
          set={(v) => arrange({ type: 'order', front: v === 'front' })}
        />
      );
    case 'align':
      return (
        <>
          <small>Utgå från {l.name}.</small>
          <div className={s.choices}>
            {[
              'Vänster',
              'Mitten i sidled',
              'Höger',
              'Överkant',
              'Mitten i höjdled',
              'Underkant',
              'Fördela i sidled',
              'Fördela i höjdled',
            ]
              .slice(0, count > 2 ? 8 : 6)
              .map((label, i) => {
                const axis = i < 3 || i === 6 ? 'x' : 'y',
                  edge = ((i % 3) - 1) as -1 | 0 | 1;
                return (
                  <button
                    key={label}
                    aria-pressed={
                      i < 6
                        ? action?.type === 'align' && action.axis === axis && action.edge === edge
                        : action?.type === 'space' && action.axis === axis
                    }
                    onClick={() => arrange(i < 6 ? { type: 'align', axis, edge } : { type: 'space', axis })}
                  >
                    {label}
                  </button>
                );
              })}
          </div>
        </>
      );
    case 'combine':
      return (
        <Choices
          options={combineLabels}
          value={edit?.kind === 'combine' ? edit.mode : ''}
          set={(mode) => set({ kind: 'combine', mode: mode as CombineMode })}
        />
      );
  }
  return null;
}
