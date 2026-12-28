'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Check, ImageIcon, RotateCcw } from 'lucide-react';
import { models } from '../../studio2/wardrobe';
import { photoFor, type Garment } from './preview/ground';
import type { Project } from './project';
import c from './Studio.module.css';
import s from './GarmentColor.module.css';

type Props = { p: Project; change: (project: Project) => void };
const swatches = [
  ['Svart', '#15151d'],
  ['Vit', '#ffffff'],
  ['Beige', '#b4a493'],
  ['Rosa', '#ce9cb0'],
  ['Röd', '#cc2846'],
  ['Vinröd', '#73334c'],
  ['Blå', '#34517a'],
  ['Grön', '#71978a'],
] as const;

function originalPhoto(g: Garment) {
  return !!photoFor(g) && !g.tintPhotos;
}

export function GarmentColor({ p, change }: Props) {
  const g = p.garment;
  const base = models[g.model][4];
  const current = originalPhoto(g) ? '' : g.tone.toLowerCase();
  const hasPhotos = !!(g.photo || g.photos?.front || g.photos?.back);
  function apply(tone: string, reset = false) {
    const tintPhotos = hasPhotos && !reset ? true : undefined;
    if (g.tone.toLowerCase() !== tone.toLowerCase() || !!g.tintPhotos !== !!tintPhotos) {
      change({ ...p, garment: { ...g, tone, tintPhotos } });
    }
  }
  return (
    <div className={s.colors} role="group" aria-label="Plaggets färg">
      <div className={c.between}>
        <strong>Plaggfärg</strong>
        <button className={s.reset} type="button" onClick={() => apply(base, true)}>
          <RotateCcw size={14} /> Original
        </button>
      </div>
      <div className={s.swatches}>
        {swatches.map(([name, color]) => (
          <button
            key={color}
            type="button"
            aria-label={'Plaggfärg ' + name.toLowerCase()}
            title={name}
            style={{ backgroundColor: color }}
            aria-pressed={current === color}
            onClick={() => apply(color)}
          >
            {current === color && (
              <Check
                size={16}
                strokeWidth={3}
                color={['Vit', 'Beige', 'Rosa', 'Grön'].includes(name) ? '#141422' : '#fff'}
              />
            )}
          </button>
        ))}
      </div>
      <label className={s.custom}>
        <span className={s.wheel} />
        Egen färg
        <span className={s.value}>{current ? current.toUpperCase() : 'Originalfoto'}</span>
        <input
          type="color"
          aria-label="Egen plaggfärg"
          value={g.tone}
          onChange={(e) => apply(e.currentTarget.value)}
        />
      </label>
      {hasPhotos && (
        <small>
          Färgen gäller båda sidor och hela det beskurna fotot. Välj Original för att visa fotot som det var.
        </small>
      )}
    </div>
  );
}

export function CanvasColor({ p, change }: Props) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function dismiss(e: Event) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      setOpen(false);
      button.current?.focus();
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);
  return (
    <div className={s.anchor} ref={ref}>
      <div className={c.floating}>
        <button
          ref={button}
          type="button"
          aria-label="Plaggfärg"
          title="Plaggfärg"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          onClick={() => setOpen(!open)}
        >
          {originalPhoto(p.garment) ? (
            <ImageIcon size={17} />
          ) : (
            <span className={s.tone} style={{ backgroundColor: p.garment.tone }} />
          )}
          <span className={s.caption}>Plaggfärg</span>
          <span className={s.short}>Färg</span>
        </button>
      </div>
      {open && (
        <div className={s.pop} id={id}>
          <GarmentColor p={p} change={change} />
        </div>
      )}
    </div>
  );
}
