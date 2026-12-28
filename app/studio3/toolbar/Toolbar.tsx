import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Download, X } from 'lucide-react';
import { checkEditableProject, nice, holes, brushes, type Layer, type Project } from '../project';
import { assemble, type Scene } from '../scene';
import { type Pen } from '../drawing/model';
import { lockedFillError } from '../changeGuard';
import { stencilIssue, stencilZip } from '../alphabets/stencils';
import { download, filename } from '../storage';
import { applyEdit, type Edit, layerDesign, type Changes } from './edits';
import Controls, { Colour, Slider, Stones } from './Controls';
import { type Item, toolbarItems, layers, more } from './items';
import c from '../Studio.module.css';
import s from './Toolbar.module.css';

export type Proof = { source: Project; selection: string; project: Project; scene: Scene; selected?: string };
type Props = {
  p: Project;
  scene: Scene;
  chosen: Layer[];
  change: (result: Project, id?: string) => boolean | undefined;
  preview: (value?: Proof) => void;
  onEdit: () => void;
  onLetters: () => void;
  letters: boolean;
  toggleLayers: () => void;
  inspect: () => void;
  expanded: boolean;
  blocked?: string;
  pen?: Pen;
  setPen: (next: Pen) => void;
  notice: (message: string) => void;
};
type Anchor = { item: Item; button: HTMLButtonElement };
const message = (e: unknown) => (e instanceof Error ? e.message : 'Ändringen kunde inte göras.');
function Popup({ anchor, close, children }: { anchor: Anchor; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { button, item } = anchor;
  useLayoutEffect(() => {
    const dialog = ref.current!;
    const position = () => {
      const r = button.getBoundingClientRect();
      const width = Math.min(348, window.innerWidth - 24);
      const middle = r.left + r.width / 2;
      // Let the tool palette sit over the nearer side panel when possible.
      // This keeps the garment and the live selection visible while adjusting.
      const area = button.closest('section')?.getBoundingClientRect();
      const left = area?.left ?? 0,
        right = area?.right ?? window.innerWidth;
      const x =
        middle < (left + right) / 2
          ? Math.max(r.left - width + 42, left - width / 2)
          : Math.min(r.right - 42, right - width / 2);
      dialog.style.setProperty('--popupX', Math.max(12, Math.min(x, window.innerWidth - width - 12)) + 'px');
      dialog.style.setProperty('--popupY', Math.min(r.bottom + 8, window.innerHeight * 0.35) + 'px');
    };
    position();
    dialog.showModal();
    window.addEventListener('resize', position);
    return () => {
      window.removeEventListener('resize', position);
      dialog.close();
    };
  }, [button]);
  return (
    <dialog
      className={s.popup}
      aria-label={item.title ?? item.label}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const b = e.currentTarget.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) close();
      }}
    >
      <div className={s.heading}>
        <h3>{item.title ?? item.label}</h3>
        <button className={c.icon} aria-label="Stäng snabbval" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}

function Stencil({ layer }: { layer: Layer }) {
  const [busy, wait] = useState(false);
  const [error, tell] = useState('');
  const design = layerDesign(layer)!;
  const issue = stencilIssue(design);
  if (issue) return <p>{issue}</p>;
  return (
    <>
      <p>
        Återanvändbara bokstavskort, skarvar och passningsguide för <strong>{design.word}</strong>. Skriv ut i
        100 % och mät kontrollinjen.
      </p>
      <button
        className={c.primary}
        disabled={busy}
        onClick={async () => {
          wait(true);
          tell('');
          try {
            download(await stencilZip(design), 'application/zip', filename(design.word) + '-SS10.zip');
          } catch (e) {
            tell(message(e));
          } finally {
            wait(false);
          }
        }}
      >
        <Download size={16} />
        {busy ? 'Förbereder…' : 'Hämta ZIP · SS10'}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
function Brush({
  panel,
  pen,
  setPen,
  close,
}: {
  panel: string;
  pen: Pen;
  setPen: Props['setPen'];
  close: () => void;
}) {
  const [d, set] = useState(pen);
  return (
    <>
      <div className={s.scroll}>
        {panel === 'arc' && (
          <Slider
            label="Bågens höjd"
            min={-100}
            max={100}
            step={1}
            value={d.bend ?? 25}
            set={(bend) => set({ ...d, bend })}
          />
        )}
        {panel === 'rows' && (
          <Slider
            label="Antal rader"
            min={1}
            max={3}
            step={1}
            value={d.rows ?? 2}
            set={(rows) => set({ ...d, rows })}
          />
        )}
        {(panel === 'eraser' || panel === 'radius') && (
          <Slider
            label="Radie"
            unit="mm"
            min={1}
            max={100}
            value={d.radius}
            set={(radius) => set({ ...d, radius })}
          />
        )}
        {panel === 'color' && <Colour value={d.color} set={(color) => set({ ...d, color })} />}
        {panel === 'stone' && (
          <Stones choices={Object.keys(holes)} value={d.ss} set={(ss) => set({ ...d, ss })} />
        )}
        {panel === 'gaps' && (
          <Slider
            label="Extra mellanrum"
            unit="mm"
            min={0}
            max={50}
            value={d.extra}
            set={(extra) => set({ ...d, extra })}
          />
        )}
        {panel === 'brush' && (
          <div className={s.choices}>
            {Object.entries(brushes)
              .filter(([k]) => k !== 'line')
              .map(([style, label]) => (
                <button key={style} aria-pressed={d.style === style} onClick={() => set({ ...d, style })}>
                  {label}
                </button>
              ))}
          </div>
        )}
      </div>
      <button
        className={c.primary}
        onClick={() => {
          setPen(d);
          close();
        }}
      >
        Använd
      </button>
    </>
  );
}

function Panel({ props, panel, close }: { props: Props; panel: string; close: () => void }) {
  const { p, scene, chosen, preview, change } = props;
  const [edit, set] = useState<Edit>();
  const [proof, show] = useState<{ edit: Edit; result?: Changes; scene?: Scene; error?: string }>();
  const selection = chosen.map((l) => l.id).join(',');
  useEffect(() => {
    if (!edit) return;
    let live = true;
    const ids = selection.split(',');
    const timer = setTimeout(
      async () => {
        try {
          const result = await applyEdit(p, ids, edit);
          if (!live) return;
          checkEditableProject(result.project);
          const next = assemble(result.project);
          const issue = lockedFillError(p, result.project, scene, next);
          if (issue) throw Error(issue);
          show({ edit, result, scene: next });
          preview({ source: p, selection, project: result.project, scene: next, selected: result.id });
        } catch (e) {
          if (live) {
            show({ edit, error: message(e) });
            preview();
          }
        }
      },
      edit.kind === 'letters' || edit.kind === 'text' ? 110 : 32
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [edit, selection, p, preview, scene]);
  useEffect(() => () => preview(), [preview]);
  const state = proof?.edit === edit ? proof : undefined;
  const entry = state?.scene?.entries.find((e) => e.layer.id === (state.result?.id ?? chosen[0].id));
  return (
    <>
      <div className={s.scroll}>
        <Controls panel={panel} layer={chosen[0]} scene={scene} count={chosen.length} edit={edit} set={set} />
      </div>
      <div className={s.response} aria-live="polite">
        {edit && !state && <small>Beräknar…</small>}
        {state?.error && <p role="alert">{state.error}</p>}
        {state?.result?.note && <p>{state.result.note}</p>}
        {entry && (chosen.length === 1 || state?.result?.id) && (
          <small>
            {nice(entry.width)} × {nice(entry.height)} mm
            {entry.dots.length ? ' · ' + nice(entry.dots.length, 0) + ' stenar' : ''}
          </small>
        )}
        {state?.scene?.errors[0] && <p>{state.scene.errors[0]}</p>}
      </div>
      <div className={s.actions}>
        <button className={c.secondary} onClick={close}>
          Avbryt
        </button>
        <button
          className={c.primary}
          disabled={!state?.result}
          onClick={() => {
            if (state?.result && change(state.result.project, state.result.id)) close();
          }}
        >
          <Check size={16} />
          Använd
        </button>
      </div>
    </>
  );
}

function Label({ item, short = false }: { item: Item; short?: boolean }) {
  const Icon = item.icon;
  return (
    <>
      {item.color ? <span className={s.dot} style={{ background: item.color }} /> : <Icon size={17} />}
      {!short && <span className={s.label}>{item.label}</span>}
      {item.key === 'font' && <ChevronDown size={13} />}
    </>
  );
}
export default function Toolbar(props: Props) {
  const { chosen, p, blocked, letters, onLetters, onEdit, inspect, pen, setPen } = props;
  const [shown, limit] = useState(0);
  const [popup, open] = useState<Anchor>();
  const row = useRef<HTMLDivElement>(null);
  const sizing = useRef<HTMLDivElement>(null);
  const items = blocked ? [] : toolbarItems(chosen, pen);
  const content = items.map((item) => item.key + '-' + item.label).join('/');
  useLayoutEffect(() => {
    const parent = row.current!,
      strip = sizing.current!;
    const measure = () => {
      const widths = Array.from(strip.children, (node) => node.getBoundingClientRect().width + 4);
      const overflow = widths.pop() ?? 0;
      const available = parent.clientWidth - 3;
      const need = widths.reduce((v, n) => v + n, 0) > available ? overflow : 0;
      let used = need,
        count = 0;
      for (const w of widths) {
        used += w;
        if (used > available) break;
        count++;
      }
      limit(count);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    observer.observe(strip);
    measure();
    return () => observer.disconnect();
  }, [content]);
  function close() {
    open(undefined);
  }
  function activate(item: Item, button: HTMLButtonElement) {
    close();
    if (item.key === 'edit') return onEdit();
    if (item.key === 'inspect') return inspect();
    if (item.key === 'glyph') return onLetters();
    if (item.key === 'group' || item.key === 'ungroup') {
      const key = item.key;
      void applyEdit(
        p,
        chosen.map((l) => l.id),
        { kind: 'arrange', action: { type: key } }
      )
        .then(({ project }) => props.change(project))
        .catch((e) => props.notice(message(e)));
      return;
    }
    open({ item, button });
  }
  const remaining = items.slice(shown);
  const panel = popup?.item.key;
  const short = (k: string) => k === 'color' || k === 'word' || k === 'rotate';
  const control = (item: Item, probe = false) => (
    <button
      key={item.key}
      type="button"
      tabIndex={probe ? -1 : undefined}
      title={item.title ?? item.label}
      aria-label={item.title ?? item.label}
      data-group={item.group}
      aria-pressed={item.key === 'glyph' ? letters : undefined}
      data-current={!!popup && panel === item.key}
      onClick={probe ? undefined : (e) => activate(item, e.currentTarget)}
    >
      <Label item={item} short={short(item.key)} />
    </button>
  );
  return (
    <div className={s.shell}>
      <section className={s.bar} aria-label="Verktyg för markeringen">
        <div className={s.row} ref={row}>
          <div inert aria-hidden className={s.measure} ref={sizing}>
            {[...items, more].map((item) => control(item, true))}
          </div>
          {!items.length ? (
            <span className={s.empty}>{blocked ?? 'Markera ett motiv för att redigera'}</span>
          ) : (
            <>
              {items.slice(0, shown).map((item) => control(item))}
              {!!remaining.length && control(more)}
            </>
          )}
        </div>
        <button
          type="button"
          title={layers.title}
          aria-label={layers.title}
          aria-expanded={props.expanded}
          onClick={props.toggleLayers}
        >
          <LayersLabel />
        </button>
      </section>
      {popup && panel && (
        <Popup anchor={popup} close={close}>
          {panel === 'more' ? (
            <div className={s.menu}>
              {remaining.map((item) => (
                <button
                  key={item.key}
                  aria-label={item.title ?? item.label}
                  onClick={() => activate(item, popup.button)}
                >
                  <Label item={item} />
                </button>
              ))}
            </div>
          ) : panel === 'stencil' ? (
            <Stencil layer={chosen[0]} />
          ) : pen ? (
            <Brush panel={panel} pen={pen} setPen={setPen} close={close} />
          ) : (
            <Panel key={panel} panel={panel} props={props} close={close} />
          )}
        </Popup>
      )}
    </div>
  );
}
function LayersLabel() {
  const Icon = layers.icon;
  return (
    <>
      <Icon size={18} />
      <span className={s.layerText}>Lager</span>
    </>
  );
}
