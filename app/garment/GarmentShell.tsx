'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, Shirt } from 'lucide-react';
import {
  DEFAULT_SHEET_MM,
  GARMENTS,
  GARMENT_SIZES,
  MAX_SHEET_MM,
  checkSheetSeam,
  checkTurnedSeam,
  findFewestPresses,
  countGarment,
  countSizeRun,
  createSheetCuttingSvg,
  mirrorLayout,
  mirrorSheet,
  sheetFileName,
  createRepeatableSheet,
  getGarment,
  getZoneShape,
  getRecommendedHoleDiameter,
  layoutSheetsOnZone,
  packsFor,
  shapeWithOwnMeasures,
  type GarmentId,
  type GarmentSize,
  type SheetPattern,
  type StoneSizeId,
} from '@/src/lib/rhinestone-engine/index';
import { WorkspaceHero, WorkspaceMetricCard, WorkspacePage, WorkspaceSurface, workspaceInputClassName, workspaceSelectClassName } from '../components/workspace/WorkspaceChrome';
import { useT } from '../lib/i18n';
import { readActiveCalibrationProfile } from '../lib/workspaceVault';
import GarmentPhotoPanel from './GarmentPhotoPanel';
import SheetPreview from './SheetPreview';
import { labelAt, outlinePath, seamVerdict, stonesPath, viewBoxFor } from './garmentView';

const PATTERNS: ReadonlyArray<{ id: SheetPattern; label: string }> = [
  { id: 'grid', label: 'Grid (joins are hardest to see)' },
  { id: 'hex', label: 'Offset rows' },
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'scatter', label: 'Scattered' },
];
const DENSITIES = [
  { id: 'dense', label: 'Close together' },
  { id: 'standard', label: 'Medium' },
  { id: 'airy', label: 'Spread out' },
] as const;
const STONE_SIZES: readonly StoneSizeId[] = ['SS6', 'SS8', 'SS10', 'SS12', 'SS16'];

/** A whole number from a text box, kept inside a range; an empty or odd entry falls back to the default. */
function toNumber(value: string, fallback: number, min: number, max: number): number {
  const n = Number(value);
  return value.trim() !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export default function GarmentShell() {
  const t = useT();
  const [garmentId, setGarmentId] = useState<GarmentId>('jeans');
  const [size, setSize] = useState<GarmentSize>('M');
  const [zoneId, setZoneId] = useState('back-pocket');
  const [pattern, setPattern] = useState<SheetPattern>('grid');
  const [density, setDensity] = useState<(typeof DENSITIES)[number]['id']>('standard');
  const [stoneSize, setStoneSize] = useState<StoneSizeId>('SS10');
  const [sheetW, setSheetW] = useState(DEFAULT_SHEET_MM);
  const [sheetH, setSheetH] = useState(DEFAULT_SHEET_MM);
  const [seed, setSeed] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [ownW, setOwnW] = useState('');
  const [ownH, setOwnH] = useState('');
  const [mirrored, setMirrored] = useState(false);
  const [turned, setTurned] = useState(false);
  const [fewestNote, setFewestNote] = useState<{ from: number; to: number } | null>(null);
  const [calibrated, setCalibrated] = useState(false);
  const [quantities, setQuantities] = useState<Partial<Record<GarmentSize, number>>>({ M: 10 });

  // the active calibration is in the browser's storage, so it is read after the page has loaded
  useEffect(() => {
    queueMicrotask(() => setCalibrated(Boolean(readActiveCalibrationProfile()?.approvedAt)));
  }, []);

  const garment = getGarment(garmentId);
  const activeZoneId = garment.zones.some((z) => z.id === zoneId) ? zoneId : garment.zones[0]!.id;
  const zone = garment.zones.find((z) => z.id === activeZoneId)!;

  const built = useMemo(() => {
    try {
      const sheet = createRepeatableSheet({ stoneSize, pattern, densityPreset: density, seed, widthMm: sheetW, heightMm: sheetH });
      return { sheet, error: null as string | null };
    } catch (e) {
      return { sheet: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [stoneSize, pattern, density, seed, sheetW, sheetH]);
  const sheet = built.sheet;

  const baseShape = getZoneShape(garmentId, activeZoneId, size);
  const shape = Number(ownW) > 0 && Number(ownH) > 0 ? shapeWithOwnMeasures(baseShape, Math.min(Number(ownW), 2000), Math.min(Number(ownH), 2000)) : baseShape;

  const plainLayout = sheet ? layoutSheetsOnZone(shape, sheet, { offsetXMm: Math.min(offsetX, sheetW), offsetYMm: Math.min(offsetY, sheetH), turnAlternate: turned }) : null;
  // the other side of the garment: the finished layout seen in a mirror (counts are the same)
  const layout = plainLayout && mirrored ? mirrorLayout(plainLayout, shape.widthMm) : plainLayout;
  const seam = sheet ? checkSheetSeam(sheet) : null;
  const turnedSeam = sheet && turned ? checkTurnedSeam(sheet) : null;
  const garmentCount = sheet ? countGarment(garmentId, size, sheet, undefined, { turnAlternate: turned }) : null;
  const run = sheet ? countSizeRun(garmentId, quantities, sheet, undefined, { turnAlternate: turned }) : null;

  const holeRadius = sheet ? getRecommendedHoleDiameter(sheet.stoneSize, sheet.materialProfileId) / 2 : 1.7;
  const box = viewBoxFor(shape.widthMm, shape.heightMm);
  const allPoints = layout ? layout.presses.flatMap((p) => p.points) : [];
  const verdict = seam ? seamVerdict(seam.ok, seam.meanGapRatio) : null;

  function downloadSheet() {
    if (!sheet) return;
    const file = mirrored ? mirrorSheet(sheet) : sheet;
    const blob = new Blob([createSheetCuttingSvg(file, { uncalibratedOverride: !calibrated })], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = sheetFileName(sheet, mirrored, !calibrated);
    a.click();
    URL.revokeObjectURL(url);
  }

  /** Moves the joins to where this part takes the fewest presses. */
  function useFewestPresses() {
    if (!sheet) return;
    const now = layoutSheetsOnZone(shape, sheet, { offsetXMm: Math.min(offsetX, sheetW), offsetYMm: Math.min(offsetY, sheetH), turnAlternate: turned }).pressCount;
    const best = findFewestPresses(shape, sheet, { turnAlternate: turned });
    setOffsetX(best.offsetXMm);
    setOffsetY(best.offsetYMm);
    setFewestNote({ from: now, to: best.layout.pressCount });
  }

  function chooseGarment(id: GarmentId) {
    setGarmentId(id);
    setZoneId(getGarment(id).zones[0]!.id);
  }

  return (
    <WorkspacePage tone="accent">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <WorkspaceHero
          eyebrow={<><Shirt className="h-4 w-4" aria-hidden="true" /> {t('Cover a garment')}</>}
          title={t('See how many sheets and stones a garment takes')}
          description={t('Pick a garment, a size and a part. The same sheet is pressed again and again, edge to edge, and each press is numbered in the order to work.')}
          tone="accent"
        />

        <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4">
            <WorkspaceSurface className="flex flex-col gap-4 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-ink-muted">{t('Garment')}</h2>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Garment')}>
                {GARMENTS.map((g) => (
                  <button key={g.id} type="button" aria-pressed={g.id === garmentId} onClick={() => chooseGarment(g.id)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${g.id === garmentId ? 'border-accent-500 bg-accent-50 text-accent-700' : 'border-border bg-surface text-ink-secondary hover:bg-surface-raised'}`}>
                    {t(g.label)}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Size')}>
                {GARMENT_SIZES.map((s) => (
                  <button key={s} type="button" aria-pressed={s === size} onClick={() => setSize(s)} className={`min-w-11 rounded-full border px-3 py-1.5 text-sm font-semibold ${s === size ? 'border-accent-500 bg-accent-50 text-accent-700' : 'border-border bg-surface text-ink-secondary hover:bg-surface-raised'}`}>
                    {s}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Part of the garment')}
                <select className={workspaceSelectClassName} value={zone.id} onChange={(e) => setZoneId(e.target.value)}>
                  {garment.zones.map((z) => <option key={z.id} value={z.id}>{t(z.label)}</option>)}
                </select>
              </label>
              <p className="text-sm leading-6 text-ink-secondary">{t(zone.description)}</p>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Own width (mm)')}
                  <input className={workspaceInputClassName} inputMode="numeric" placeholder={String(Math.round(baseShape.widthMm))} value={ownW} onChange={(e) => setOwnW(e.target.value)} />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Own height (mm)')}
                  <input className={workspaceInputClassName} inputMode="numeric" placeholder={String(Math.round(baseShape.heightMm))} value={ownH} onChange={(e) => setOwnH(e.target.value)} />
                </label>
              </div>
              <p className="text-xs leading-5 text-ink-muted">{t('The measures are approximate standard ones. Measure your own garment and type the width and height to use them instead.')}</p>
            </WorkspaceSurface>

            <WorkspaceSurface className="flex flex-col gap-4 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-ink-muted">{t('The sheet')}</h2>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Pattern')}
                <select className={workspaceSelectClassName} value={pattern} onChange={(e) => setPattern(e.target.value as SheetPattern)}>
                  {PATTERNS.map((p) => <option key={p.id} value={p.id}>{t(p.label)}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Spacing')}
                <select className={workspaceSelectClassName} value={density} onChange={(e) => setDensity(e.target.value as (typeof DENSITIES)[number]['id'])}>
                  {DENSITIES.map((d) => <option key={d.id} value={d.id}>{t(d.label)}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Stone size')}
                <select className={workspaceSelectClassName} value={stoneSize} onChange={(e) => setStoneSize(e.target.value as StoneSizeId)}>
                  {STONE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Sheet width (mm)')}
                  <input className={workspaceInputClassName} inputMode="numeric" value={sheetW} onChange={(e) => setSheetW(toNumber(e.target.value, DEFAULT_SHEET_MM, 30, MAX_SHEET_MM))} />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Sheet height (mm)')}
                  <input className={workspaceInputClassName} inputMode="numeric" value={sheetH} onChange={(e) => setSheetH(toNumber(e.target.value, DEFAULT_SHEET_MM, 30, MAX_SHEET_MM))} />
                </label>
              </div>
              {pattern === 'scatter' ? (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Variation')}
                  <input className={workspaceInputClassName} inputMode="numeric" value={seed} onChange={(e) => setSeed(Math.round(toNumber(e.target.value, 1, 1, 9999)))} />
                </label>
              ) : null}
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Move the joins sideways')}: {Math.round(offsetX)} mm
                <input type="range" min={0} max={sheetW} step={5} value={Math.min(offsetX, sheetW)} onChange={(e) => setOffsetX(Number(e.target.value))} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Move the joins down')}: {Math.round(offsetY)} mm
                <input type="range" min={0} max={sheetH} step={5} value={Math.min(offsetY, sheetH)} onChange={(e) => setOffsetY(Number(e.target.value))} />
              </label>
              <button type="button" onClick={useFewestPresses} disabled={!sheet} className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-surface-raised disabled:opacity-50">
                {t('Find the fewest presses')}
              </button>
              {fewestNote ? (
                <p role="status" className="text-xs leading-5 text-ink-muted" data-testid="fewest-note">
                  {fewestNote.to < fewestNote.from ? t('The joins are moved: {to} presses instead of {from}.', fewestNote) : t('This is already the fewest presses for this part: {to}.', fewestNote)}
                </p>
              ) : null}
              <label className="flex items-center gap-2 text-sm font-medium text-ink">
                <input type="checkbox" checked={turned} onChange={(e) => setTurned(e.target.checked)} />
                {t('Turn every second sheet half a turn')}
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-ink">
                <input type="checkbox" checked={mirrored} onChange={(e) => setMirrored(e.target.checked)} />
                {t('The other side (mirror image)')}
              </label>
              {built.error ? <p role="alert" className="text-sm text-warning-700">{built.error}</p> : null}
            </WorkspaceSurface>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <WorkspaceSurface className="p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold text-ink">{t(zone.label)} · {size}</h2>
                <span className="text-sm text-ink-secondary">{Math.round(shape.widthMm)} × {Math.round(shape.heightMm)} mm</span>
              </div>
              <div className="flex justify-center rounded-2xl bg-surface p-3">
                <svg
                  role="img"
                  aria-label={t('The part of the garment with the sheets laid out and numbered')}
                  viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
                  className="max-h-[70vh] w-full"
                  data-testid="garment-view"
                >
                  <path d={outlinePath(shape.outline)} fill="#e8eef6" stroke="#2f6fae" strokeWidth={box.width / 300} />
                  {shape.avoid.map((a) => <path key={a.id} d={outlinePath(a.outline)} fill="#fbd5d5" stroke="#b94a4a" strokeWidth={box.width / 500} />)}
                  {allPoints.length > 0 ? <path d={stonesPath(allPoints, holeRadius)} fill="#b46835" /> : null}
                  {layout?.presses.map((p) => (
                    <g key={p.order}>
                      <rect x={p.xMm} y={p.yMm} width={layout.sheetWidthMm} height={layout.sheetHeightMm} fill="none" stroke="#241f17" strokeOpacity={0.55} strokeWidth={box.width / 400} strokeDasharray={`${box.width / 60} ${box.width / 90}`} />
                      <text x={labelAt(p.xMm, layout.sheetWidthMm, shape.widthMm)} y={labelAt(p.yMm, layout.sheetHeightMm, shape.heightMm)} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(layout.sheetWidthMm, layout.sheetHeightMm, shape.widthMm, shape.heightMm) / 3} fontWeight={700} fill="#241f17" fillOpacity={0.28}>{p.order}</text>
                    </g>
                  ))}
                </svg>
              </div>
              <p className="mt-3 text-xs leading-5 text-ink-muted">{t('Dashed squares are the sheet, numbered in pressing order. Red areas (belt loops, button) are left clear. Where a sheet hangs over the edge, those holes stay empty.')}</p>
            </WorkspaceSurface>

            {layout && sheet ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <WorkspaceMetricCard label={t('Presses')} value={layout.pressCount} description={t('One sheet, cut once, pressed this many times')} />
                <WorkspaceMetricCard label={t('Stones in this part')} value={layout.totalStones} description={t('{n} per whole sheet', { n: sheet.stoneCount })} />
                <WorkspaceMetricCard label={t('Packs to buy')} value={layout.packs} description={t('{n} stones with 10 % spare', { n: layout.stonesToBuy })} />
                <WorkspaceMetricCard label={t('Stones per cm²')} value={sheet.stonesPerCm2.toFixed(1)} description={t('Spacing {mm} mm', { mm: sheet.fittedPitchMm.toFixed(2) })} />
              </div>
            ) : null}

            {seam && verdict ? (
              <WorkspaceSurface className="flex gap-3 p-5">
                {verdict === 'illegal' ? <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning-700" aria-hidden="true" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success-700" aria-hidden="true" />}
                <div>
                  <h2 className="text-base font-semibold text-ink">{t('The joins between sheets')}</h2>
                  <p className="mt-1 text-sm leading-6 text-ink-secondary" data-testid="seam-text">
                    {verdict === 'illegal' ? t('Some stones come too close across a join. Make the sheet or the spacing different.') : null}
                    {verdict === 'even' ? t('The stones across a join are about as far apart as inside the sheet, so the joins should be hard to see.') : null}
                    {verdict === 'lighter-line' ? t('Every stone is a legal distance from the next across a join, but the gap is wider than inside the sheet, so a slightly lighter line may show at each join. A grid hides the joins best.') : null}
                  </p>
                  <p className="mt-1 text-xs text-ink-muted">{t('Shortest distance across a join: {mm} mm', { mm: seam.minAcrossMm.toFixed(2) })}</p>
                </div>
              </WorkspaceSurface>
            ) : null}

            {turnedSeam ? (
              <p className={`rounded-2xl border px-4 py-3 text-sm ${turnedSeam.ok ? 'border-border/80 bg-surface text-ink-secondary' : 'border-warning-500/40 bg-warning-50 text-warning-700'}`} data-testid="turned-seam-text">
                {turnedSeam.ok
                  ? t('Turned sheets: every stone is a legal distance from the next across a join (shortest {mm} mm).', { mm: turnedSeam.minAcrossMm.toFixed(2) })
                  : t('Turned sheets: some stones come too close across a join (shortest {mm} mm). Do not turn the sheets, or change the sheet.', { mm: turnedSeam.minAcrossMm.toFixed(2) })}
              </p>
            ) : null}

            {sheet ? <SheetPreview sheet={sheet} turnAlternate={turned} /> : null}

            {sheet ? (
              <WorkspaceSurface className="flex flex-col gap-2 p-5">
                <h2 className="text-base font-semibold text-ink">{t('The cutting file')}</h2>
                <p className="text-sm leading-6 text-ink-secondary">
                  {t('One file for the sheet: you cut it once and press it {n} times. A cut line runs round the sheet so the flock has the exact size, and its edge is what you line up against the garment or the press before.', { n: layout?.pressCount ?? 0 })}
                  {mirrored ? ` ${t('This is the sheet turned over, for the other side.')}` : ''}
                </p>
                {!calibrated ? <p className="text-sm text-warning-700">{t('No approved calibration yet, so the file is marked as uncalibrated. Calibrate your material before you cut.')}</p> : null}
                <div>
                  <button type="button" onClick={downloadSheet} className="inline-flex items-center gap-2 rounded-full bg-accent-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-700">
                    <Download className="h-4 w-4" aria-hidden="true" />{t('Download the sheet (SVG)')}
                  </button>
                </div>
              </WorkspaceSurface>
            ) : null}

            {garmentCount ? (
              <WorkspaceSurface className="p-5">
                <h2 className="text-base font-semibold text-ink">{t('The whole garment, size {size}', { size })}</h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="text-xs uppercase tracking-[0.12em] text-ink-muted">
                      <tr><th className="py-2 pr-3">{t('Part')}</th><th className="px-3 py-2">{t('Pieces')}</th><th className="px-3 py-2">{t('Presses each')}</th><th className="py-2 pl-3 text-right">{t('Stones')}</th></tr>
                    </thead>
                    <tbody>
                      {garmentCount.zones.map((z) => (
                        <tr key={z.zoneId} className="border-t border-border/60">
                          <td className="py-2 pr-3">{t(z.label)}</td><td className="px-3 py-2">{z.pieces}</td><td className="px-3 py-2">{z.layout.pressCount}</td><td className="py-2 pl-3 text-right tabular-nums">{z.stones}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-border font-semibold">
                        <td className="py-2 pr-3" colSpan={2}>{t('Total')}</td><td className="px-3 py-2">{garmentCount.presses}</td><td className="py-2 pl-3 text-right tabular-nums">{garmentCount.stones}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-sm text-ink-secondary">{t('One garment: {packs} packs of stones with 10 % spare.', { packs: packsFor(garmentCount.stones).packs })}</p>
              </WorkspaceSurface>
            ) : null}

            <WorkspaceSurface className="p-5">
              <h2 className="text-base font-semibold text-ink">{t('A run of garments')}</h2>
              <p className="mt-1 text-sm text-ink-secondary">{t('How many of each size? Counts every part of the garment.')}</p>
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
                {GARMENT_SIZES.map((s) => (
                  <label key={s} className="flex flex-col gap-1 text-sm font-medium text-ink">
                    {s}
                    <input className={workspaceInputClassName} inputMode="numeric" aria-label={t('Number of size {size}', { size: s })} value={quantities[s] ?? 0} onChange={(e) => setQuantities((q) => ({ ...q, [s]: Math.round(toNumber(e.target.value, 0, 0, 10000)) }))} />
                  </label>
                ))}
              </div>
              {run ? (
                <p className="mt-3 text-sm leading-6 text-ink" data-testid="run-summary">
                  {t('{garments} garments need {stones} stones and {presses} presses: buy {packs} packs ({buy} stones with 10 % spare).', { garments: run.garments, stones: run.stones, presses: run.presses, packs: run.packs, buy: run.stonesToBuy })}
                </p>
              ) : null}
            </WorkspaceSurface>

            <GarmentPhotoPanel outline={shape.outline} avoid={shape.avoid} points={allPoints} holeRadiusMm={holeRadius} zoneWidthMm={shape.widthMm} zoneHeightMm={shape.heightMm} />

            <p className="text-xs leading-5 text-ink-muted">{t('The sheet is made so it can be pressed next to a copy of itself. How the joins look on real fabric is not yet tried: test on a scrap first.')}</p>
          </div>
        </div>
      </div>
    </WorkspacePage>
  );
}
