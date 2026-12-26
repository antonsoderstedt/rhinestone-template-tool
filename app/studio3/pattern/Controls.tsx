'use client';
import { useState } from 'react';
import { ChevronDown, Plus, Shuffle, Trash2 } from 'lucide-react';
import type { Layout, Part } from '@/src/lib/rhinestone-engine/studio3/composition';
import { paintPaths } from '@/src/lib/rhinestone-engine/studio3/paintPaths';
import { clamp, holes, nice } from '../project';
import type { Pattern } from './spec';
import c from '../Studio.module.css';
import styles from './Pattern.module.css';

type Values = Pick<Pattern, 'part' | 'layout' | 'sizes' | 'extra' | 'fade' | 'budget' | 'seed'>;
type Props = {
  value: Values;
  set: (patch: Partial<Values>) => void;
  vinyl?: boolean;
  guide?: boolean;
  leopard?: boolean;
};
export function NumberField({
  label,
  n,
  min = 0,
  max = 100,
  step = 1,
  set,
}: {
  label: string;
  n: number;
  min?: number;
  max?: number;
  step?: number;
  set: (n: number) => void;
}) {
  const [text, write] = useState<string>();
  const shown = +n.toFixed(2);
  return (
    <label className={styles.field}>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={text ?? shown}
        onChange={(e) => {
          const v = e.currentTarget.value;
          write(v);
          if (
            v !== '' &&
            Number.isFinite(+v) &&
            +v >= min &&
            +v <= max &&
            (step !== 1 || Number.isInteger(+v))
          )
            set(+v);
        }}
        onBlur={(e) => {
          const raw = e.currentTarget.value;
          if (raw !== '' && Number.isFinite(+raw)) {
            const value = clamp(step === 1 ? Math.round(+raw) : +raw, min, max);
            if (Math.abs(n - value) > 0.005) set(value);
          }
          write(undefined);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

function Nodes({ part, edit }: { part: Part; edit: (p: Partial<Part>) => void }) {
  const points = part.points!;
  const [selected, select] = useState(0);
  const active = Math.min(points.length - 1, selected);
  const update = (index: number, x: number, y: number) => {
    const result = [...points];
    result[index] = [clamp(Math.round(x), 0, 100), clamp(Math.round(y), 0, 100)];
    edit({ points: result });
  };
  const outline = paintPaths(part, () => 0);
  const vertices = (outline.lines[0] ?? outline.rings[0])
    .map((p) => [50 + p.x * 50, 50 + p.y * 50].join(','))
    .join(' ');
  return (
    <div className={c.stackSm}>
      <b>Dra i kurvans punkter</b>
      <svg className={styles.controls} viewBox="-9 -9 118 118">
        <polyline
          points={points.map((p) => p.join(',')).join(' ')}
          fill="none"
          stroke="#adabd0"
          strokeDasharray="3 3"
        />
        <polyline points={vertices} fill="none" stroke="#5643c9" strokeWidth={1.5} />
        {points.map(([x, y], i) => (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={active === i ? 5 : 3.5}
            tabIndex={0}
            aria-label={'Kontrollpunkt ' + (i + 1)}
            onFocus={() => select(i)}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              select(i);
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const m = e.currentTarget.ownerSVGElement?.getScreenCTM();
              if (!m) return;
              const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
              update(i, p.x, p.y);
            }}
            onKeyDown={(e) => {
              if (!e.key.startsWith('Arrow')) return;
              e.preventDefault();
              e.stopPropagation();
              update(
                i,
                x + Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft'),
                y + Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
              );
            }}
          />
        ))}
      </svg>
      <div className={c.cols}>
        <button
          type="button"
          className={c.secondary}
          disabled={points.length >= 12}
          onClick={() => {
            const next = [...points],
              i = part.kind === 'path' ? Math.min(active, points.length - 2) : active;
            const [x, y] = points[i],
              [a, b] = points[(i + 1) % points.length];
            next.splice(i + 1, 0, [(x + a) / 2, (y + b) / 2]);
            edit({ points: next });
            select(i + 1);
          }}
        >
          <Plus size={14} />
          Punkt
        </button>
        <button
          type="button"
          className={c.secondary}
          disabled={points.length <= (part.kind === 'path' ? 2 : 3)}
          onClick={() => edit({ points: points.filter((_, i) => i !== active) })}
        >
          <Trash2 size={14} />
          Ta bort
        </button>
      </div>
      <small>Markera en punkt och flytta med piltangenterna.</small>
    </div>
  );
}

const labels: Partial<Record<Part['kind'], string>> = {
  radial: 'Antal ringar',
  spiral: 'Varv',
  flow: 'Vågor',
  flower: 'Kronblad',
  polygon: 'Hörn',
  star: 'Spetsar',
  leaf: 'Bladnerver',
};
export default function Controls({ value: v, set, vinyl, guide, leopard }: Props) {
  const { part: p, layout } = v;
  const rings = p.kind === 'radial';
  const line = ['flow', 'path'].includes(p.kind);
  const scattering = p.kind === 'scatter';
  const closed = !line && !['field', 'spiral', 'scatter'].includes(p.kind);
  const turns = labels[p.kind];
  const change = (patch: Partial<Part>) => set({ part: { ...p, ...patch } });
  const adjust = (patch: Layout) => set({ layout: { ...layout, ...patch } });
  const ringStep = layout?.ringStep;
  const physical = p.kind === 'radial' && !!ringStep;
  const gapStep = Math.max(6, ...v.sizes.map((ss) => holes[ss] + v.extra + 1));
  return (
    <>
      {p.points && !leopard && <Nodes part={p} edit={change} />}
      {!leopard && (
        <div className={c.cols}>
          {turns && (
            <NumberField
              label={turns}
              n={p.turns}
              min={p.kind === 'star' || p.kind === 'polygon' ? 3 : 1}
              max={12}
              set={(turns) => change({ turns })}
            />
          )}
          <NumberField label="Upprepningar" n={p.count} min={1} max={12} set={(count) => change({ count })} />
        </div>
      )}
      {rings && (
        <>
          <label className={c.check}>
            <input
              type="checkbox"
              checked={physical}
              onChange={(e) =>
                set({ layout: e.target.checked ? { ringStep: gapStep, centreStone: true } : undefined })
              }
            />
            Exakt ringavstånd
          </label>
          {physical && (
            <>
              <NumberField
                label="Mellan ringarnas mittlinjer (mm)"
                n={ringStep}
                min={1.5}
                max={120}
                step={0.1}
                set={(ringStep) => adjust({ ringStep })}
              />
              {!vinyl && (
                <label className={c.check}>
                  <input
                    type="checkbox"
                    checked={!!layout?.centreStone}
                    onChange={(e) => adjust({ centreStone: e.target.checked })}
                  />
                  Sten i mitten
                </label>
              )}
              <small>
                Yttersta raden har en radie på {nice(ringStep * p.turns)} mm. Flytta centrum under Form och
                läge.
              </small>
            </>
          )}
        </>
      )}
      {line && (
        <>
          <div className={c.cols}>
            <NumberField
              label="Antal rader"
              min={1}
              max={8}
              n={
                layout?.rows ??
                (p.fill === 'double' || (p.kind === 'flow' && !guide && p.fill === 'outline')
                  ? 2
                  : p.fill === 'solid'
                    ? 3
                    : 1)
              }
              set={(rows) => adjust({ rows, rowStep: layout?.rowStep ?? gapStep })}
            />
            <NumberField
              label="Radavstånd (mm)"
              min={1.5}
              max={120}
              step={0.1}
              n={layout?.rowStep ?? gapStep}
              set={(rowStep) => adjust({ rows: layout?.rows ?? 2, rowStep })}
            />
          </div>
          {guide && p.kind === 'flow' && (
            <NumberField
              label="Våghöjd från sömmen (mm)"
              n={layout?.wave ?? 0}
              step={0.5}
              max={200}
              set={(wave) => adjust({ wave, rows: layout?.rows ?? 1 })}
            />
          )}
        </>
      )}
      {!vinyl && ((closed && !physical) || p.kind === 'spiral' || scattering) && (
        <label className={c.input}>
          {scattering ? 'Spridning' : 'Fyllning'}
          <select value={p.fill} onChange={(e) => change({ fill: e.target.value as Part['fill'] })}>
            <option value="outline">
              {scattering ? 'Luftig' : p.kind === 'spiral' ? 'Enkel' : 'Kontur'}
            </option>
            <option value="double">
              {scattering ? 'Mellan' : p.kind === 'spiral' ? 'Dubbel' : 'Dubbel kontur'}
            </option>
            {p.kind !== 'spiral' && <option value="solid">{scattering ? 'Tät' : 'Fylld'}</option>}
          </select>
        </label>
      )}
      {!leopard && (
        <details className={styles.details}>
          <summary>
            Form och läge
            <ChevronDown size={15} />
          </summary>
          <small>Procent av den valda ytan. 50 % placerar mitten på respektive axel.</small>
          <div className={c.cols}>
            <NumberField label="Centrum X (%)" n={p.x} step={0.5} set={(x) => change({ x })} />
            <NumberField label="Centrum Y (%)" n={p.y} step={0.5} set={(y) => change({ y })} />
            {!physical && (
              <>
                <NumberField
                  label={p.kind === 'flow' ? 'Vågbredd (%)' : 'Bredd (%)'}
                  min={1}
                  n={p.w}
                  step={0.5}
                  set={(w) => change({ w })}
                />
                <NumberField label="Höjd (%)" min={1} n={p.h} step={0.5} set={(h) => change({ h })} />
              </>
            )}
            <NumberField
              label="Lutning (°)"
              min={-180}
              max={180}
              step={0.5}
              n={p.tilt}
              set={(tilt) => change({ tilt })}
            />
          </div>
        </details>
      )}
      {!vinyl && (
        <>
          <div className={c.stackSm}>
            <b>Stenstorlekar · välj en eller flera</b>
            <div className={styles.sizes}>
              {Object.keys(holes).map((ss) => {
                const chosen = v.sizes.includes(ss);
                return (
                  <button
                    type="button"
                    key={ss}
                    aria-pressed={chosen}
                    onClick={() =>
                      set({
                        sizes:
                          chosen && v.sizes.length > 1
                            ? v.sizes.filter((n) => n !== ss)
                            : chosen
                              ? v.sizes
                              : [...v.sizes, ss],
                      })
                    }
                  >
                    {ss}
                  </button>
                );
              })}
            </div>
          </div>
          <div className={c.cols}>
            <NumberField
              label="Extra luft (mm)"
              min={0}
              max={50}
              step={0.1}
              n={v.extra}
              set={(extra) => set({ extra })}
            />
            <NumberField
              label="Max stenar"
              min={1}
              max={12000}
              n={v.budget}
              set={(budget) => set({ budget })}
            />
          </div>
          <label className={c.input}>
            Toning
            <select value={v.fade} onChange={(e) => set({ fade: e.target.value as Values['fade'] })}>
              <option value="none">Jämn täthet</option>
              <option value="up">Glesare uppåt</option>
              <option value="down">Glesare nedåt</option>
              <option value="radial">Glesare mot kanterna</option>
            </select>
          </label>
        </>
      )}
      <button className={c.secondary} type="button" onClick={() => set({ seed: (v.seed + 4691) >>> 0 })}>
        <Shuffle size={15} />
        Ny fördelning
      </button>
    </>
  );
}
