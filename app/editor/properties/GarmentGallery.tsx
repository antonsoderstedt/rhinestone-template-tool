'use client';
import { stoneColourOf } from '../stoneColours';
import { memo, useMemo, useState } from 'react';
import { Download, ArrowRightLeft, RotateCw, Shuffle } from 'lucide-react';
import {
  GARMENT_PRINTS,
  PRINT_GROUPS,
  printDefaults,
  garmentPrint,
} from '@/src/lib/rhinestone-engine/allOver/garmentPrints';
import { canOffset, type PrintDesign, type PrintGroup } from '@/src/lib/rhinestone-engine/allOver/printLibrary';
import {
  getRecommendedHoleDiameter,
  minimumCentreDistance,
  type StoneSizeId,
  type AllOverStyle,
  type RhinestoneTemplate,
} from '@/src/lib/rhinestone-engine/index';
import { useLanguage } from '../../lib/i18n';
import NumericInput from '../controls/NumericInput';
import StoneProfileControl from '../controls/StoneProfileControl';
import { editorSelectClassName } from '../controls/controlStyles';
import type { GridToolState } from '../editorState/types';
import { joinWindow, saveTransferGuide } from './transferGuide';

const labels = {
  denim: ['All-over denim', 'Heltäckande'],
  repeat: ['Seamless prints', 'Sömlösa motiv'],
  bandana: ['Bandana', 'Bandana'],
  trim: ['Borders', 'Bårder'],
  pocket: ['Back pockets', 'Bakfickor'],
};
const button =
  'rounded-md border border-[var(--studio-border)] py-2 px-2 text-xs font-medium text-[var(--studio-ink-secondary)] hover:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400 aria-pressed:bg-violet-500/15 aria-pressed:border-violet-400 aria-pressed:text-[var(--studio-ink)]';
const densities = ['tight', 'standard', 'open'] as const;
type Density = (typeof densities)[number];
export function choosePrint(d: PrintDesign, size: StoneSizeId, density: Density = 'standard'): Partial<GridToolState> {
  const o = printDefaults(d, size, density);
  return {
    mode: 'area',
    areaShape: 'rectangle',
    areaPattern: 'motifs',
    areaStyle: { printId: d.id, accentSize: o.accentSize },
    areaPreset: null,
    areaWidthMm: o.widthMm,
    areaHeightMm: o.heightMm,
    densityPreset: 'custom',
    customSpacingMm: o.pitch,
    stoneSize: size,
  };
}

const Thumb = memo(function Thumb({ design: d }: { design: PrintDesign }) {
  const path = useMemo(() => {
    const o = printDefaults(d, 'SS10');
    if (d.group === 'denim' && d.id !== 'fade') o.widthMm = o.heightMm = Math.max(112, Math.ceil(o.pitch * d.w + 6));
    if (d.group === 'trim') o.widthMm = Math.max(190, Math.ceil(o.pitch * d.w + 6));
    const { stones } = garmentPrint(o);
    const ratio = d.group === 'trim' ? 2 : 1.28;
    const w = d.id === 'fade' ? o.widthMm : Math.max(o.heightMm * ratio, o.widthMm);
    const h = d.id === 'fade' ? o.heightMm : w / ratio;
    const viewBox = [10 + (o.widthMm - w) / 2, 10 + (o.heightMm - h) / 2, w, h].join(' ');
    // One path per colour avoids thousands of DOM nodes. Export uses real circles.
    const layers = new Map<string, string[]>();
    for (const s of stones) {
      const colour = stoneColourOf(s) ?? '#f3f0ff';
      if (!layers.has(colour)) layers.set(colour, []);
      const r = Math.max(w / 300, s.holeDiameterMm * 0.45);
      layers
        .get(colour)!
        .push(
          'M' +
            (s.center.x - r) +
            ' ' +
            s.center.y +
            'a' +
            r +
            ' ' +
            r +
            ' 0 1 0 ' +
            2 * r +
            ' 0a' +
            r +
            ' ' +
            r +
            ' 0 1 0 ' +
            -2 * r +
            ' 0',
        );
    }
    return { viewBox, layers };
  }, [d]);
  return (
    <svg viewBox={path.viewBox} className="w-full rounded bg-[#171724] aspect-[1.4]" aria-hidden>
      {Array.from(path.layers, ([colour, dots]) => (
        <path key={colour} d={dots.join('')} fill={colour} />
      ))}
    </svg>
  );
});

type Props = {
  grid: GridToolState;
  update: (u: Partial<GridToolState>) => void;
  design: PrintDesign;
  template: RhinestoneTemplate | null;
};
export function GarmentGallery({ grid: g, update, design: d, template }: Props) {
  const sv = useLanguage() === 'sv';
  const tr = (en: string, se: string) => (sv ? se : en);
  const [group, setGroup] = useState<PrintGroup>(d.group);
  const size = g.stoneSize,
    style = g.areaStyle;
  const vertical = !!style.printVertical;
  const w = g.areaWidthMm,
    h = g.areaHeightMm;
  const hole = getRecommendedHoleDiameter(size);
  const density = densities.find((k) => printDefaults(d, size, k).pitch === g.customSpacingMm);
  const patch = (s: AllOverStyle) => update({ areaStyle: { ...style, ...s } });
  const current = useMemo(() => {
    if (!w || !h || !g.customSpacingMm) return null;
    try {
      const plan = garmentPrint({
        design: d,
        stoneSize: size,
        accentSize: style.accentSize,
        widthMm: w,
        heightMm: h,
        pitch: g.customSpacingMm,
        scale: style.printScale,
        vertical,
        mirror: style.printMirror,
        offset: style.printOffset,
        seed: g.areaSeed,
      });
      const match =
        template?.metadata?.printId === d.id &&
        plan.stones.length === template.stones.length &&
        plan.stones.every(
          (s, i) =>
            s.center.x === template.stones[i].center.x &&
            s.center.y === template.stones[i].center.y &&
            s.stoneSize === template.stones[i].stoneSize,
        );
      return { ...plan, stones: match ? template.stones : plan.stones, match };
    } catch (e) {
      return String(e instanceof Error ? e.message : e);
    }
  }, [d, size, style, w, h, g.customSpacingMm, vertical, g.areaSeed, template]);
  const copies = useMemo(
    () =>
      current && typeof current !== 'string' && (current.stepX || current.stepY)
        ? joinWindow(current, current.stepX, current.stepY, 115, 73)
        : [],
    [current],
  );
  function setPitch(pitch: number | '', stoneSize = size) {
    const u: Partial<GridToolState> = { stoneSize, customSpacingMm: pitch, densityPreset: 'custom' };
    if (d.group === 'trim' && pitch) {
      const depth = Math.ceil(d.h * pitch * (style.printScale ?? 1) + 6);
      if (vertical) u.areaWidthMm = depth;
      else u.areaHeightMm = depth;
    }
    update(u);
  }
  const single = d.id === 'scarf';
  const mixed = d.id === 'accent' || d.id === 'rain';
  return (
    <section className="space-y-3" data-testid="garment-gallery">
      <select
        aria-label={tr('Collection', 'Kollektion')}
        value={group}
        className={editorSelectClassName}
        onChange={(e) => setGroup(e.target.value as PrintGroup)}
      >
        {PRINT_GROUPS.map((key) => (
          <option key={key} value={key}>
            {labels[key][sv ? 1 : 0]} · {GARMENT_PRINTS.filter((p) => p.group === key).length}
          </option>
        ))}
      </select>
      <div key={group} className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto p-0.5">
        {GARMENT_PRINTS.filter((p) => p.group === group).map((p) => (
          <button
            key={p.id}
            data-testid={'print-' + p.id}
            type="button"
            className={button + ' !p-1'}
            aria-pressed={p.id === d.id}
            onClick={() => {
              const settings = choosePrint(p, size, density ?? 'standard');
              if (p.group === d.group && p.group !== 'trim' && !!p.w === !!d.w && w && h) {
                settings.areaWidthMm = w;
                settings.areaHeightMm = h;
              }
              update(settings);
            }}
          >
            <Thumb design={p} />
            <span className="block my-1 leading-4">{sv ? p.sv : p.en}</span>
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2">
        <strong className="text-sm">{sv ? d.sv : d.en}</strong>
        <button
          type="button"
          className="text-xs underline underline-offset-2"
          onClick={() => update(choosePrint(d, size))}
        >
          {tr('Reset pattern', 'Återställ mönster')}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <StoneProfileControl
          value={size}
          label={tr('Stone', 'Sten')}
          onChange={(s) =>
            setPitch(
              density
                ? printDefaults(d, s, density).pitch
                : Math.max(minimumCentreDistance(s), Number(g.customSpacingMm) - hole + getRecommendedHoleDiameter(s)),
              s,
            )
          }
        />
        {mixed ? (
          <label className="flex flex-col gap-1.5">
            <span className="text-xs uppercase tracking-wider">{tr('Accent', 'Accent')}</span>
            <select
              className={editorSelectClassName}
              aria-label={tr('Accent', 'Accent')}
              value={style.accentSize === size ? '' : (style.accentSize ?? '')}
              onChange={(e) => patch({ accentSize: (e.target.value as StoneSizeId) || undefined })}
            >
              <option value="">{tr('One size', 'En storlek')}</option>
              {['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20']
                .filter((s) => s !== size)
                .map((s) => (
                  <option key={s}>{s}</option>
                ))}
            </select>
          </label>
        ) : null}
        <NumericInput
          label={tr('Base gap', 'Grundgap')}
          unit="mm"
          step={0.1}
          min={minimumCentreDistance(size) - hole}
          max={60}
          value={g.customSpacingMm === '' ? '' : Number((g.customSpacingMm - hole).toFixed(3))}
          onChange={(n) => setPitch(n === '' ? '' : Math.max(hole + 0.001, n + hole))}
        />
      </div>
      <div className="flex gap-1">
        {densities.map((k, i) => (
          <button
            type="button"
            className={button + ' flex-1'}
            key={k}
            aria-pressed={density === k}
            onClick={() => setPitch(printDefaults(d, size, k).pitch)}
          >
            {(sv ? ['Tät', 'Normal', 'Luftig'] : ['Dense', 'Regular', 'Airy'])[i]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <NumericInput
          label={single ? tr('Side', 'Sida') : tr('Width', 'Bredd')}
          unit="mm"
          min={10}
          max={2000}
          value={w}
          onChange={(n) => update(single ? { areaWidthMm: n, areaHeightMm: n } : { areaWidthMm: n })}
        />
        {!single && (
          <NumericInput
            label={tr('Height', 'Höjd')}
            unit="mm"
            min={10}
            max={2000}
            value={h}
            onChange={(n) => update({ areaHeightMm: n })}
          />
        )}
      </div>
      {canOffset(d.id) && (
        <div className="flex gap-1">
          {[false, true].map((f) => (
            <button
              type="button"
              className={button + ' flex-1'}
              key={String(f)}
              aria-pressed={!!style.printOffset === f}
              onClick={() => patch({ printOffset: f })}
            >
              {f ? tr('Offset rows', 'Förskjutna rader') : tr('Whole motifs', 'Hela motiv')}
            </button>
          ))}
        </div>
      )}
      {d.w > 0 && d.group !== 'denim' && (
        <label className="block text-xs">
          {tr('Motif scale', 'Motivstorlek')} · {Math.round(100 * (style.printScale ?? 1))}%
          <input
            className="block w-full mt-2 accent-violet-500"
            type="range"
            min={1}
            max={d.id === 'checker' ? 2.4 : 2.5}
            step={d.id === 'checker' ? 0.2 : 0.05}
            value={style.printScale ?? 1}
            onChange={(e) => {
              const printScale = Number(e.target.value);
              const depth = Math.ceil(d.h * Number(g.customSpacingMm) * printScale + 6);
              update({
                areaStyle: { ...style, printScale },
                ...(d.group === 'trim' ? (vertical ? { areaWidthMm: depth } : { areaHeightMm: depth }) : {}),
              });
            }}
          />
        </label>
      )}
      {d.group === 'trim' && (
        <button
          type="button"
          className={button}
          aria-pressed={vertical}
          onClick={() => update({ areaWidthMm: h, areaHeightMm: w, areaStyle: { ...style, printVertical: !vertical } })}
        >
          <RotateCw size={14} className="inline" /> {tr('Vertical strip', 'Lodrät bård')}
        </button>
      )}
      {d.group === 'pocket' && (
        <button
          type="button"
          className={button}
          aria-pressed={!!style.printMirror}
          onClick={() => patch({ printMirror: !style.printMirror })}
        >
          <ArrowRightLeft size={14} className="inline" /> {tr('Mirror', 'Spegelvänd')}
        </button>
      )}
      {['dust', 'rain', 'fade'].includes(d.id) && (
        <button type="button" className={button} onClick={() => update({ areaSeed: g.areaSeed + 1 })}>
          <Shuffle size={14} className="inline" /> {tr('Shuffle', 'Blanda om')}
        </button>
      )}
      {typeof current === 'string' || !current ? (
        <p role="alert" className="text-sm text-amber-600">
          {tr('Adjust dimensions or gap', 'Justera mått eller avstånd')} · {current}
        </p>
      ) : (
        <div className="text-xs leading-5 space-y-2 bg-[var(--studio-well)] rounded-lg p-3" data-testid="print-info">
          <p>
            {current.stones.length} {tr('stones', 'stenar')} · {tr('Base pitch', 'Grundsteg')}{' '}
            {+current.pitch.toFixed(3)} mm
          </p>
          {mixed && (
            <p>
              {[...new Set(current.stones.map((s) => s.stoneSize))]
                .map((k) => current.stones.filter((s) => s.stoneSize === k).length + ' × ' + k)
                .join(' · ')}
            </p>
          )}
          {current.pitch > Number(g.customSpacingMm) + 0.001 && (
            <p>
              {tr(
                'Spacing increased for safe hole clearance.',
                'Avståndet ökades för att lämna material mellan hålen.',
              )}
            </p>
          )}
          {(single || (mixed && style.accentSize && style.accentSize !== size)) && (
            <p>
              {tr(
                'Use Split across mats for separate SVGs and placement offsets.',
                'Välj Dela upp på flera mattor för separata SVG-filer och placeringsmått.',
              )}
            </p>
          )}
          {current.stepX || current.stepY ? (
            <>
              <p className="font-semibold">
                {tr('Move next transfer', 'Flytta nästa tejp')}
                <br />
                {current.stepX ? '→ ' + current.stepX + ' mm ' : ''}
                {current.stepY ? '↓ ' + current.stepY + ' mm' : ''}
              </p>
              {copies.length > 0 && (
                <svg
                  viewBox="-57.5 -36.5 115 73"
                  className="w-full bg-[#181822] rounded"
                  aria-label={tr('Join detail', 'Förstoring av skarv')}
                  role="img"
                >
                  {copies.map((p, i) => (
                    <circle key={i} cx={p.x} cy={p.y} r={p.r} fill={p.first ? '#ae95ff' : '#eff4ff'} />
                  ))}
                </svg>
              )}
              <p>
                {copies.length > 0 && tr('Purple marks the first transfer. ', 'Lila visar första tejpen. ')}
                {tr(
                  'Measure from the same stone on each copy. Keep the orientation and pattern fixed.',
                  'Mät från samma sten på varje kopia. Behåll riktningen och samma mönstervariant.',
                )}
              </p>
              <button
                type="button"
                data-testid="print-guide"
                className={button + ' w-full disabled:opacity-50'}
                disabled={!current.match}
                onClick={() => saveTransferGuide(current, sv, d.id)}
              >
                <Download size={14} className="inline" /> {tr('A4 alignment guide', 'Passningsguide A4')}
              </button>
              <p>
                {tr(
                  'Open the HTML file and print at 100%. Export the unedited pattern separately as SVG.',
                  'Öppna HTML-filen och skriv ut i 100 %. Exportera det oredigerade mönstret separat som SVG.',
                )}
              </p>
            </>
          ) : (
            <p>
              {d.id === 'fade'
                ? tr(
                    'One continuous fade. Choose Split across mats when exporting the entire leg.',
                    'En sammanhängande toning. Välj Dela upp på flera mattor vid export av hela benet.',
                  )
                : tr(
                    'Single motif. Leave a seam allowance when measuring.',
                    'Enskilt motiv. Räkna bort sömsmånen när du mäter.',
                  )}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
