import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Replace } from 'lucide-react';
import { applyIdeas } from '../apply';
import { nice, type Layer, type Project } from '../project';
import { assemble, dotBounds, type Scene } from '../scene';
import { frame } from '../preview/framing';
import GroundArt from '../preview/GroundArt';
import type { Actions } from './Preview';
import type { IdeaItem } from './ideas';
import c from './ideas.module.css';

export type LibraryContext = { p: Project; active?: Layer; zone: string };
export type Trial = { id: string; item: IdeaItem };

async function trialScene(item: IdeaItem, p: Project, zone: string, target?: Layer) {
  const project = await applyIdeas(p, [item], target, zone || undefined);
  const scene = assemble(project);
  const id = target?.id ?? project.layers.at(-1)?.id;
  const dots = scene.entries.find((e) => e.layer.id === id)?.dots;
  if (!dots?.length) throw Error(scene.errors[0] ?? 'Motivet saknar stenar.');
  return { scene, dots };
}

function Swatch({
  scene,
  dots,
  p,
  close,
}: Awaited<ReturnType<typeof trialScene>> & { p: Project; close: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { x, y, w, h } = useMemo(
    () => (close ? dotBounds(dots) : frame(p.garment)),
    [dots, p.garment, close]
  );
  const span = Math.max(10, w, h) * (close ? 1.35 : 1);
  const left = x - span / 2,
    top = y - span / 2;
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const scale = ctx.canvas.width / span;
    ctx.scale(scale, scale);
    ctx.translate(-left, -top);
    for (const d of scene.dots) {
      if (d.x + d.d < left || d.x - d.d > left + span || d.y + d.d < top || d.y - d.d > top + span) continue;
      ctx.beginPath();
      ctx.arc(d.x, d.y, Math.max(0.85 / scale, d.d * 0.43), 0, Math.PI * 2);
      ctx.fillStyle = d.color;
      ctx.fill();
      ctx.strokeStyle = scene.bad.has(d.id) ? '#ff3059' : '#ffffff70';
      ctx.lineWidth = 1 / scale;
      ctx.stroke();
    }
  }, [scene, left, top, span]);
  return (
    <div style={{ position: 'relative', background: '#f2f1f8', borderRadius: 10, overflow: 'hidden' }}>
      <svg
        viewBox={[left, top, span, span].join(' ')}
        role="img"
        aria-label="Så placeras motivet på plagget"
        style={{ display: 'block', width: '100%' }}
      >
        <GroundArt garment={p.garment} />
        {scene.vinyl.map((v, i) => (
          <path key={i} d={v.path} fill={v.color} fillRule="evenodd" />
        ))}
      </svg>
      <canvas
        width={900}
        height={900}
        ref={ref}
        aria-hidden
        style={{ position: 'absolute', inset: 0, width: '100%' }}
      />
    </div>
  );
}

type TrialResult = {
  p: Project;
  item: IdeaItem;
  target?: Layer;
  zone: string;
  result?: { scene: Scene; dots: Scene['dots'] };
  error?: string;
};

export default function TryOn({
  context,
  choice,
  choose,
  trials,
  onApply,
}: {
  context: LibraryContext;
  choice: Trial;
  choose: (option: Trial) => void;
  trials: Trial[];
  onApply: Actions['onApply'];
}) {
  const { p, active, zone } = context;
  const { item } = choice;
  const [replace, setReplace] = useState(false);
  const target = replace ? active : undefined;
  const [close, setClose] = useState(false);
  const [loaded, setLoaded] = useState<TrialResult>();
  useEffect(() => {
    let alive = true;
    void trialScene(item, p, zone, target).then(
      (result) => {
        if (alive) setLoaded({ p, item, zone, target, result });
      },
      (e) => {
        if (alive)
          setLoaded({
            p,
            item,
            zone,
            target,
            error: e instanceof Error ? e.message : 'Kunde inte prova motivet.',
          });
      }
    );
    return () => {
      alive = false;
    };
  }, [p, item, zone, target]);
  const trial =
    loaded?.p === p && loaded.item === item && loaded.zone === zone && loaded.target === target
      ? loaded
      : undefined;
  const index = trials.findIndex((a) => a.id === choice.id);
  const jump = (direction: number) => choose(trials[(index + direction + trials.length) % trials.length]);
  return (
    <div className={c.stack}>
      {trials.length > 1 && (
        <div className={c.row}>
          <button
            type="button"
            aria-label="Föregående jämförelsemotiv"
            className={c.chip}
            onClick={() => jump(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <strong>
            Motiv {index + 1} av {trials.length}
          </strong>
          <button type="button" aria-label="Nästa jämförelsemotiv" className={c.chip} onClick={() => jump(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      <strong>{item.name}</strong>
      <div className={c.cols}>
        <button type="button" className={c.chip} aria-pressed={!close} onClick={() => setClose(false)}>
          Hela plagget
        </button>
        <button type="button" className={c.chip} aria-pressed={close} onClick={() => setClose(true)}>
          Närbild
        </button>
      </div>
      {active && (
        <label className={c.check}>
          <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          Prova i stället för {active.name}
        </label>
      )}
      {!trial && <p role="status">Provar på plagget…</p>}
      {trial?.error && (
        <p className={c.alert} role="alert">
          {trial.error}
        </p>
      )}
      {trial?.result && (
        <>
          <Swatch p={p} close={close} {...trial.result} />
          <small>
            {nice(trial.result.dots.length)} stenar ·{' '}
            {close ? 'Varje motiv fyller bildrutan' : 'Samma skala för alla motiv'}
          </small>
          {trial.result.scene.errors.length > 0 && (
            <div className={c.alert}>{trial.result.scene.errors[0]}</div>
          )}
          {item.review && (
            <div className={c.alert}>
              Anpassad kopia. {item.review.omitted} av {item.review.total} stenar har utelämnats för att
              undvika överlapp.
            </div>
          )}
          <button
            type="button"
            className={c.primary}
            onClick={() => onApply([item], target ? 'replace' : 'add')}
          >
            {target ? (
              <>
                <Replace size={16} />
                Ersätt {target.name}
              </>
            ) : (
              <>
                <Plus size={16} />
                Lägg till på plagget
              </>
            )}
          </button>
        </>
      )}
    </div>
  );
}
