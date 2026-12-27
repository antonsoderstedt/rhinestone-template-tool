'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, History, X } from 'lucide-react';
import { loadOutlineFont } from '@/src/lib/rhinestone-engine/index';
import { useLanguage } from '../lib/i18n';
import { createHtvTextLayer, type HtvGarmentState, type HtvTextLayer, type HtvState } from './HtvState';
import { computePolylinesBounds, polylinesToPathD } from './htvGeometry';
import { layoutHtvTextLayer, textLayoutKey } from './htvTextLayout';
import { getHtvColor } from './htvMaterialCatalog';
import { getPlacementZoneSizeMm } from './htvPlacementZones';
import { listHtvDrafts } from './useHtvDraft';

const styles = [
  { fontId: 'archivo-black', sv: 'Fet', en: 'Bold', curveAmount: 0, letterSpacingMm: 1.5 },
  { fontId: 'black-ops-varsity', sv: 'Båge', en: 'Arch', curveAmount: 38, letterSpacingMm: 2 },
  { fontId: 'lilita-bubble', sv: 'Bubbla', en: 'Bubble', curveAmount: 0, letterSpacingMm: 1 },
  { fontId: 'bitter-slab', sv: 'Seriff', en: 'Serif', curveAmount: 0, letterSpacingMm: 3 },
];
const inks = ['black', 'navy', 'neon-pink', 'red', 'gold', 'purple-glitter'].map(getHtvColor);
const colourNames = ['Svart', 'Marinblå', 'Neonrosa', 'Röd', 'Guld', 'Lila glitter'];
type Preview = { key: string; path: string; width: number; height: number };
type Props = {
  hidden?: boolean;
  garment: HtvGarmentState;
  onPlace: (layer: HtvTextLayer) => void;
  onClose: () => void;
  onRestore?: (state: HtvState) => void;
};

/** The preview uses the same outlines as the final editable vinyl layer. Only the current measurement can be placed. */
export default function HtvLettering({ hidden, garment, onPlace, onClose, onRestore }: Props) {
  const sv = useLanguage() === 'sv';
  const [drafts, setDrafts] = useState<ReturnType<typeof listHtvDrafts>>([]);
  const allowDraft = Boolean(onRestore);
  useEffect(() => {
    if (allowDraft) queueMicrotask(() => setDrafts(listHtvDrafts()));
  }, [allowDraft]);
  const [input, setInput] = useState('Habibi');
  const [style, setStyle] = useState(styles[0]!);
  const [ink, setInk] = useState(inks[1]!);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState('');
  const zone = getPlacementZoneSizeMm(garment.type, garment.placementZone, garment.size);
  const [requested, setTarget] = useState(180);
  const target = Math.min(requested, zone.widthMm);
  const text = input.trim();
  const layer = useMemo(() => createHtvTextLayer({
    id: 'preview', name: text, text, fontId: style.fontId, align: 'center',
    curveAmount: style.curveAmount, letterSpacingMm: style.letterSpacingMm, placementId: garment.placementZone,
  }), [text, style, garment.placementZone]);
  const key = textLayoutKey(layer);
  useEffect(() => {
    if (!layer.text) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { font } = await loadOutlineFont(layer.fontId);
        if (!font || Array.from(layer.text).some((c) => !font.charToGlyphIndex(c))) throw new Error('Unsupported glyph');
        const lines = await layoutHtvTextLayer(layer);
        if (!lines?.length) throw new Error('No outlines');
        const { width, height } = computePolylinesBounds(lines);
        if (!cancelled) setPreview({ key, path: polylinesToPathD(lines), width, height });
      } catch {
        if (!cancelled) setFailed(key);
      }
    }, 90);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [layer, key]);
  // Keep the user's name, style and width when briefly switching to the garment or 3D.
  if (hidden) return null;
  const ready = preview?.key === key && preview.width > 0 && preview.height > 0 ? preview : null;
  const scale = ready ? Math.min(target / ready.width, zone.heightMm / ready.height, 30) : 0;
  const valid = scale >= 0.05;
  return (
    <div className="absolute inset-0 z-10 flex overflow-auto bg-[var(--studio-well)] p-3 text-[var(--studio-ink)] sm:p-5">
      <form className="m-auto w-full max-w-[410px] space-y-3 rounded-2xl border border-[var(--studio-border)] bg-[var(--studio-surface)] p-4 text-sm shadow-sm sm:p-5"
        onSubmit={(event) => { event.preventDefault(); if (valid) onPlace({ ...layer, scale, colorId: ink.id }); }}
        onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{sv ? 'Skapa ett namntryck' : 'Design a name print'}</h2>
          <button type="button" className="rounded-full p-2 hover:bg-[var(--studio-well)]" onClick={onClose} aria-label={sv ? 'Visa fri arbetsyta' : 'Show free canvas'}><X size={17} /></button>
        </div>
        <div className="flex h-[clamp(88px,15vh,150px)] items-center justify-center rounded-xl bg-[#f2efea] p-5 text-center text-sm text-[#383647]">
          {ready ? <svg className="h-full w-full" aria-label={text} viewBox={`${-ready.width / 2} ${-ready.height / 2} ${ready.width} ${ready.height}`}>
            <path fill={ink.hex} d={ready.path} />
          </svg> : !text ? (sv ? 'Skriv ditt namn nedan' : 'Enter a name below') : failed === key ? (sv ? 'Kontrollera tecknen eller välj ett annat typsnitt.' : 'Check the characters or try another font.') : '…'}
        </div>
        <input aria-label={sv ? 'Namn eller kort text' : 'Name or short text'} maxLength={40} value={input} onFocus={(event) => event.target.select()} onChange={(event) => setInput(event.target.value)} className="w-full rounded-lg border border-[var(--studio-border)] bg-[var(--studio-well)] px-3 py-2 text-base" />
        <div className="flex flex-wrap gap-1">
          {styles.map((item) => <button key={item.fontId} type="button" aria-pressed={style === item} onClick={() => setStyle(item)}
            className="flex-1 rounded-lg bg-[var(--studio-well)] px-2 py-2 text-xs font-medium aria-pressed:bg-[#4d36be] aria-pressed:text-white">
            {sv ? item.sv : item.en}
          </button>)}
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 py-1">
          {inks.map((swatch, i) => <button type="button" key={swatch.id} aria-label={sv ? colourNames[i] : swatch.name} title={sv ? colourNames[i] : swatch.name}
            aria-pressed={ink === swatch} onClick={() => setInk(swatch)} style={{ backgroundColor: swatch.hex }}
            className="size-7 rounded-full outline-offset-2 aria-pressed:outline-2 aria-pressed:outline-[var(--studio-ink)]" />)}
        </div>
        <label className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
          {sv ? 'Maxbredd' : 'Max. width'} {target} mm
          <span className="text-[var(--studio-ink-muted)]">{sv ? 'Tryckyta' : 'Print area'} {zone.widthMm} × {zone.heightMm} mm</span>
          <input type="range" min={20} max={zone.widthMm} step={1} value={target} onChange={(event) => setTarget(Number(event.target.value))} className="w-full accent-[#6144da]" />
        </label>
        <button type="submit" disabled={!valid} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5538c7] px-3 py-3 text-sm font-medium text-white hover:bg-[#4129a5] disabled:opacity-50">
          {sv ? 'Lägg till' : 'Place text'} {ready && valid && `· ${Math.round(ready.width * scale)} × ${Math.round(ready.height * scale)} mm`} <ArrowRight size={16} />
        </button>
        <p className="text-center text-xs text-[var(--studio-ink-muted)]">{ready && !valid ? (sv ? 'Öka bredden eller korta texten.' : 'Increase the width or shorten the text.') : (sv ? 'Du kan ändra text, färg och mått efteråt.' : 'Text, colour and size stay editable.')}</p>
        {drafts.length > 0 && onRestore && (
          <div className="max-h-36 overflow-y-auto border-t border-[var(--studio-border)]">
            {drafts.map(({ key, state, saved }) => (
              <button type="button" key={key} onClick={() => onRestore(state)} className="flex w-full items-center gap-2 py-2 text-left hover:underline">
                <History size={16} className="shrink-0" />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{sv ? 'Öppna lokalt utkast' : 'Open local draft'} · {state.projectName}</span>
                  <span className="block truncate text-xs text-[var(--studio-ink-secondary)]">
                    {state.layers[0]?.name} · {state.layers.length} {sv ? 'lager' : state.layers.length === 1 ? 'layer' : 'layers'}
                    {saved > 0 && ' · ' + new Date(saved).toLocaleString(sv ? 'sv-SE' : 'en-GB')}
                  </span>
                </span>
              </button>
            ))}
          </div>
        )}
      </form>
    </div>
  );
}
