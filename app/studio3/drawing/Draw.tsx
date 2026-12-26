'use client';
import { useMemo } from 'react';
import {
  Check,
  Circle,
  CircleDot,
  Dices,
  Eraser,
  FlipHorizontal2,
  Magnet,
  Minus,
  PenTool,
  Plus,
  ShieldCheck,
  Sparkles,
  Spline,
  Undo2,
  ZoomIn,
} from 'lucide-react';
import type { Tool } from '@/src/lib/rhinestone-engine/studio3/drawing';
import { NumberBox, Options, Palette } from '../Inspector';
import { brushes, gap, holes, nice, type Project } from '../project';
import type { Scene } from '../scene';
import { editDrawing, makeDrawing, storeDrawing, title, type Pen } from './model';
import c from '../Studio.module.css';
import d from './Draw.module.css';

const tools = [
  ['free', PenTool],
  ['line', Minus],
  ['arc', Spline],
  ['oval', Circle],
  ['scatter', Dices],
  ['dot', CircleDot],
  ['seam', Spline],
  ['erase', Eraser],
] as const;
const hints: Record<Tool, string> = {
  free: 'Dra en linje. Håll still i slutet för en rak linje, båge eller cirkel. Fortsätt dra för att behålla frihanden.',
  line: 'Dra från start till slut. Håll Skift för att låsa vinkeln i steg om 15°.',
  arc: 'Dra mellan två ändpunkter. Ändra bågens höjd före eller efteråt.',
  oval: 'Dra mellan två motsatta hörn. Håll Skift för en cirkel.',
  scatter: 'Dra över tyget för ett oregelbundet strössel. Radien styr hur brett stenarna sprids.',
  dot: 'Klicka för att sätta stenar i samma lager. Med Håll isär hittar penseln närmaste fria plats.',
  seam: 'Klicka på sömmens början, mitt och slut. Dra sedan i punkterna för att finjustera.',
};
function Range({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '%',
  set,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  set: (value: number) => void;
}) {
  return (
    <label className={d.range}>
      {label}
      <output>
        {nice(value)} {unit}
      </output>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  );
}

type Props = {
  pen: Pen;
  set: (pen: Pen) => void;
  finish: () => void;
  p: Project;
  scene: Scene;
  selected: string;
  change: (p: Project, id?: string) => true | undefined;
  notice: (value: string) => void;
  describeSeam?: () => void;
  paint: () => void;
};

export function Draw({ pen, set, finish, p, scene, selected, change, notice, describeSeam, paint }: Props) {
  const tool = pen.tool ?? 'free';
  const { draft } = pen;
  const picked = scene.entries.find((e) => e.layer.id === selected)?.layer;
  const edit = !!draft?.source;
  const ready = !!draft && (tool === 'seam' ? draft.points.length === 3 : !!draft.points.length);
  const patch = (opts: Partial<Pen>) => set({ ...pen, ...opts });
  const upright =
    draft?.points.length === 3 &&
    Math.abs(draft.points[0].x - draft.points[2].x) < Math.abs(draft.points[0].y - draft.points[2].y);
  const result = useMemo(() => {
    if (!ready || !draft) return;
    try {
      return makeDrawing(scene, pen, draft.points);
    } catch {
      return;
    }
  }, [ready, draft, scene, pen]);
  function apply() {
    if (!result?.layer) return;
    try {
      const next = storeDrawing(p, pen, result);
      if (!change(next.p, next.id)) return;
      patch({
        draft: undefined,
        protect: false,
        axis: draft?.source?.drawing?.axis !== undefined ? 0 : pen.axis,
      });
      notice((edit ? 'Ritningen uppdaterad' : 'Sömmen tillagd') + ' · ' + result.dots.length + ' stenar');
    } catch (e) {
      notice(e instanceof Error ? e.message : 'Kunde inte lägga till ritningen.');
    }
  }
  function selectTool(t: Tool | 'erase') {
    if ((t === 'erase' && pen.erase) || (!pen.erase && tool === t)) return;
    patch({
      tool: t === 'erase' ? 'free' : t,
      erase: t === 'erase',
      draft: undefined,
      protect: false,
      batch: undefined,
      bend: undefined,
      style: pen.style === 'raw' && t === 'free' ? 'smooth' : pen.style,
    });
  }
  return (
    <div className={c.stack}>
      <div className={d.grid} aria-label="Ritverktyg">
        {tools.map(([t, Icon]) => (
          <button
            type="button"
            key={t}
            aria-pressed={pen.erase ? t === 'erase' : tool === t}
            onClick={() => selectTool(t)}
          >
            <Icon size={16} />
            {t === 'erase' ? 'Sudda' : title[t]}
          </button>
        ))}
      </div>
      {!draft && !pen.erase && picked?.drawing && !picked.locked && (
        <button className={d.toggle} onClick={() => set(editDrawing(pen, picked))}>
          <PenTool size={16} />
          Redigera ritning
        </button>
      )}
      {pen.erase ? (
        <>
          <div className={c.segments}>
            <button aria-pressed={!pen.selectedOnly} onClick={() => patch({ selectedOnly: false })}>
              Alla lager
            </button>
            <button aria-pressed={!!pen.selectedOnly} onClick={() => patch({ selectedOnly: true })}>
              Markerat
            </button>
          </div>
          <p className={d.tip}>
            {pen.selectedOnly
              ? picked && !picked.locked
                ? 'Sudda i ' + picked.name + '. '
                : 'Välj ett olåst lager. '
              : 'Låsta lager är skyddade. '}
            Berörda lager blir enskilda stenar. I ett spegelpar ändras båda sidorna.
          </p>
          <NumberBox
            label="Radie (mm)"
            value={pen.radius}
            min={1}
            max={100}
            onChange={(radius) => patch({ radius })}
          />
        </>
      ) : (
        <>
          <p className={d.tip} role="status">
            {pen.protect
              ? 'Måla där inga stenar får ligga. Stäng Nitskydd för att flytta punkterna igen.'
              : edit
                ? 'Ändra inställningarna och välj Uppdatera. Originalet ligger kvar tills du är klar.'
                : tool === 'seam' && ready
                  ? 'Dra i punkterna direkt på plagget. Välj Lägg till söm när du är nöjd.'
                  : hints[tool]}
          </p>
          {draft?.original && (
            <button
              className={d.toggle}
              onClick={() =>
                patch({
                  tool: 'free',
                  style: 'smooth',
                  draft: { ...draft, points: draft.original!, original: undefined },
                })
              }
            >
              Återgå till frihand
            </button>
          )}
          {tool !== 'seam' && draft && !!draft.guards.length && (
            <button className={c.link} onClick={() => patch({ draft: { ...draft, guards: [] } })}>
              Återställ suddade stenar
            </button>
          )}
          {tool === 'free' && (
            <>
              <Range
                label="Utjämning"
                min={0}
                max={100}
                step={5}
                value={pen.smoothing ?? 65}
                set={(smoothing) => patch({ smoothing })}
              />
              <Options
                label="Pensel"
                values={Object.fromEntries(Object.entries(brushes).filter(([k]) => k !== 'line'))}
                value={pen.style}
                onChange={(style) => patch({ style })}
              />
            </>
          )}
          {tool === 'arc' && (
            <Range
              label="Bågens höjd"
              min={-100}
              max={100}
              value={pen.bend ?? 25}
              set={(bend) => patch({ bend })}
            />
          )}
          {tool === 'scatter' && (
            <Range
              label="Penselradie"
              min={1}
              max={100}
              step={0.5}
              unit="mm"
              value={pen.radius}
              set={(radius) => patch({ radius })}
            />
          )}
          {tool === 'dot' && (
            <div className={d.grid}>
              <button
                aria-pressed={pen.loupe !== false}
                onClick={() => patch({ loupe: pen.loupe === false })}
              >
                <ZoomIn size={16} />
                Förstora
              </button>
              <button
                onClick={() => {
                  patch({ batch: undefined });
                  notice('Nästa sten startar ett nytt lager.');
                }}
              >
                <Plus size={15} />
                Nytt lager
              </button>
            </div>
          )}
          {tool === 'seam' && (
            <>
              {!draft?.points.length && describeSeam && (
                <button className={c.link} onClick={describeSeam}>
                  <Sparkles size={15} />
                  Beskriv en söm för Crystal
                </button>
              )}
              <div className={c.segments}>
                {[1, 2, 3].map((rows) => (
                  <button key={rows} aria-pressed={(pen.rows ?? 2) === rows} onClick={() => patch({ rows })}>
                    {rows === 1 ? 'En rad' : rows + ' rader'}
                  </button>
                ))}
              </div>
              <div className={c.segments}>
                <button aria-pressed={pen.flank === -1} onClick={() => patch({ flank: -1 })}>
                  {upright ? 'Höger' : 'Ovanför'}
                </button>
                <button aria-pressed={pen.flank !== -1} onClick={() => patch({ flank: 1 })}>
                  {upright ? 'Vänster' : 'Nedanför'}
                </button>
              </div>
              <Range
                label="Från söm"
                min={0}
                max={50}
                step={0.5}
                unit="mm"
                value={pen.edge ?? 6}
                set={(edge) => patch({ edge })}
              />
              {(pen.edge ?? 6) < holes[pen.ss] / 2 + gap && (
                <small>Minst {nice(holes[pen.ss] / 2 + gap, 2)} mm behövs mellan söm och hålcentrum.</small>
              )}
              <Range
                label="Böjning"
                min={-40}
                max={40}
                value={pen.bend ?? 0}
                set={(bend) => patch({ bend })}
              />
              <div className={d.grid}>
                <button
                  disabled={!ready}
                  aria-pressed={!!pen.protect}
                  onClick={() => patch({ protect: !pen.protect })}
                >
                  <ShieldCheck size={16} />
                  Nitskydd
                </button>
                <button
                  disabled={!draft?.points.length}
                  onClick={() =>
                    draft && patch({ protect: false, draft: { ...draft, points: draft.points.slice(0, -1) } })
                  }
                >
                  <Undo2 size={15} />
                  Ångra punkt
                </button>
              </div>
              {pen.protect && (
                <Range
                  label="Skyddsradie"
                  min={1}
                  max={25}
                  step={0.5}
                  unit="mm"
                  value={pen.guardRadius ?? 5}
                  set={(guardRadius) => patch({ guardRadius })}
                />
              )}
              {!!draft?.guards.length && (
                <button className={c.link} onClick={() => patch({ draft: { ...draft, guards: [] } })}>
                  Ta bort nitskydd
                </button>
              )}
              <label className={c.check}>
                <input
                  type="checkbox"
                  checked={!!pen.heart}
                  onChange={(e) => patch({ heart: e.target.checked })}
                />
                Hjärta längs sömmen
              </label>
            </>
          )}
          {draft && draft.points.length > 0 && draft.points.length <= 3 && (
            <details className={d.precise}>
              <summary>Finjustera punkter i mm</summary>
              {draft.points.map((q, i) => (
                <div className={c.cols} key={i}>
                  {(['x', 'y'] as const).map((axis) => (
                    <NumberBox
                      key={axis}
                      label={'Punkt ' + (i + 1) + ' · ' + axis.toUpperCase()}
                      min={-3000}
                      max={3000}
                      value={q[axis]}
                      onChange={(v) =>
                        patch({
                          draft: {
                            ...draft,
                            points: draft.points.map((pt, j) => (i === j ? { ...pt, [axis]: v } : pt)),
                          },
                        })
                      }
                    />
                  ))}
                </div>
              ))}
              {edit && <small>Måtten utgår från lagrets mitt före ändringen.</small>}
            </details>
          )}
          <div className={d.grid}>
            <button aria-pressed={pen.pair} onClick={() => patch({ pair: !pen.pair, batch: undefined })}>
              <FlipHorizontal2 size={15} />
              Spegla
            </button>
            <button aria-pressed={pen.avoid !== false} onClick={() => patch({ avoid: pen.avoid === false })}>
              <Magnet size={15} />
              Håll isär
            </button>
          </div>
          {pen.avoid === false && (
            <small>
              Hela draget stoppas vid en krock. Slå på Håll isär för att hoppa över upptagna platser.
            </small>
          )}
          {pen.pair && (
            <NumberBox
              label={edit ? 'Spegelaxel X i lagret (mm)' : 'Spegelaxel X från mitten (mm)'}
              value={pen.axis ?? 0}
              min={-1500}
              max={1500}
              step={0.5}
              onChange={(axis) => patch({ axis, batch: undefined })}
            />
          )}
          <div className={c.stackSm}>
            <b>Stenstorlek</b>
            <div className={d.sizes}>
              {Object.keys(holes).map((ss) => (
                <button key={ss} aria-pressed={pen.ss === ss} onClick={() => patch({ ss })}>
                  {ss}
                </button>
              ))}
            </div>
            {pen.ss === 'SS12' && <small>Preliminärt hålmått för SS12. Provskär först.</small>}
          </div>
          <NumberBox
            label="Extra mellanrum (mm)"
            value={pen.extra}
            max={50}
            onChange={(extra) => patch({ extra })}
          />
          <Palette value={pen.color} set={(color) => patch({ color })} />
        </>
      )}
      <div className={d.actions}>
        {draft ? (
          <>
            <small role="status">
              {ready
                ? result?.dots.length
                  ? result.dots.length +
                    ' stenar' +
                    (result.skipped ? ' · ' + result.skipped + ' upptagna platser' : '')
                  : 'Inga fria platser. Justera linjen.'
                : 'Punkt ' + (draft.points.length + 1) + ' av 3'}
            </small>
            <button
              className={c.secondary}
              onClick={() => patch({ draft: undefined, protect: false, axis: 0 })}
            >
              Avbryt
            </button>
            <button className={c.primary} disabled={!result?.layer} onClick={apply}>
              <Check size={15} />
              {edit ? 'Uppdatera' : 'Lägg till söm'}
            </button>
          </>
        ) : (
          <button className={c.secondary + ' ' + d.done} onClick={finish}>
            <Check size={15} />
            Klar med penseln
          </button>
        )}
        <button className={c.paint} onClick={paint}>
          Rita på plagget
        </button>
      </div>
    </div>
  );
}
