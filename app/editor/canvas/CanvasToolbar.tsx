'use client';

import { useState } from 'react';
import Modal from '../ui/Modal';
import { Contrast, Scaling, Expand, Eye, Gem, Grid2X2, Grid3x3, Hand, Minus, Plus, Ruler, Scan } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { IconButton } from '../ui';

interface CanvasToolbarProps {
  onActualSize: (pxPerMm: number) => void;
  contrast: boolean;
  onContrast: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onFitToScreen: () => void;
  panMode: boolean;
  onTogglePanMode: () => void;
  realisticStones: boolean;
  onToggleRealisticStones: () => void;
  showGrid: boolean;
  onToggleGrid: () => void;
  showRulers: boolean;
  onToggleRulers: () => void;
  showStoneCells: boolean;
  onToggleStoneCells: () => void;
  preview: boolean;
  onTogglePreview: () => void;
}

/** The zoom, hand, shiny-stones and grid buttons in the corner of the canvas. */
export function CanvasToolbar({ onActualSize, contrast, onContrast, onZoomIn, onZoomOut, onZoomReset, onFitToScreen, panMode, onTogglePanMode, realisticStones, onToggleRealisticStones, showGrid, onToggleGrid, showRulers, onToggleRulers, showStoneCells, onToggleStoneCells, preview, onTogglePreview }: CanvasToolbarProps) {
  const t = useT();
  const [measuring, setMeasuring] = useState(false);
  const [length, setLength] = useState('');
  const mm = Number(length.replace(',', '.'));
  const valid = Number.isFinite(mm) && mm > 0;
  return (
    <div className="absolute right-2 top-2 z-10 flex max-h-[calc(100%-1rem)] max-w-[calc(100%-1rem)] gap-1 overflow-auto rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)]/95 p-1 shadow-md lg:flex-col [&>button]:text-[var(--studio-ink-secondary)] [&>button:hover]:bg-[var(--studio-hover-overlay)] [&>button[aria-pressed=true]]:bg-violet-600 [&>button[aria-pressed=true]]:text-white">
      <Modal open={measuring} titleId="actual-size-title" onClose={() => setMeasuring(false)}>
        <form className="flex w-[min(22rem,93vw)] flex-col gap-4 rounded-lg bg-[var(--studio-surface)] p-5 text-sm text-[var(--studio-ink)]" onSubmit={event => {
          event.preventDefault();
          if (!valid) return;
          onActualSize(200 / mm);
          setMeasuring(false);
        }}>
          <h2 id="actual-size-title" className="font-semibold">{t('Actual size')}</h2>
          <p>{t('Measure this line on the screen with a ruler. Enter its length in millimetres. Repeat after changing display or browser zoom.')}</p>
          <div className="relative mx-auto h-4 w-[200px] border-x border-current" aria-hidden="true"><div className="absolute inset-x-0 top-1/2 border-t border-current" /></div>
          <label>{t('Measured length')} <input aria-label={t('Measured length')} className="w-24 rounded border bg-[var(--studio-well)] p-1" inputMode="decimal" value={length} onChange={event => setLength(event.target.value)} /> mm</label>
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setMeasuring(false)}>{t('Cancel')}</button>
            <button type="submit" className="rounded bg-violet-600 px-3 py-2 text-white disabled:opacity-40" disabled={!valid}>{t('Apply')}</button>
          </div>
        </form>
      </Modal>
      <IconButton size="sm" intent={contrast ? 'active' : 'default'} onClick={onContrast} aria-pressed={contrast} title={t('High contrast')} aria-label={t('High contrast')}>
        <Contrast className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm" onClick={onZoomIn} title={t('Zoom in')} aria-label={t('Zoom in')}>
        <Plus className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm" onClick={onZoomOut} title={t('Zoom out')} aria-label={t('Zoom out')}>
        <Minus className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm" onClick={onZoomReset} title={t('Show all')} aria-label={t('Show all')}>
        <Scan className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm" onClick={onFitToScreen} title={t('Fit the design to the current canvas view')} aria-label={t('Fit design')}>
        <Expand className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm" onClick={() => setMeasuring(true)} title={t('Actual size')} aria-label={t('Actual size')}>
        <Scaling className="h-4 w-4" />
      </IconButton>
      <div className="mx-1 w-px bg-border lg:mx-0 lg:my-1 lg:h-px lg:w-auto" />
      <IconButton size="sm"
        onClick={onTogglePanMode}
        intent={panMode ? 'active' : 'default'}
        title={panMode ? t('Stop moving the view with one finger') : t('Move the view with one finger or the mouse')}
        aria-label={t('Toggle hand tool')}
        aria-pressed={panMode}
      >
        <Hand className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm"
        onClick={onToggleRealisticStones}
        intent={realisticStones ? 'active' : 'default'}
        title={realisticStones ? t('Show flat holes') : t('Show shiny stones')}
        aria-label={t('Toggle shiny stones')}
        aria-pressed={realisticStones}
      >
        <Gem className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm"
        onClick={onTogglePreview}
        intent={preview ? 'active' : 'default'}
        title={preview ? t('Back to the working view') : t('Preview the finished pressing')}
        aria-label={t('Toggle preview')}
        aria-pressed={preview}
      >
        <Eye className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm"
        onClick={onToggleGrid}
        intent={showGrid ? 'active' : 'default'}
        title={showGrid ? t('Hide grid overlay') : t('Show grid overlay')}
        aria-label={t('Toggle grid')}
        aria-pressed={showGrid}
      >
        <Grid2X2 className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm"
        onClick={onToggleRulers}
        intent={showRulers ? 'active' : 'default'}
        title={showRulers ? t('Hide the rulers') : t('Show rulers in millimetres along the canvas')}
        aria-label={t('Toggle rulers')}
        aria-pressed={showRulers}
      >
        <Ruler className="h-4 w-4" />
      </IconButton>
      <IconButton size="sm"
        onClick={onToggleStoneCells}
        intent={showStoneCells ? 'active' : 'default'}
        title={showStoneCells ? t('Hide the squares round the stones') : t('Show a square round each stone and snap the Pen to the free places')}
        aria-label={t('Toggle stone squares')}
        aria-pressed={showStoneCells}
      >
        <Grid3x3 className="h-4 w-4" />
      </IconButton>
    </div>
  );
}
