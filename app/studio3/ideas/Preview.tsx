import type { Reflow } from './composition';
import { placementStats } from '@/src/lib/rhinestone-engine/studio3/quality';
import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import type { Available } from './recommend';
import { Expand, Minus, Plus, Replace, X } from 'lucide-react';
import { drawRecipe, type IdeaItem, type Recipe } from './ideas';
import c from './ideas.module.css';

export type IdeaMode = 'image' | 'reference' | 'text' | 'motif';
export type IdeaRequest = {
  mode: IdeaMode | 'inspiration';
  version: number;
  file?: File;
  prompt?: string;
  style?: { words: string; strength?: 55 | 80; translate?: boolean };
};
export type Readiness = { text: boolean; image: boolean; vision?: boolean; web?: boolean } | null;
export type Props = {
  mode: 'ideas' | 'library';
  libraryContext?: import('./TryOn').LibraryContext;
  onTechnique?: import('./TechniqueLab').PlaceTechnique;
  onModeChange?: (mode: IdeaMode) => void;
  onStatus?: (status: Readiness) => void;
  menuRequest?: IdeaRequest;
  available?: Available;
  initialMode?: IdeaMode;
  selected?: string;
  selectedRecipe?: Recipe;
  onApply: (items: IdeaItem[], action: 'add' | 'replace') => void;
};
export type Actions = Pick<Props, 'onApply' | 'selected' | 'available'> & {
  pairing?: boolean;
  stageLabel?: string;
  onStage?: (item: IdeaItem, reflow?: Reflow) => void;
};

export function Preview({
  item,
  small = false,
  large = false,
  square = false,
  background,
}: {
  item: IdeaItem;
  small?: boolean;
  large?: boolean;
  square?: boolean;
  background?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const pair = item.placement === 'pair' || item.placement === 'edges';
  useEffect(() => {
    const canvas = ref.current,
      ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { width: w, height: h, dots } = item.recipe ? drawRecipe(item.recipe) : item;
    const W = canvas.width,
      H = canvas.height;
    ctx.clearRect(0, 0, W, H);
    if (item.displayDiameter) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
    }
    if (!w || !h || !dots?.length) return;
    const scale = 0.88 * Math.min(W / (pair ? 2.2 * w : w), H / h);
    for (const p of dots) {
      const x = W / 2 + scale * (p.x - w * (pair ? 1.1 : 0.5)),
        y = H / 2 + scale * (p.y - h / 2);
      const diameter = item.displayHoles ? p.d : (item.displaySizes?.[p.ss] ?? item.displayDiameter);
      const r = diameter ? (diameter * scale) / 2 : Math.max(small ? 1.5 : 1, p.d * scale * 0.43);
      const color = parseInt(p.color.slice(1), 16);
      ctx.fillStyle = item.showColors
        ? p.color
        : (color >> 16) * 0.21 + ((color >> 8) & 255) * 0.72 + (color & 255) * 0.07 < 80
          ? '#c7bedf'
          : p.color;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      if (pair) {
        ctx.moveTo(W - x + r, y);
        ctx.arc(W - x, y, r, 0, 2 * Math.PI);
      }
      ctx.fill();
    }
  }, [item, pair, small, large, square]);
  return (
    <canvas
      ref={ref}
      style={
        background
          ? { background }
          : item.displayDiameter
            ? { background: '#000' }
            : item.displaySizes || item.displayHoles
              ? { background: '#636579' }
              : item.showColors
                ? { background: '#d6d9e3' }
                : undefined
      }
      className={small ? c.thumb : c.preview}
      width={large ? 2200 : small ? 320 : 800}
      height={large ? 2200 : small ? (square ? 320 : 218) : 600}
      role="img"
      aria-hidden={small}
      aria-label={'Strassförslag · ' + item.name}
    />
  );
}

const places = {
  left: 'Vänster',
  right: 'Höger',
  pair: 'Spegelpar',
  edges: 'Båda kanterna',
  center: 'Centrerad',
};
export function Inspect({
  item,
  original,
  originalFile,
  compact,
  background,
}: {
  item: IdeaItem;
  original?: string;
  originalFile?: File;
  compact?: boolean;
  background?: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, move] = useState({ x: 0, y: 0 });
  const [source, setSource] = useState(false);
  const photo = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!open || !source || !photo.current || !originalFile) return;
    const url = URL.createObjectURL(originalFile);
    photo.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [open, source, originalFile]);
  const drag = useRef<{ x: number; y: number } | null>(null);
  function magnify(value: number) {
    setZoom(value);
    move({ x: 0, y: 0 });
  }
  return (
    <>
      <button
        type="button"
        className={compact ? c.link : c.enlarge}
        aria-label={'Visa större · ' + item.name}
        onClick={() => {
          magnify(1);
          setSource(false);
          setOpen(true);
          modal.current?.showModal();
        }}
      >
        {compact ? (
          <>
            <Expand size={14} />
            Granska vald teknik
          </>
        ) : (
          <>
            <Preview item={item} />
            <span>
              <Expand size={14} />
              Visa större
            </span>
          </>
        )}
      </button>
      <dialog
        onClose={() => setOpen(false)}
        className={c.zoom}
        ref={modal}
        aria-label={'Granska ' + item.name}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <div className={c.row}>
          {original ? (
            <button type="button" className={c.chip} aria-pressed={source} onClick={() => setSource(!source)}>
              {source ? 'Visa stenar' : 'Visa bild'}
            </button>
          ) : (
            <strong>{item.name}</strong>
          )}
          <div className={c.row}>
            <button
              type="button"
              aria-label="Zooma ut"
              className={c.chip}
              disabled={zoom === 1}
              onClick={() => magnify(zoom - 1)}
            >
              <Minus size={14} />
            </button>
            <button type="button" aria-label="Återställ zoom" className={c.chip} onClick={() => magnify(1)}>
              {zoom}×
            </button>
            <button
              type="button"
              aria-label="Zooma in"
              className={c.chip}
              disabled={zoom === 5}
              onClick={() => magnify(zoom + 1)}
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className={c.chip}
              aria-label="Stäng granskning"
              onClick={() => modal.current?.close()}
            >
              <X size={15} />
            </button>
          </div>
        </div>
        <div
          className={c.zoomStage}
          style={item.displayDiameter ? { background: '#000' } : undefined}
          onPointerDown={(e) => {
            if (zoom === 1) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
          }}
          onPointerMove={(e) => {
            if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const limit =
              ((zoom - 1) * Math.min(e.currentTarget.clientHeight, e.currentTarget.clientWidth)) / 2;
            const clamp = (v: number) => Math.min(limit, Math.max(-limit, v));
            move({ x: clamp(e.clientX - drag.current.x), y: clamp(e.clientY - drag.current.y) });
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <div style={{ transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + zoom + ')' }}>
            {open && source && original ? (
              <Image
                ref={photo}
                style={originalFile ? { backgroundColor: '#838499' } : undefined}
                unoptimized
                draggable={false}
                alt="Bild före konvertering"
                src={original}
                height={1024}
                width={1024}
              />
            ) : (
              open && <Preview item={item} large background={background} />
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
export function Result({
  item,
  original,
  originalFile,
}: {
  item: IdeaItem;
  original?: string;
  originalFile?: File;
}) {
  const { width, height, dots } = item.recipe ? drawRecipe(item.recipe) : item;
  const spacing = useMemo(() => {
    if (!original || !dots || dots.length < 2) return;
    const gap = placementStats(dots).minimumGap;
    if (gap === null) return;
    const mm = (n: number) => n.toLocaleString('sv-SE', { maximumFractionDigits: 3 });
    return dots.every((d) => d.d === dots[0].d)
      ? 'Minsta stensteg i förslaget ' + mm(gap + dots[0].d) + ' mm · kantavstånd ' + mm(gap) + ' mm'
      : 'Minsta kantavstånd i förslaget ' + mm(gap) + ' mm';
  }, [dots, original]);
  const count = (dots?.length ?? 0) * (item.placement === 'pair' || item.placement === 'edges' ? 2 : 1);
  return (
    <section className={c.stack}>
      <div className={c.row}>
        <strong>{item.name}</strong>
        {item.placement && <span>{places[item.placement]}</span>}
      </div>
      <Inspect item={item} original={original} originalFile={originalFile} />
      <small>
        {count.toLocaleString('sv-SE')} {count === 1 ? 'sten' : 'stenar'} {item.ss ?? item.recipe?.ss ?? ''} ·{' '}
        {item.placement === 'pair' || item.placement === 'edges' ? 'per sida ' : ''}
        {(width ?? 0).toLocaleString('sv-SE', { maximumFractionDigits: 2 })} ×{' '}
        {(height ?? 0).toLocaleString('sv-SE', { maximumFractionDigits: 2 })} mm
      </small>
      {spacing && <small>{spacing}</small>}
    </section>
  );
}
export function Apply({
  items,
  onApply,
  selected,
  onStage,
  pairing,
  stageLabel,
  reflow,
  outside,
}: Actions & { items: IdeaItem[]; reflow?: Reflow; outside?: boolean }) {
  const [accepted, accept] = useState<IdeaItem>();
  if (outside && accepted !== items[0])
    return (
      <button type="button" className={c.secondary} onClick={() => accept(items[0])}>
        Fortsätt utanför vald yta
      </button>
    );
  if (onStage && pairing)
    return (
      <button type="button" className={c.primary} onClick={() => onStage(items[0], reflow)}>
        {stageLabel ?? 'Granska bildparet'}
      </button>
    );
  return (
    <div className={c.stack}>
      <button type="button" className={c.primary} onClick={() => onApply(items, 'add')}>
        <Plus size={16} />
        {items.length > 1 ? 'Lägg till ' + items.length + ' lager' : 'Lägg till på plagget'}
      </button>
      {onStage && (
        <button className={c.secondary} type="button" onClick={() => onStage(items[0], reflow)}>
          Kombinera med en annan bild
        </button>
      )}
      {selected && (
        <button type="button" className={c.secondary} onClick={() => onApply(items, 'replace')}>
          <Replace size={15} />
          Ersätt {selected}
        </button>
      )}
    </div>
  );
}
