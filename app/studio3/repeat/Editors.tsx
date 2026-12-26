'use client';
import { useState } from 'react';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { defaultRepeat, type RepeatSpec } from '@/src/lib/rhinestone-engine/studio3/repeat';
import { holes, type Stone } from '../project';
import { NumberField } from '../pattern/Controls';
import Viewer from './Viewer';
import { routes } from './model';
import c from '../Studio.module.css';
import s from './Repeat.module.css';

export type Editor = { r: RepeatSpec; set: (patch: Partial<RepeatSpec>) => void };
export type Ink = Pick<Stone, 'color' | 'ss'>;
export function Size({
  label = 'Storlek',
  ss,
  set,
}: {
  label?: string;
  ss: string;
  set: (n: string) => void;
}) {
  return (
    <label className={c.input}>
      {label}
      <select value={ss} onChange={(e) => set(e.target.value)}>
        {Object.keys(holes).map((size) => (
          <option key={size}>{size}</option>
        ))}
      </select>
    </label>
  );
}
function Paint({
  color,
  label = 'Färg',
  set,
}: {
  color: string;
  label?: string;
  set: (color: string) => void;
}) {
  return (
    <label className={c.input}>
      {label}
      <input type="color" value={color} onChange={(e) => set(e.target.value)} />
    </label>
  );
}
function InkFields({ value, set }: { value: Ink; set: (v: Ink) => void }) {
  return (
    <div className={c.cols}>
      <Size ss={value.ss} set={(ss) => set({ ...value, ss })} />
      <Paint color={value.color} set={(color) => set({ ...value, color })} />
    </div>
  );
}
function Stops({ r, set, kind }: { kind: 'sizes' | 'spaces' | 'colors' } & Editor) {
  const items = r[kind];
  const label = { sizes: 'Storlek', colors: 'Färg', spaces: 'Extra avstånd (mm)' }[kind];
  let index = 0,
    gap = 0;
  items.forEach((v, i) => {
    const room = (items[i + 1]?.at ?? 101) - v.at;
    if (room > gap) {
      gap = room;
      index = i;
    }
  });
  function add() {
    const copy = [...items];
    copy.splice(index + 1, 0, { ...items[index], at: items[index].at + Math.floor(gap / 2) });
    set({ [kind]: copy });
  }
  return (
    <details>
      <summary>
        {label} · {items.length} stopp
      </summary>
      <div className={c.stackSm}>
        {items.map((item, i) => {
          const change = (patch: { at?: number; ss?: string; color?: string; gap?: number }) =>
            set({ [kind]: items.map((v, k) => (k === i ? { ...v, ...patch } : v)) });
          const name = label + ' ' + (i + 1);
          return (
            <div key={i} className={s.stop}>
              {'ss' in item ? (
                <Size label={name} ss={item.ss} set={(ss) => change({ ss })} />
              ) : 'color' in item ? (
                <Paint label={name} color={item.color} set={(color) => change({ color })} />
              ) : (
                <NumberField
                  label={'Extra ' + (i + 1) + ' (mm)'}
                  step={0.1}
                  max={50}
                  n={item.gap}
                  set={(gap) => change({ gap })}
                />
              )}
              {i === 0 ? (
                <span>Start · 0 %</span>
              ) : (
                <>
                  <label className={c.input}>
                    Från {item.at} %
                    <input
                      type="range"
                      aria-label={'Läge för ' + name}
                      min={items[i - 1].at + 1}
                      max={(items[i + 1]?.at ?? 101) - 1}
                      value={item.at}
                      onChange={(e) => change({ at: +e.target.value })}
                    />
                  </label>
                  <button
                    className={c.icon}
                    title={'Ta bort ' + name}
                    onClick={() => set({ [kind]: items.filter((_, k) => k !== i) })}
                  >
                    <Trash2 />
                  </button>
                </>
              )}
            </div>
          );
        })}
        <button className={c.secondary} disabled={items.length >= 16 || gap < 2} onClick={add}>
          <Plus size={15} /> Lägg till stopp
        </button>
      </div>
    </details>
  );
}
export function Rows({ r, set }: Editor) {
  return (
    <>
      <div className={c.cols}>
        <button
          className={c.secondary}
          onClick={() =>
            set({
              route: 'neck',
              width: 90,
              height: 62,
              begin: 0,
              end: 0,
              rows: 1,
              sizes: ['SS6', 'SS8', 'SS10', 'SS12', 'SS16'].map((ss, i) => ({ at: i * 20, ss })),
            })
          }
        >
          V · fem storlekar
        </button>
        <button
          className={c.secondary}
          onClick={() =>
            set({ route: 'line', width: 80, begin: 0, end: 0, rows: 3, startSpread: 0, endSpread: 14 })
          }
        >
          Solfjäder
        </button>
        <button
          className={c.secondary}
          onClick={() =>
            set({
              route: 'guide',
              guide: [
                { x: -30, y: -25 },
                { x: 30, y: 25 },
                { x: 30, y: -25 },
                { x: -30, y: 25 },
              ],
              rows: 1,
              begin: 0,
              end: 0,
              crossing: true,
            })
          }
        >
          Korsning
        </button>
        <button className={c.secondary} onClick={() => set({ sizes: defaultRepeat().sizes })}>
          SS6 → 10 → 6
        </button>
      </div>
      <NumberField label="Antal rader" min={1} max={16} n={r.rows} set={(rows) => set({ rows })} />
      {r.rows > 1 && (
        <div className={c.cols}>
          <NumberField
            label="Radsteg i början (mm)"
            step={0.1}
            n={r.startSpread}
            set={(startSpread) => set({ startSpread })}
          />
          <NumberField
            label="Radsteg i slutet (mm)"
            step={0.1}
            n={r.endSpread}
            set={(endSpread) => set({ endSpread })}
          />
        </div>
      )}
      {r.rows === 1 && r.route === 'guide' && (
        <label className={c.check}>
          <input type="checkbox" checked={r.crossing} onChange={(e) => set({ crossing: e.target.checked })} />
          En sten mitt i korsningen
        </label>
      )}
      <p>Flytta stoppen längs banan. Färg och storlek byts vid varje stopp. Mellanrummen ändras gradvis.</p>
      <Stops r={r} set={set} kind="sizes" />
      <Stops r={r} set={set} kind="colors" />
      <Stops r={r} set={set} kind="spaces" />
    </>
  );
}
export function PathFields({ r, set }: Editor) {
  const copies = r.mode === 'copies',
    tile = r.route === 'tile',
    ring = r.route === 'ring';
  const change = (route: RepeatSpec['route']) => {
    const shape =
      route === 'tile'
        ? { count: 3, rows: 3, width: 16, height: 16 }
        : tile
          ? { count: 7, rows: 1, width: 86, height: 30 }
          : {};
    set({
      route,
      ...shape,
      ...(copies && route === 'ring' && r.count === 7 && !r.detached.length ? { count: 8 } : {}),
      ...(route === 'neck' && copies && !tile && r.count % 2 === 0 ? { count: r.count - 1 } : {}),
    });
  };
  return (
    <>
      <label className={c.input}>
        Bana
        <select value={r.route} onChange={(e) => change(e.target.value as RepeatSpec['route'])}>
          {(Object.keys(routes) as RepeatSpec['route'][])
            .filter((k) => copies || k !== 'tile')
            .map((k) => (
              <option key={k} value={k}>
                {routes[k]}
              </option>
            ))}
        </select>
      </label>
      {r.route === 'guide' && <GuideFields r={r} set={set} />}
      {copies && (
        <div className={c.cols}>
          <NumberField
            label={tile ? 'Kolumner' : 'Antal kopior'}
            n={r.count}
            min={1}
            max={10000}
            set={(count) => set({ count })}
          />
          {tile ? (
            <NumberField label="Rader" min={1} n={r.rows} set={(rows) => set({ rows })} />
          ) : (
            <NumberField label="Vridning (°)" n={r.spin} min={-360} max={360} set={(spin) => set({ spin })} />
          )}
        </div>
      )}
      {r.route !== 'guide' && (
        <div className={c.cols}>
          <NumberField
            label={tile ? 'X-steg (mm)' : ring ? 'Diameter (mm)' : 'Bredd (mm)'}
            min={1}
            max={1200}
            n={r.width}
            step={0.1}
            set={(width) => set({ width })}
          />
          {tile || r.route === 'neck' || r.route === 'curve' ? (
            <NumberField
              label={tile ? 'Y-steg (mm)' : 'Djup (mm)'}
              min={1}
              max={1200}
              step={0.1}
              n={r.height}
              set={(height) => set({ height })}
            />
          ) : ring && copies ? (
            <NumberField label="Fas (% av steg)" n={r.phase} set={(phase) => set({ phase })} />
          ) : null}
        </div>
      )}
      {tile ? (
        <NumberField
          label="Förskjutning av varannan rad (%)"
          n={r.stagger}
          set={(stagger) => set({ stagger })}
        />
      ) : (
        <div className={c.cols}>
          <NumberField
            label="Startmån (mm)"
            max={1200}
            step={0.1}
            n={r.begin}
            set={(begin) => set({ begin })}
          />
          <NumberField label="Slutmån (mm)" max={1200} step={0.1} n={r.end} set={(end) => set({ end })} />
        </div>
      )}
      <div className={c.stackSm}>
        <label className={c.check}>
          <input type="checkbox" checked={r.reverse} onChange={(e) => set({ reverse: e.target.checked })} />
          Vänd riktning
        </label>
        {copies && (
          <>
            {!tile && (
              <label className={c.check}>
                <input
                  type="checkbox"
                  checked={r.tangent}
                  onChange={(e) => set({ tangent: e.target.checked })}
                />
                Vrid med banan
              </label>
            )}
            <label className={c.check}>
              <input type="checkbox" checked={r.mirror} onChange={(e) => set({ mirror: e.target.checked })} />
              Spegla varannan kopia
            </label>
          </>
        )}
      </div>
    </>
  );
}
export function MasterFields({ r, set }: Editor) {
  const [choice, choose] = useState(0);
  const k = Math.min(choice, r.master.length - 1);
  const current = r.master[k];
  const update = (patch: Partial<Stone>) =>
    set({ master: r.master.map((v, i) => (i === k ? { ...v, ...patch } : v)) });
  return (
    <details>
      <summary>Ändra grundformen · {r.master.length} stenar</summary>
      <div className={c.stackSm}>
        <p>Ändringen syns i alla länkade kopior. X och Y mäts från varje kopias mittpunkt.</p>
        <Viewer dots={r.master} active={k} choose={choose} />
        <NumberField
          label="Sten i grundformen"
          n={k + 1}
          min={1}
          max={r.master.length}
          set={(v) => choose(v - 1)}
        />
        <InkFields
          value={current}
          set={(v) => update({ ...v, d: v.ss === current.ss ? current.d : holes[v.ss] })}
        />
        <div className={c.cols}>
          <NumberField
            label="X (mm)"
            min={-1200}
            max={1200}
            step={0.1}
            n={current.x}
            set={(x) => update({ x })}
          />
          <NumberField
            label="Y (mm)"
            min={-1200}
            max={1200}
            step={0.1}
            n={current.y}
            set={(y) => update({ y })}
          />
        </div>
        <button
          className={c.secondary}
          disabled={r.master.length < 2}
          onClick={() => set({ master: r.master.filter((_, i) => i !== k) })}
        >
          Ta bort stenen
        </button>
      </div>
    </details>
  );
}
export function FillFields({
  r,
  set,
  index,
  choose,
  selected,
}: { index: number; choose: (i: number) => void; selected?: Ink } & Editor) {
  const board = r.mode === 'board';
  const count = board ? r.rows * r.count + (r.layout === 'infill' ? (r.count - 1) * (r.rows - 1) : 0) : 0;
  return (
    <>
      {board && (
        <label className={c.input}>
          Placering
          <select value={r.layout} onChange={(e) => set({ layout: e.target.value as RepeatSpec['layout'] })}>
            <option value="checker">Schack · förskjut varannan rad</option>
            <option value="alternate">Byt varannan sten i följd</option>
            <option value="infill">Fyll luckorna mellan stora stenar</option>
          </select>
        </label>
      )}
      <div className={c.cols}>
        <NumberField
          label={board ? 'Kolumner' : 'Önskat antal'}
          n={r.count}
          min={1}
          max={10000}
          set={(count) => set({ count })}
        />
        {board ? (
          <NumberField label="Rader" min={1} n={r.rows} set={(rows) => set({ rows })} />
        ) : (
          <NumberField
            label="Extra avstånd (mm)"
            max={50}
            step={0.1}
            n={r.extra}
            set={(extra) => set({ extra })}
          />
        )}
        <NumberField
          label={board ? 'X-steg (mm)' : 'Bredd (mm)'}
          min={1}
          max={1200}
          step={0.1}
          n={r.width}
          set={(width) => set({ width })}
        />
        <NumberField
          label={board ? 'Y-steg (mm)' : 'Höjd (mm)'}
          min={1}
          max={1200}
          step={0.1}
          n={r.height}
          set={(height) => set({ height })}
        />
      </div>
      {r.mix.slice(0, board ? 2 : 3).map((item, i) => {
        const update = (patch: Partial<typeof item>) =>
          set({ mix: r.mix.map((v, k) => (k === i ? { ...v, ...patch } : v)) });
        return (
          <div key={i} className={board ? c.cols : s.mix}>
            <Size label={'Storlek ' + (i + 1)} ss={item.ss} set={(ss) => update({ ss })} />
            <Paint label={'Färg ' + (i + 1)} color={item.color} set={(color) => update({ color })} />
            {!board && (
              <NumberField
                label={'Andel ' + (i + 1) + ' (%)'}
                n={item.weight}
                set={(weight) => update({ weight })}
              />
            )}
          </div>
        );
      })}
      {board ? (
        <details open>
          <summary>Ändra en plats</summary>
          <div className={c.stackSm}>
            <p>
              Välj en sten i förhandsvisningen eller ange numret. Platserna räknas radvis, med luckorna sist.
            </p>
            <NumberField label="Platsnummer" n={index + 1} min={1} max={count} set={(v) => choose(v - 1)} />
            {selected && (
              <InkFields
                value={selected}
                set={({ color, ss }) =>
                  set({ cells: [...r.cells.filter((v) => v.index !== index), { index, ss, color }] })
                }
              />
            )}
            <button
              className={c.secondary}
              disabled={!r.cells.some((v) => v.index === index)}
              onClick={() => set({ cells: r.cells.filter((v) => v.index !== index) })}
            >
              <RotateCcw size={15} />
              Återställ platsen
            </button>
          </div>
        </details>
      ) : (
        <>
          <p>
            Andelarna ska ge 100 % tillsammans. Antalet anpassas till hur många platser som ryms med den
            största storleken.
          </p>
          <button className={c.secondary} onClick={() => set({ seed: (r.seed % 999999) + 1 })}>
            Ny fördelning
          </button>
        </>
      )}
    </>
  );
}
function GuideFields({ r, set }: Editor) {
  const [pick, choose] = useState(0);
  const points = r.guide;
  const index = Math.min(pick, points.length - 1);
  const point = points[index];
  function move(value: Partial<typeof point>) {
    set({ guide: points.map((v, i) => (i === index ? { ...v, ...value } : v)) });
  }
  function insert() {
    const next = points[index + 1] ?? { x: Math.min(3000, point.x + 10), y: point.y };
    set({
      guide: [
        ...points.slice(0, index + 1),
        { x: (point.x + next.x) / 2, y: (point.y + next.y) / 2 },
        ...points.slice(index + 1),
      ],
    });
    choose(index + 1);
  }
  return (
    <details>
      <summary>Redigera banans {points.length} punkter</summary>
      <div className={c.stackSm}>
        <p>Koordinaterna bestämmer formen. Hela banan placeras med mönstrets mittpunkt.</p>
        <NumberField
          label="Banpunkt"
          n={index + 1}
          min={1}
          max={points.length}
          set={(value) => choose(value - 1)}
        />
        <div className={c.cols}>
          <NumberField
            label="Punkt X (mm)"
            n={point.x}
            min={-3000}
            max={3000}
            step={0.1}
            set={(x) => move({ x })}
          />
          <NumberField
            label="Punkt Y (mm)"
            n={point.y}
            min={-3000}
            max={3000}
            step={0.1}
            set={(y) => move({ y })}
          />
          <button className={c.secondary} disabled={points.length >= 512} onClick={insert}>
            Infoga efter
          </button>
          <button
            className={c.secondary}
            disabled={points.length <= 2}
            onClick={() => set({ guide: points.filter((_, i) => i !== index) })}
          >
            Ta bort punkt
          </button>
        </div>
      </div>
    </details>
  );
}
