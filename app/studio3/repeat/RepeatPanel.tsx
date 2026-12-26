'use client';
import { useMemo, useState } from 'react';
import { Blocks, CircleDashed, Dice5, Grid2X2, Plus, RotateCcw, Unlink } from 'lucide-react';
import { defaultRepeat, repeatPattern, type RepeatSpec } from '@/src/lib/rhinestone-engine/studio3/repeat';
import { NumberField } from '../pattern/Controls';
import { ground } from '../preview/ground';
import type { Layer, Point, Project } from '../project';
import { assemble, dotBounds } from '../scene';
import {
  alignedPoint,
  type Alignment,
  captureMaster,
  detachSlot,
  modes,
  previewRepeat,
  captureGuide,
} from './model';
import { FillFields, MasterFields, PathFields, Rows } from './Editors';
import Viewer from './Viewer';
import Favorites from './Favorites';
import { Proof, Spacing, type Change } from './Proof';
import c from '../Studio.module.css';
import s from './Repeat.module.css';

type Props = { p: Project; id: string; change: Change };
type Mode = RepeatSpec['mode'];
const icons = { copies: Blocks, row: CircleDashed, board: Grid2X2, scatter: Dice5 };
const descriptions = {
  copies: 'Länka flera kopior av samma grundform. Byt bana eller redigera alla på en gång.',
  row: 'Fördela storlek, färg och avstånd längs en bana. Du kan också följa ett penseldrag.',
  board: 'Växla storlek i ett rutnät, fyll luckorna eller välj en egen sten på varje plats.',
  scatter: 'Sprid upp till tre typer av stenar. Välj hur stor del av antalet varje typ ska få.',
};
function fresh(mode: Mode): RepeatSpec {
  const base = defaultRepeat();
  if (mode === 'scatter') return { ...base, mode, count: 100, width: 96, height: 72 };
  if (mode === 'board') return { ...base, mode, count: 6, rows: 6, width: 7, height: 7 };
  if (mode === 'row') return { ...base, mode, route: 'curve', width: 100, height: 22 };
  return base;
}
function start(p: Project, layer?: Layer) {
  const zones = ground(p.garment).zones;
  const [, x, y] = zones.kneeL ?? zones.mid ?? Object.values(zones)[0];
  return {
    align: 'center' as Alignment,
    spec: layer?.repeat ?? fresh('copies'),
    origin: layer?.repeat ? { x: layer.x, y: layer.y } : { x, y },
    edit: layer?.repeat ? layer.id : undefined,
    hide: undefined as string | undefined,
  };
}
function Source({
  p,
  source,
  report,
  capture,
}: {
  p: Project;
  source?: Layer;
  report: (error: string) => void;
  capture: (master: RepeatSpec['master']) => void;
}) {
  const candidates = p.layers.filter(
    (l) =>
      !l.locked &&
      !l.hidden &&
      l.side === p.garment.side &&
      l.kind !== 'fabric' &&
      l.material === 'stone' &&
      !l.punch &&
      !l.protection &&
      !l.outlineLink,
  );
  const [ids, check] = useState(source && candidates.includes(source) ? [source.id] : []);
  if (!candidates.length) return null;
  return (
    <details>
      <summary>Skapa grundform från lager</summary>
      <div className={c.stackSm}>
        <p>Välj ett eller flera lager. Originalen ligger kvar. Från ett spegelpar används en sida.</p>
        <div className={s.list}>
          {candidates.map((l) => (
            <label key={l.id} className={c.check}>
              <input
                type="checkbox"
                checked={ids.includes(l.id)}
                onChange={(e) => check(e.target.checked ? [...ids, l.id] : ids.filter((i) => i !== l.id))}
              />
              {l.name}
            </label>
          ))}
        </div>
        <button
          className={c.secondary}
          disabled={!ids.length}
          onClick={() => {
            try {
              capture(captureMaster(p, ids));
            } catch (err) {
              report((err as Error).message);
            }
          }}
        >
          Använd valda lager
        </button>
      </div>
    </details>
  );
}
export default function RepeatPanel({ p, id, change }: Props) {
  const layer = p.layers.find((l) => l.id === id && l.side === p.garment.side);
  const zones = ground(p.garment).zones;
  const [basis, setBasis] = useState(layer);
  const [draft, update] = useState(() => start(p, layer));
  const [cell, chooseCell] = useState(0);
  const [slot, chooseSlot] = useState(0);
  const [message, report] = useState('');
  const [override, allow] = useState(false);
  const [ok, approve] = useState(false);
  function reset(next = start(p, layer)) {
    update(next);
    chooseCell(0);
    chooseSlot(0);
    report('');
    allow(false);
    approve(false);
  }
  // Undo/redo can restore the same id with another source recipe.
  if (basis !== layer) {
    setBasis(layer);
    reset();
  }
  const { spec: r, origin, edit, hide, align } = draft;
  const { review, error } = useMemo(() => {
    try {
      return { review: previewRepeat(p, r, origin, edit, hide, align) };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [p, r, origin, edit, hide, align]);
  function set(patch: Partial<RepeatSpec>) {
    const spec = { ...r, ...patch };
    // A temporary change of grid or count must never re-link a released
    // occurrence. Look up the saved vacancies until the edit is committed.
    if (edit && spec.mode === 'copies' && layer?.repeat) {
      const total = spec.count * (spec.route === 'tile' ? spec.rows : 1);
      spec.detached = layer.repeat.detached.filter((i) => i < total);
    }
    update({
      ...draft,
      spec,
      hide: patch.route && patch.route !== 'guide' ? undefined : hide,
    });
    approve(false);
    report('');
  }
  function place(origin: Point) {
    update({ ...draft, origin });
    report('');
  }
  function pin(align: Alignment) {
    const point = review ? alignedPoint(review.layer, review.product, align) : origin;
    update({ ...draft, align, origin: point });
  }
  const path = r.mode === 'copies' || r.mode === 'row';
  const released = r.detached.length > 0;
  const selectedZone = Object.keys(zones).find((k) => zones[k][1] === origin.x && zones[k][2] === origin.y);
  const current = Math.max(0, Math.min(cell, (review?.product.dots.length ?? 1) - 1));
  const reduced = r.mode === 'scatter' && !!review?.product.skipped;
  const blocked = !!(error || review?.blocked || (review?.stale && !override) || (reduced && !ok));
  const saved =
    !!edit &&
    layer?.repeat === r &&
    !!review &&
    !review.stale &&
    Math.hypot(review.layer.x - layer.x, review.layer.y - layer.y) < 1e-6;
  const available =
    layer && !layer.hidden && !layer.locked && layer.material === 'stone' && layer.kind !== 'fabric';
  const support = available && (layer.kind === 'stroke' || layer.drawing) && !layer.pair;
  const slots = review?.product.anchors.length ?? 0;
  function commit() {
    if (!review || blocked) return;
    if (!change(review.p, review.id)) report('Kunde inte uppdatera lagret. Kontrollera placeringen.');
  }
  function detach() {
    try {
      const next = detachSlot(p, id, slot);
      if (next.blocked) report(next.blocked);
      else if (!change(next.p, next.id)) report('Kunde inte frigöra kopian.');
    } catch (e) {
      report((e as Error).message);
    }
  }
  function follow() {
    try {
      const guide = captureGuide(p, id, assemble(p));
      const spec: RepeatSpec = { ...r, route: 'guide', guide, begin: 0, end: 0 };
      const { x, y } = dotBounds(repeatPattern(spec).dots);
      reset({ align: 'center', spec, origin: { x, y }, hide: id, edit: undefined });
    } catch (e) {
      report((e as Error).message);
    }
  }
  return (
    <div className={c.stack + ' ' + s.panel}>
      {available && <Spacing p={p} id={id} change={change} />}
      <Favorites
        spec={r}
        disabled={!review || !!review.product.bad.length}
        select={(spec) => reset({ ...start(p), spec, origin })}
      />
      <div className={s.modes}>
        {(Object.keys(modes) as Mode[]).map((mode) => {
          const Icon = icons[mode];
          return (
            <button
              key={mode}
              aria-pressed={r.mode === mode}
              onClick={() => {
                if (mode === r.mode) return;
                const next = start(p, layer?.repeat?.mode === mode ? layer : undefined);
                reset(mode === layer?.repeat?.mode ? next : { ...next, spec: fresh(mode), origin });
              }}
            >
              <Icon size={16} />
              {mode === 'copies' ? 'Upprepa' : modes[mode]}
            </button>
          );
        })}
      </div>
      <p>
        {edit ? <strong>Redigerar {layer?.name}. </strong> : null}
        {descriptions[r.mode]}
      </p>
      <div className={s.dock}>
        {review && <Proof review={review} index={current} choose={chooseCell} />}
        <div className={s.actions}>
          <button className={c.primary} disabled={blocked || saved} onClick={commit}>
            {edit ? (
              'Uppdatera mönstret'
            ) : (
              <>
                <Plus size={16} />
                Lägg till på plagget
              </>
            )}
          </button>
          <button className={c.icon} title="Återställ förhandsvisningen" onClick={() => reset()}>
            <RotateCcw />
          </button>
        </div>
      </div>
      {(error || review?.blocked) && (
        <p className={s.alert} role="alert">
          {error || review?.blocked}
        </p>
      )}
      {review?.stale && (
        <label className={c.check}>
          <input type="checkbox" checked={override} onChange={(e) => allow(e.target.checked)} />
          Stenarna har ändrats utanför verktyget. Ersätt dem med grundformens förslag.
        </label>
      )}
      {reduced && (
        <label className={c.check}>
          <input type="checkbox" checked={ok} onChange={(e) => approve(e.target.checked)} />
          Godkänn {review!.product.dots.length} i stället för {r.count} stenar.
        </label>
      )}
      {message && (
        <p className={s.alert} role="alert">
          {message}
        </p>
      )}
      {edit && (
        <button
          className={c.secondary}
          onClick={() => reset({ ...start(p), spec: { ...r, detached: [] }, origin })}
        >
          Använd som ny mönsterdel
        </button>
      )}
      {layer?.repeat && !edit && (
        <button className={c.link} onClick={() => reset()}>
          Tillbaka till sparat mönster
        </button>
      )}
      {path && (
        <label className={c.input}>
          Fästpunkt
          <select value={align} onChange={(e) => pin(e.target.value as Alignment)}>
            <option value="center">Mönstrets mitt</option>
            <option value="first">{r.mode === 'row' ? 'Banans start' : 'Första kopian'}</option>
            <option value="last">{r.mode === 'row' ? 'Banans slut' : 'Sista kopian'}</option>
          </select>
        </label>
      )}
      <label className={c.input}>
        Placering på plagget
        <select
          value={selectedZone ?? ''}
          onChange={(e) => {
            const [, x, y] = zones[e.target.value];
            place({ x, y });
          }}
        >
          <option value="" disabled>
            Egna mått
          </option>
          {Object.entries(zones).map(([k, [title]]) => (
            <option value={k} key={k}>
              {title}
            </option>
          ))}
        </select>
      </label>
      <div className={c.cols}>
        <NumberField
          label="Placering X (mm)"
          min={-3000}
          max={3000}
          step={0.1}
          n={origin.x}
          set={(x) => place({ ...origin, x })}
        />
        <NumberField
          label="Placering Y (mm)"
          min={-3000}
          max={3000}
          step={0.1}
          n={origin.y}
          set={(y) => place({ ...origin, y })}
        />
      </div>
      {r.mode === 'copies' && (
        <>
          <Source
            p={p}
            source={layer}
            report={report}
            capture={(master) => {
              const b = dotBounds(master);
              const pitch = Math.ceil(Math.hypot(b.w, b.h) + 2);
              const width = Math.min(
                1200,
                Math.max(
                  r.width,
                  pitch * (r.route === 'tile' ? 1 : r.route === 'ring' ? r.count / Math.PI : r.count - 1),
                ),
              );
              set({
                master,
                width,
                height: r.route === 'tile' ? Math.min(1200, Math.max(r.height, pitch)) : r.height,
              });
            }}
          />
          <MasterFields r={r} set={set} />
          {edit && (
            <details>
              <summary>Frigör en kopia</summary>
              <div className={c.stackSm}>
                <p>
                  Spara ändringarna först. Kopian går sedan att redigera som eget lager. Numreringen börjar
                  vid banans start.
                </p>
                {review && (
                  <Viewer
                    dots={review.product.dots}
                    active={review.product.slots.indexOf(slot)}
                    choose={(k) => chooseSlot(review.product.slots[k])}
                  />
                )}
                <NumberField
                  label="Kopia att frigöra"
                  n={slot + 1}
                  min={1}
                  max={Math.max(1, slots)}
                  set={(v) => chooseSlot(v - 1)}
                />
                <button
                  className={c.secondary}
                  disabled={
                    !saved ||
                    blocked ||
                    r.detached.includes(slot) ||
                    slots - r.detached.length < 2 ||
                    slot >= slots
                  }
                  onClick={detach}
                >
                  <Unlink size={15} />
                  Frigör kopia {slot + 1}
                </button>
              </div>
            </details>
          )}
          {released && (
            <p>
              Frigjorda kopior följer sina egna lager. Platserna {r.detached.map((i) => i + 1).join(', ')} är
              lediga.
            </p>
          )}
        </>
      )}
      {path ? (
        <>
          {support ? (
            <button className={c.secondary} onClick={follow}>
              Följ markerat penseldrag
            </button>
          ) : (
            <p>
              Vill du följa en egen kurva? Rita ett penseldrag och markera det innan du öppnar verkstaden.
            </p>
          )}
          {hide && <p>Originaldraget döljs när du lägger till förslaget.</p>}
          <PathFields r={r} set={set} />
          {r.mode === 'row' && <Rows r={r} set={set} />}
        </>
      ) : (
        <FillFields
          r={r}
          set={set}
          index={current}
          choose={chooseCell}
          selected={review?.product.dots[current]}
        />
      )}
    </div>
  );
}
