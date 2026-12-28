import { useState } from 'react';
import { ArrowDownToLine, ArrowUpToLine, FlipHorizontal2, FlipVertical2, Group, Ungroup } from 'lucide-react';
import { NumberBox, Options } from '../Inspector';
import type { Project } from '../project';
import type { Scene } from '../scene';
import { arrange, groupMembers, movable, sizeShape, type Arrangement } from './arrange';
import { combineLabels, combineLayers, type CombineMode } from './combine';
import type { LayerSelection } from './layerSelection';
import c from '../Studio.module.css';
import styles from './LayerTabs.module.css';

type Props = LayerSelection & {
  p: Project;
  scene: Scene;
  id: string;
  change: (project: Project, id?: string) => boolean | void;
};

function combineHint(mode: CombineMode, count: number, closed: boolean) {
  if (mode === 'flatten') return 'Samlar stenarna i ett lager.';
  if (mode !== 'mask' && mode !== 'punch') return 'Välj text eller former av samma material.';
  if (count !== 2) return 'Välj två lager med strass underst.';
  if (mode === 'punch') {
    const rule = closed
      ? 'Bara stenar med hela skärhålet utanför masken blir kvar.'
      : 'Stenar för nära maskens skärhål tas bort. Öka räckvidden för mer luft.';
    return (
      rule +
      ' Vi räknar med det största provmåttet för varje stenstorlek.' +
      ' Kontrollera öppningen om du flyttar eller förstorar stenarna efteråt.'
    );
  }
  return closed
    ? 'Masken följer den övre konturen. Stenens mitt avgör om den ligger inuti.'
    : 'Stenar som skulle ligga för tätt mot det övre lagret räknas in i masken. Öka räckvidden för en bredare mask.';
}

export default function LayoutPanel({ p, scene, id, change, selectedIds, pickMany, toggleSelection }: Props) {
  const layers = p.layers.filter((l) => movable(p, l));
  const [picks, set] = useState(() => groupMembers(p, id));
  const [unit, setUnit] = useState('mm');
  const [gap, space] = useState(5);
  const [dx, x] = useState(0),
    [dy, y] = useState(0);
  const [mode, combine] = useState<CombineMode>('unite');
  const [reach, setReach] = useState(0);
  const [error, report] = useState('');
  const ids = (selectedIds ?? picks).filter((k) => layers.some((l) => l.id === k));
  const masking = mode === 'mask' || mode === 'punch';
  const [base, mask] = layers.filter((l) => ids.includes(l.id));
  const closed = mask && !mask.dots && !!scene.entries.find((e) => e.layer.id === mask.id)?.rings.length;
  const anchor = layers.find((l) => l.id === ids[0]);
  const shape =
    ids.length === 1 && anchor?.kind === 'shape' && anchor.rings && !anchor.pattern && !anchor.dots
      ? scene.entries.find((e) => e.layer === anchor)
      : undefined;
  const factor = unit === 'mm' ? 1 : 10;
  const pick = (items: string[]) => {
    report('');
    if (pickMany) pickMany(items);
    else set(items);
  };
  function run(fn: () => Project) {
    report('');
    try {
      change(fn());
    } catch (e) {
      report(e instanceof Error ? e.message : 'Kontrollera lagren.');
    }
  }
  const apply = (op: Arrangement) => run(() => arrange(p, ids, op));
  const many = ids.length >= 2;
  if (!layers.length)
    return (
      <p>Lägg till eller lås upp ett motiv på den här sidan för att ordna det. All-over följer plagget.</p>
    );
  return (
    <div className={c.stack}>
      <div className={c.stackSm}>
        <div className={c.between}>
          <strong>
            {ids.length} av {layers.length} lager
          </strong>
          <button
            className={c.link}
            onClick={() => pick(ids.length === layers.length ? [] : layers.map((l) => l.id))}
          >
            {ids.length === layers.length ? 'Avmarkera alla' : 'Markera alla'}
          </button>
        </div>
        <div className={c.arrangeList}>
          {layers.map((l) => (
            <label key={l.id} className={c.check + ' ' + styles.pick} data-active={ids.includes(l.id)}>
              <input
                type="checkbox"
                checked={ids.includes(l.id)}
                onChange={(e) => {
                  report('');
                  if (toggleSelection) toggleSelection(l.id);
                  else pick(e.target.checked ? [...ids, l.id] : ids.filter((k) => k !== l.id));
                }}
              />
              <span>
                {l.name}
                {l.pair ? ' × 2' : ''}
                {l.group ? ' · Grupp ' + l.group.slice(1) : ''}
              </span>
            </label>
          ))}
        </div>
        <small>
          {toggleSelection
            ? 'Kryssa för flera lager här eller håll Skift, ⌘ eller Ctrl när du klickar på plagget.'
            : 'Välj flera lager här. Klick på ett motiv på plagget väljer motivet och dess grupp.'}
        </small>
        {anchor && (
          <div className={c.cols}>
            <button className={c.secondary} disabled={!many} onClick={() => apply({ type: 'group' })}>
              <Group size={15} />
              Gruppera
            </button>
            <button
              className={c.secondary}
              disabled={!layers.some((l) => ids.includes(l.id) && l.group)}
              onClick={() => apply({ type: 'ungroup' })}
            >
              <Ungroup size={15} />
              Dela upp
            </button>
          </div>
        )}
        {layers.some((l) => ids.includes(l.id) && l.group) && (
          <small>Flytta gruppen genom att dra ett motiv. Låsta och dolda lager ligger kvar.</small>
        )}
        {error && (
          <p className={c.warn} role="alert">
            {error}
          </p>
        )}
        {scene.errors.length > 0 && (
          <p className={c.warn} role="status">
            {scene.errors[0]}
          </p>
        )}
      </div>
      {anchor && (
        <>
          {many && (
            <div className={c.stackSm}>
              <strong>Justera mot {anchor.name}</strong>
              {layers.some((l) => ids.includes(l.id) && l.pair) && (
                <small>För spegelpar flyttas originalet. Kopian följer med på andra sidan.</small>
              )}
              {(['x', 'y'] as const).map((axis) => (
                <div className={c.segments} key={axis}>
                  {([-1, 0, 1] as const).map((edge) => (
                    <button key={edge} onClick={() => apply({ type: 'align', axis, edge })}>
                      {
                        (axis === 'x' ? ['Vänster', 'Centrera', 'Höger'] : ['Upptill', 'Mitten', 'Nedtill'])[
                          edge + 1
                        ]
                      }
                    </button>
                  ))}
                </div>
              ))}
              {ids.length >= 3 && (
                <div className={c.cols}>
                  {(['x', 'y'] as const).map((axis) => (
                    <button key={axis} className={c.secondary} onClick={() => apply({ type: 'space', axis })}>
                      Fördela i {axis === 'x' ? 'sidled' : 'höjdled'}
                    </button>
                  ))}
                </div>
              )}
              <NumberBox
                min={0}
                max={1200 / factor}
                label={'Mellanrum (' + unit + ')'}
                value={gap / factor}
                onChange={(n) => space(n * factor)}
              />
              <div className={c.cols}>
                {(['x', 'y'] as const).map((axis) => (
                  <button
                    key={axis}
                    className={c.secondary}
                    onClick={() => apply({ type: 'space', axis, gap })}
                  >
                    {axis === 'x' ? 'Ordna i rad' : 'Ordna i kolumn'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className={c.stackSm}>
            <div className={c.between}>
              <strong>Flytta och anpassa</strong>
              <div className={c.segments}>
                {['mm', 'cm'].map((label) => (
                  <button key={label} aria-pressed={label === unit} onClick={() => setUnit(label)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {shape && (
              <div className={c.cols}>
                <NumberBox
                  label={'Bredd (' + unit + ')'}
                  value={shape.width / factor}
                  min={5 / factor}
                  max={1200 / factor}
                  onChange={(n) => run(() => sizeShape(p, anchor.id, n * factor, shape.height))}
                />
                <NumberBox
                  label={'Höjd (' + unit + ')'}
                  value={shape.height / factor}
                  min={5 / factor}
                  max={1200 / factor}
                  onChange={(n) => run(() => sizeShape(p, anchor.id, shape.width, n * factor))}
                />
              </div>
            )}
            <div className={c.cols}>
              <NumberBox
                label={'Höger (' + unit + ')'}
                value={dx / factor}
                min={-1200 / factor}
                max={1200 / factor}
                onChange={(n) => x(n * factor)}
              />
              <NumberBox
                label={'Nedåt (' + unit + ')'}
                value={dy / factor}
                min={-1200 / factor}
                max={1200 / factor}
                onChange={(n) => y(n * factor)}
              />
            </div>
            <small>Använd minus för vänster eller uppåt.</small>
            <button
              className={c.primary}
              disabled={!dx && !dy}
              onClick={() => apply({ type: 'shift', x: dx, y: dy })}
            >
              Flytta valda lager
            </button>
            <div className={c.cols}>
              <button className={c.secondary} onClick={() => apply({ type: 'mirror', axis: 'x' })}>
                <FlipHorizontal2 size={15} />
                Vänd i sidled
              </button>
              <button className={c.secondary} onClick={() => apply({ type: 'mirror', axis: 'y' })}>
                <FlipVertical2 size={15} />
                Vänd i höjdled
              </button>
              <button className={c.secondary} onClick={() => apply({ type: 'order', front: true })}>
                <ArrowUpToLine size={15} />
                Överst
              </button>
              <button className={c.secondary} onClick={() => apply({ type: 'order', front: false })}>
                <ArrowDownToLine size={15} />
                Underst
              </button>
            </div>
          </div>
          {many && (
            <div className={c.stackSm}>
              <Options
                label="Kombinera lager"
                value={mode}
                values={combineLabels}
                onChange={(v) => {
                  report('');
                  combine(v as CombineMode);
                }}
              />
              {masking && ids.length === 2 && (
                <>
                  <small>
                    Underst · {base.name}
                    <br />
                    Mask · {mask.name}
                  </small>
                  {!closed && (
                    <NumberBox label="Extra räckvidd (mm)" max={20} value={reach} onChange={setReach} />
                  )}
                </>
              )}
              <small role="status">
                {combineHint(mode, ids.length, closed)}{' '}
                {mode === 'subtract' && 'Övre lager skär bort delar av det understa. '}Originalen sparas som
                dolda lager.
              </small>
              <button
                className={c.primary}
                onClick={() => {
                  report('');
                  try {
                    const result = combineLayers(p, ids, mode, reach);
                    if (change(result.p, result.id) && !pickMany) pick([result.id]);
                  } catch (e) {
                    report(e instanceof Error ? e.message : 'Kontrollera lagren.');
                  }
                }}
              >
                {combineLabels[mode]}
              </button>
              {error && <p className={c.warn}>{error}</p>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
