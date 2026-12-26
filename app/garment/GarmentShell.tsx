'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Download, Shirt } from 'lucide-react';
import {
  DEFAULT_SHEET_MM,
  GARMENTS,
  GARMENT_SIZES,
  MAX_SHEET_MM,
  checkSheetSeam,
  checkTurnedSeam,
  findFewestPresses,
  mirrorShape,
  createSheetCuttingSvg,
  mirrorLayout,
  mirrorSheet,
  sheetFileName,
  createRepeatableSheet,
  getGarment,
  getStoneSizeProfile,
  getZoneShape,
  layoutSheetsOnZone,
  packsFor,
  shapeWithOwnMeasures,
  type GarmentId,
  type SheetPattern,
  type StoneSizeId,
} from '@/src/lib/rhinestone-engine/index';
import { WorkspaceMetricCard, WorkspacePage, WorkspaceSurface, workspaceInputClassName, workspaceSelectClassName } from '../components/workspace/WorkspaceChrome';
import { useLanguage, useT } from '../lib/i18n';
import { useActiveCalibration } from '../lib/useActiveCalibration';
import { measuredHoles, coversTemplate } from '@/src/lib/rhinestone-engine/profiles/productionCalibration';
import GarmentPhotoPanel from './GarmentPhotoPanel';
import SheetPreview from './SheetPreview';
import { AREA_STARTS, measurement, type AreaId, type PlanSettings } from './measuredPlans';
import { countedGarment, countedRun, pressRotation, printArea } from './planGeometry';
import { ProductionCheck } from '../components/ProductionCheck';
import StudioToolSearch, { toolLink } from '../components/StudioToolSearch';
import PlanShelf from './PlanShelf';
import FabricView, { FABRICS } from './FabricView';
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

type WorkingPlan = Omit<PlanSettings, 'sheetW' | 'sheetH'> & { sheetW: string; sheetH: string };

const initial: WorkingPlan = {
  garmentId: 'jeans', size: 'M', zoneId: 'back-pocket', areaId: null, ownW: '', ownH: '',
  pattern: 'grid', density: 'standard', stoneSize: 'SS10', sheetW: String(DEFAULT_SHEET_MM), sheetH: String(DEFAULT_SHEET_MM),
  seed: 1, offsetX: 0, offsetY: 0, mirrored: false, turned: false, quantities: { M: 10 }, copies: 1,
};

function sheetSide(input: string) {
  const side = measurement(input, 0);
  return side !== null && side >= 30 && side <= MAX_SHEET_MM ? side : null;
}

export default function GarmentShell() {
  const t = useT();
  const sv = useLanguage() === 'sv';
  const [plan, setPlan] = useState(initial);
  const { garmentId, size, zoneId, areaId, pattern, density, stoneSize, ownW, ownH, seed, mirrored, turned, quantities, copies } = plan;
  const [fewestNote, setFewestNote] = useState<{ from: number; to: number } | null>(null);
  const [press, setPress] = useState(0);
  const [fabric, setFabric] = useState<(typeof FABRICS)[number] | null>(null);
  const profile = useActiveCalibration();
  const holeDiameterMm = measuredHoles(profile).get(stoneSize);
  const garment = getGarment(garmentId);
  const zone = garment.zones.find((z) => z.id === zoneId)!;
  const area = AREA_STARTS.find((item) => item.id === areaId);
  const title = area ? (sv ? area.sv : area.en) : `${t(garment.label)} · ${t(zone.label)} · ${size}`;
  const sheetW = sheetSide(plan.sheetW);
  const sheetH = sheetSide(plan.sheetH);
  const offsetX = Math.min(plan.offsetX, sheetW ?? 0);
  const offsetY = Math.min(plan.offsetY, sheetH ?? 0);

  function change(patch: Partial<WorkingPlan>) {
    setPlan((current) => ({ ...current, ...patch }));
    setPress(0);
    setFewestNote(null);
  }
  function changeArea(patch: Partial<WorkingPlan>) {
    change({ ...patch, ownW: '', ownH: '', offsetX: 0, offsetY: 0 });
  }

  const built = useMemo(() => {
    if (!sheetW || !sheetH) return { sheet: null, error: sv ? `Ange arkmått mellan 30 och ${MAX_SHEET_MM} mm.` : `Sheet sides must be between 30 and ${MAX_SHEET_MM} mm.` };
    try {
      const sheet = createRepeatableSheet({ holeDiameterMm, stoneSize, pattern, densityPreset: density, seed, widthMm: sheetW, heightMm: sheetH });
      return { sheet, error: null as string | null };
    } catch (e) {
      return { sheet: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [stoneSize, pattern, density, seed, sheetW, sheetH, holeDiameterMm, sv]);
  const sheet = built.sheet;
  const calibrated = !!sheet && coversTemplate(sheet.template, profile, sheet.materialProfileId);
  const baseShape = useMemo(() => area ? printArea(area) : getZoneShape(garmentId, zoneId, size), [area, garmentId, zoneId, size]);
  const width = measurement(ownW, baseShape.widthMm);
  const height = measurement(ownH, baseShape.heightMm);
  const valid = width !== null && height !== null;
  const measuredShape = useMemo(() => width && height ? shapeWithOwnMeasures(baseShape, width, height) : baseShape, [baseShape, width, height]);
  const shape = useMemo(() => mirrored ? mirrorShape(measuredShape) : measuredShape, [measuredShape, mirrored]);
  const layout = useMemo(() => {
    if (!sheet || !valid) return null;
    const original = layoutSheetsOnZone(measuredShape, sheet, { offsetXMm: offsetX, offsetYMm: offsetY, turnAlternate: turned });
    return mirrored ? mirrorLayout(original, measuredShape.widthMm) : original;
  }, [sheet, valid, measuredShape, offsetX, offsetY, turned, mirrored]);
  const file = useMemo(() => sheet && mirrored ? mirrorSheet(sheet) : sheet, [sheet, mirrored]);
  const seam = useMemo(() => file ? checkSheetSeam(file) : null, [file]);
  const turnedSeam = useMemo(() => file && turned ? checkTurnedSeam(file) : null, [file, turned]);
  const garmentCount = useMemo(() => sheet && layout && !area ? countedGarment(garmentId, size, sheet, zoneId, layout, turned) : null, [area, size, garmentId, zoneId, layout, sheet, turned]);
  const run = useMemo(() => sheet && garmentCount ? countedRun(garmentCount, quantities, sheet, turned) : null, [sheet, garmentCount, turned, quantities]);
  const holeRadius = (sheet?.template.stones[0]?.holeDiameterMm ?? 3.4) / 2;
  const box = viewBoxFor(shape.widthMm, shape.heightMm);
  const allPoints = useMemo(() => layout?.presses.flatMap((p) => p.points) ?? [], [layout]);
  const allHoles = useMemo(() => stonesPath(allPoints, holeRadius), [allPoints, holeRadius]);
  const verdict = seam ? seamVerdict(seam.ok, seam.meanGapRatio) : null;
  const canCut = !!layout?.totalStones && seam?.ok === true && turnedSeam?.ok !== false;
  const active = layout?.presses[press - 1];
  const repeated = layout ? packsFor(layout.totalStones * copies) : null;

  function downloadSheet() {
    if (!file || !sheet || !canCut) return;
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
    if (!sheet || !layout) return;
    const now = layout.pressCount;
    const best = findFewestPresses(measuredShape, sheet, { turnAlternate: turned });
    if (best.layout.pressCount > now && now > 0) return setFewestNote({ from: now, to: now });
    change({ offsetX: best.offsetXMm, offsetY: best.offsetYMm });
    setFewestNote({ from: now, to: best.layout.pressCount });
  }

  function chooseGarment(id: GarmentId) {
    changeArea({ areaId: null, garmentId: id, zoneId: getGarment(id).zones[0]!.id });
  }

  return (
    <WorkspacePage tone="accent">
      <div data-tool-scope="" className="mx-auto flex w-full max-w-6xl flex-col gap-6">
        <header className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink">
              <Shirt className="size-6 text-accent-600" aria-hidden="true" />
              {sv ? 'Planera pressningen' : 'Plan your transfers'}
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-ink-secondary">{t('Pick a garment, a size and a part. The same sheet is pressed again and again, edge to edge, and each press is numbered in the order to work.')}</p>
            <StudioToolSearch compact={false} examples={sv ? 'egna mått, skarvar, plaggfoto' : 'measurements, joins, photo'} />
          </div>
          <PlanShelf title={title} settings={{ ...plan, sheetW: sheetW ?? 0, sheetH: sheetH ?? 0, offsetX, offsetY }} enabled={!!layout}
            load={(stored) => change({ ...stored, sheetW: String(stored.sheetW), sheetH: String(stored.sheetH) })} />
        </header>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
          <div className="flex flex-col gap-4 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto lg:pr-1">
            <WorkspaceSurface className="flex flex-col gap-4 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-ink-muted" tabIndex={-1} {...toolLink('Välj plagg och storlek', 'Choose garment and size', 'tröja byxor modell jeans t-shirt storlekar')}>{t('Garment')}</h2>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Garment')}>
                {GARMENTS.map((g) => (
                  <button key={g.id} type="button" aria-pressed={!area && g.id === garmentId} onClick={() => chooseGarment(g.id)} className={`rounded-full border px-4 py-2 text-sm font-semibold ${!area && g.id === garmentId ? 'border-accent-500 bg-accent-50 text-accent-700' : 'border-border bg-surface text-ink-secondary hover:bg-surface-raised'}`}>
                    {t(g.label)}
                  </button>
                ))}
                <button type="button" aria-pressed={!!area} {...toolLink('Fler tryckytor', 'More print areas', 'tote bag väska tygkasse accessoarer')} onClick={() => changeArea({ areaId: 'tote' })}
                  className="rounded-full border border-border px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-surface-raised aria-pressed:border-accent-500 aria-pressed:bg-accent-50 aria-pressed:text-accent-700">
                  {sv ? 'Fler ytor' : 'More areas'}
                </button>
              </div>
              {area ? (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {sv ? 'Tryckyta' : 'Print area'}
                  <select className={workspaceSelectClassName} value={area.id} {...toolLink('Välj tryckyta', 'Pick a print area', 'område')} onChange={(e) => changeArea({ areaId: e.target.value as AreaId })}>
                    {AREA_STARTS.map((item) => <option key={item.id} value={item.id}>{sv ? item.sv : item.en}</option>)}
                  </select>
                  <span className="text-xs font-normal text-ink-muted">{sv ? 'Exempel på en fri tryckyta. Mät mellan sömmar och fickor.' : 'Example printable panel. Measure between seams and pockets.'}</span>
                </label>
              ) : <>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('Size')}>
                {GARMENT_SIZES.map((s) => (
                  <button key={s} type="button" aria-pressed={s === size} onClick={() => changeArea({ size: s })} className={`min-w-11 rounded-full border px-3 py-1.5 text-sm font-semibold ${s === size ? 'border-accent-500 bg-accent-50 text-accent-700' : 'border-border bg-surface text-ink-secondary hover:bg-surface-raised'}`}>
                    {s}
                  </button>
                ))}
              </div>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Part of the garment')}
                <select className={workspaceSelectClassName} value={zone.id} {...toolLink('Del av plagget', 'Garment part', 'ärmar rygg ficka bakficka byxa sleeve pocket')} onChange={(e) => changeArea({ zoneId: e.target.value })}>
                  {garment.zones.map((z) => <option key={z.id} value={z.id}>{t(z.label)}</option>)}
                </select>
              </label>
              <p className="text-sm leading-6 text-ink-secondary">{t(zone.description)}</p>
              </>}
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Own width (mm)')}
                  <input className={workspaceInputClassName} inputMode="decimal" aria-invalid={width === null} {...toolLink('Egna mått på plagget', 'Garment measurements', 'höjd bredd egen storlek mm sömmar own width height')} placeholder={String(Math.round(baseShape.widthMm))} value={ownW} onChange={(e) => change({ ownW: e.target.value })} />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Own height (mm)')}
                  <input className={workspaceInputClassName} inputMode="decimal" aria-invalid={height === null} placeholder={String(Math.round(baseShape.heightMm))} value={ownH} onChange={(e) => change({ ownH: e.target.value })} />
                </label>
              </div>
              {!valid ? <p role="alert" className="text-sm text-warning-700">{sv ? 'Ange mått mellan 10 och 2 000 mm.' : 'Enter a dimension from 10 to 2,000 mm.'}</p> : null}
              {ownW || ownH ? <button className="self-start text-sm font-medium text-accent-700 underline" type="button" onClick={() => changeArea({})}>{sv ? 'Återställ måtten' : 'Reset measurements'}</button>
                : !area && <p className="text-xs leading-5 text-ink-muted">{t('The measures are approximate standard ones. Measure your own garment and type the width and height to use them instead.')}</p>}
            </WorkspaceSurface>

            <WorkspaceSurface className="flex flex-col gap-4 p-5">
              <h2 className="text-sm font-semibold uppercase tracking-[0.16em] text-ink-muted">{t('The sheet')}</h2>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Pattern')}
                <select className={workspaceSelectClassName} value={pattern} {...toolLink('Mönster på arket', 'Sheet pattern', 'rutnät strössel diagonalt hex rader all over grid scatter')} onChange={(e) => change({ pattern: e.target.value as SheetPattern })}>
                  {PATTERNS.map((p) => <option key={p.id} value={p.id}>{t(p.label)}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Spacing')}
                <select className={workspaceSelectClassName} value={density} {...toolLink('Avstånd mellan stenar', 'Stone spacing', 'täthet gles tät fyllning density gap')} onChange={(e) => change({ density: e.target.value as PlanSettings['density'] })}>
                  {DENSITIES.map((d) => <option key={d.id} value={d.id}>{t(d.label)}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Stone size')}
                <select className={workspaceSelectClassName} value={stoneSize} {...toolLink('Stenstorlek', 'Stone size', 'ss6 ss8 ss10 ss12 ss16 strass')} onChange={(e) => change({ stoneSize: e.target.value as StoneSizeId })}>
                  {STONE_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Sheet width (mm)')}
                  <input className={workspaceInputClassName} inputMode="decimal" aria-invalid={!sheetW} {...toolLink('Arkets mått', 'Sheet dimensions', 'arkstorlek arkmått matta höjd bredd längd width height cricut')} value={plan.sheetW} onChange={(e) => change({ sheetW: e.target.value, offsetX: 0 })} />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Sheet height (mm)')}
                  <input className={workspaceInputClassName} inputMode="decimal" aria-invalid={!sheetH} value={plan.sheetH} onChange={(e) => change({ sheetH: e.target.value, offsetY: 0 })} />
                </label>
              </div>
              <div className="flex flex-wrap gap-1">
                {[[150, 150], [290, 290], [290, 590]].map(([w, h]) =>
                  <button type="button" className="rounded-full border border-border px-2.5 py-1.5 text-xs aria-pressed:border-accent-500 aria-pressed:bg-accent-50 aria-pressed:text-accent-700"
                    key={h} aria-pressed={sheetW === w && sheetH === h} onClick={() => change({ sheetW: String(w), sheetH: String(h), offsetX: 0, offsetY: 0 })}>
                    {w} × {h}
                  </button>
                )}
              </div>
              {pattern === 'scatter' ? (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  {t('Variation')}
                  <input className={workspaceInputClassName} inputMode="numeric" value={seed} onChange={(e) => change({ seed: Math.round(toNumber(e.target.value, 1, 1, 9999)) })} />
                </label>
              ) : null}
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Move the joins sideways')}: {offsetX.toFixed(1)} mm
                <input type="range" min={0} max={sheetW ?? 0} {...toolLink('Flytta skarvarna', 'Move the joins', 'sömmar justera förskjut offset')} step={0.1} value={offsetX} onChange={(e) => change({ offsetX: Number(e.target.value) })} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {t('Move the joins down')}: {offsetY.toFixed(1)} mm
                <input type="range" min={0} max={sheetH ?? 0} step={0.1} value={offsetY} onChange={(e) => change({ offsetY: Number(e.target.value) })} />
              </label>
              <button type="button" onClick={useFewestPresses} {...toolLink('Färre pressningar', 'Fewer presses', 'minska antal optimera hitta minsta lägsta fewest')} disabled={!layout} className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-semibold text-ink-secondary hover:bg-surface-raised disabled:opacity-50">
                {t('Find the fewest presses')}
              </button>
              {fewestNote ? (
                <p role="status" className="text-xs leading-5 text-ink-muted" data-testid="fewest-note">
                  {fewestNote.to < fewestNote.from ? t('The joins are moved: {to} presses instead of {from}.', fewestNote) : t('This is already the fewest presses for this part: {to}.', fewestNote)}
                </p>
              ) : null}
              <label className="flex items-center gap-2 text-sm font-medium text-ink">
                <input type="checkbox" checked={turned} {...toolLink('Vänd vartannat ark', 'Turn alternate sheets', 'vrid rotera rotate')} onChange={(e) => change({ turned: e.target.checked })} />
                {t('Turn every second sheet half a turn')}
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-ink">
                <input type="checkbox" checked={mirrored} {...toolLink('Spegelvänd andra sidan', 'Mirror the other side', 'spegla höger vänster')} onChange={(e) => change({ mirrored: e.target.checked })} />
                {t('The other side (mirror image)')}
              </label>
              {built.error ? <p role="alert" className="text-sm text-warning-700">{built.error}</p> : null}
            </WorkspaceSurface>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <WorkspaceSurface className="p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold text-ink">{title}</h2>
                <span className="text-sm text-ink-secondary">{valid ? `${Number(shape.widthMm.toFixed(2))} × ${Number(shape.heightMm.toFixed(2))} mm` : '—'}</span>
              </div>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button type="button" aria-pressed={!fabric} {...toolLink('Presskarta och tyg', 'Press map and fabric', 'ordning steg följ förhandsvisa förhandsvisning preview tygprov')} onClick={() => setFabric(null)}
                  className="rounded-full border border-border px-3 py-1.5 text-xs font-medium aria-pressed:border-accent-500 aria-pressed:bg-accent-50 aria-pressed:text-accent-700">
                  {sv ? 'Presskarta' : 'Press map'}
                </button>
                {FABRICS.map((item) => <button key={item.id} type="button" aria-pressed={fabric === item} onClick={() => setFabric(item)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium aria-pressed:border-accent-500 aria-pressed:bg-accent-50 aria-pressed:text-accent-700">
                  <span className="size-3 rounded-full" style={{ backgroundColor: item.colour }} />{sv ? item.sv : item.en}
                </button>)}
              </div>
              <div className="flex justify-center rounded-2xl bg-surface p-3">
                {fabric ? <FabricView fabric={fabric} shape={shape} points={allPoints} diameterMm={getStoneSizeProfile(stoneSize).stoneDiameterMm} /> : <svg
                  role="img"
                  aria-label={t('The part of the garment with the sheets laid out and numbered')}
                  viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
                  className="max-h-[49vh] w-full"
                  data-testid="garment-view"
                >
                  <path d={outlinePath(shape.outline)} fill="#e8eef6" stroke="#2f6fae" strokeWidth={box.width / 300} />
                  {shape.avoid.map((a) => <path key={a.id} d={outlinePath(a.outline)} fill="#fbd5d5" stroke="#b94a4a" strokeWidth={box.width / 500} />)}
                  {allHoles && <path d={allHoles} fill="#b46835" opacity={active ? 0.21 : 1} />}
                  {active && <path d={stonesPath(active.points, holeRadius)} fill="#245eaf" />}
                  {layout?.presses.map((p) => (
                    <g key={p.order}>
                      <rect x={p.xMm} y={p.yMm} width={layout.sheetWidthMm} height={layout.sheetHeightMm} fill="none" stroke="#241f17" strokeOpacity={0.55} strokeWidth={box.width / 400} strokeDasharray={`${box.width / 60} ${box.width / 90}`} />
                      <text x={labelAt(p.xMm, layout.sheetWidthMm, shape.widthMm)} y={labelAt(p.yMm, layout.sheetHeightMm, shape.heightMm)} textAnchor="middle" dominantBaseline="central" fontSize={Math.min(layout.sheetWidthMm, layout.sheetHeightMm, shape.widthMm, shape.heightMm) / 3} fontWeight={700} fill="#241f17" fillOpacity={!active || p === active ? 0.55 : 0.15}>{p.order}</text>
                    </g>
                  ))}
                </svg>}
              </div>
              {fabric ? <p className="mt-3 text-xs leading-5 text-ink-muted">{sv
                ? 'Simulerat tyg med stenens diameter. Presskartan visar hålmåttet. Kontrollera alltid på en provbit.'
                : 'Simulated fabric uses the stone diameter. The press map shows the hole size. Always test on a swatch.'}</p> : <>
              {layout && layout.pressCount > 0 ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent-50 p-2 text-sm text-accent-700">
                  <div className="flex items-center gap-1">
                    <button disabled={!active} type="button" className="rounded-lg p-2 disabled:opacity-40" aria-label={sv ? 'Föregående pressning' : 'Previous press'} onClick={() => setPress(press - 1)}><ChevronLeft size={17} /></button>
                    <button className="rounded-lg px-1.5 py-1.5 font-semibold" type="button" disabled={!active} onClick={() => setPress(0)}>
                      {sv ? 'Alla' : 'All'} ({layout.pressCount})
                    </button>
                    <button disabled={press >= layout.pressCount} type="button" className="rounded-lg p-2 hover:bg-white disabled:opacity-40" aria-label={sv ? 'Nästa pressning' : 'Next press'} onClick={() => setPress(press + 1)}><ChevronRight size={17} /></button>
                  </div>
                  <span className="pr-1 tabular-nums" role="status" data-testid="press-step">{active
                    ? `${sv ? 'Pressning' : 'Press'} ${press} · ${active.stoneCount} ${sv ? 'stenar' : 'stones'} · ${pressRotation(active, layout.columns, mirrored, turned)}° · X ${Number(active.xMm.toFixed(1))} / Y ${Number(active.yMm.toFixed(1))} mm`
                    : (sv ? 'Bläddra med pilarna för att se en pressning i taget.' : 'Use the arrows to see each press in order.')}</span>
                </div>
              ) : null}
              {active && <p className="mt-2 text-xs text-ink-secondary">{sv ? 'X och Y mäts från ytans övre vänstra hörn till arkets övre vänstra hörn. Minus betyder att arket sticker ut.' : 'X and Y locate the top left of the sheet relative to the top left of the area. A negative value means overhang.'}</p>}
              <p className="mt-3 text-xs leading-5 text-ink-muted">{t('Dashed squares are the sheet, numbered in pressing order. Red areas (belt loops, button) are left clear. Where a sheet hangs over the edge, those holes stay empty.')}</p>
              </>}
            </WorkspaceSurface>

            {layout && sheet ? (
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 [&>div>div:nth-child(2)]:text-2xl">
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
                  <h2 className="text-base font-semibold text-ink" tabIndex={-1} {...toolLink('Kontrollera skarvarna', 'Check sheet joins', 'krockar mellanrum kortaste avstånd jämn skarv collisions')}>{t('The joins between sheets')}</h2>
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

            <ProductionCheck state={!canCut ? 'blocked' : calibrated ? 'ready' : 'trial'}
              detail={!canCut ? (sv ? 'Kontrollera måtten, skarvarna och antalet stenar.' : 'Check dimensions, seams and stone count.')
                : [stoneSize, sheetW + ' × ' + sheetH + ' mm', mirrored ? t('This is the sheet turned over, for the other side.') : '',
                  calibrated ? (sv ? 'Kalibrering kontrollerad.' : 'Calibration checked.') : t('No approved calibration yet, so the file is marked as uncalibrated. Calibrate your material before you cut.')].filter(Boolean).join(' · ')} />
            {file ? <SheetPreview sheet={file} turnAlternate={turned} /> : null}

            {sheet ? (
              <WorkspaceSurface className="flex flex-col gap-2 p-5">
                <h2 className="text-base font-semibold text-ink" tabIndex={-1} {...toolLink('Skärfil och provfil', 'Cut file and test file', 'ladda ner skära exportera download export svg cricut')}>{t('The cutting file')}</h2>
                <p className="text-sm leading-6 text-ink-secondary">
                  {t('One file for the sheet: you cut it once and press it {n} times. A cut line runs round the sheet so the flock has the exact size, and its edge is what you line up against the garment or the press before.', { n: layout?.pressCount ?? 0 })}
                  {mirrored ? ` ${t('This is the sheet turned over, for the other side.')}` : ''}
                </p>

                <div>
                  <button type="button" onClick={downloadSheet} disabled={!canCut} className="inline-flex disabled:opacity-50 items-center gap-2 rounded-full bg-accent-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-700">
                    <Download className="h-4 w-4" aria-hidden="true" />{t('Download the sheet (SVG)')}{!calibrated && canCut ? (sv ? ' · Provfil' : ' · Test file') : ''}
                  </button>
                </div>
              </WorkspaceSurface>
            ) : null}

            {garmentCount ? (
              <WorkspaceSurface className="p-5">
                <h2 className="text-base font-semibold text-ink" tabIndex={-1} {...toolLink('Stenar till hela plagget', 'Stones for one garment', 'antal materialåtgång beräkna inköp paket kostnad packs')}>{t('The whole garment, size {size}', { size })}</h2>
                <p className="mt-2 text-sm text-ink-secondary">{sv ? 'Dina mått och skarvar gäller den valda delen i den här storleken på båda sidor. Övriga delar och storlekar använder standardmått.' : 'Your measurements and joins apply to this part in this size on both sides. Other parts and sizes use standard estimates.'}</p>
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

            {area ? <WorkspaceSurface className="flex flex-col gap-3 p-5">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                {sv ? 'Antal likadana ytor' : 'Number of identical panels'}
                <input className={workspaceInputClassName} type="number" min={1} max={10000} value={copies} {...toolLink('Antal likadana ytor', 'Number of identical panels', 'kopior serie åtgång copies')}
                  onFocus={(event) => event.target.select()} onChange={(e) => setPlan({ ...plan, copies: Math.round(toNumber(e.target.value, 1, 1, 10000)) })} />
              </label>
              {layout && repeated && <p data-testid="copies-summary" className="text-sm">{sv
                ? `${copies} st · ${layout.totalStones * copies} stenar · ${layout.pressCount * copies} pressningar. Köp ${repeated.packs} paket med 10 % extra.`
                : `${copies} pcs · ${layout.totalStones * copies} stones · ${layout.pressCount * copies} presses. Buy ${repeated.packs} packs including 10% spare.`}</p>}
            </WorkspaceSurface> : <WorkspaceSurface className="p-5">
              <h2 className="text-base font-semibold text-ink" tabIndex={-1} {...toolLink('Antal plagg per storlek', 'Garment quantities by size', 'serieproduktion mängd sammanställning beställning materialåtgång run order')}>{t('A run of garments')}</h2>
              <p className="mt-1 text-sm text-ink-secondary">{t('How many of each size? Counts every part of the garment.')}</p>
              <div className="mt-3 grid grid-cols-3 gap-3 sm:grid-cols-6">
                {GARMENT_SIZES.map((s) => (
                  <label key={s} className="flex flex-col gap-1 text-sm font-medium text-ink">
                    {s}
                    <input className={workspaceInputClassName} inputMode="numeric" aria-label={t('Number of size {size}', { size: s })} value={quantities[s] ?? 0} onChange={(e) => setPlan({ ...plan, quantities: { ...quantities, [s]: Math.round(toNumber(e.target.value, 0, 0, 10000)) } })} />
                  </label>
                ))}
              </div>
              {run ? (
                <p className="mt-3 text-sm leading-6 text-ink" data-testid="run-summary">
                  {t('{garments} garments need {stones} stones and {presses} presses: buy {packs} packs ({buy} stones with 10 % spare).', { garments: run.garments, stones: run.stones, presses: run.presses, packs: run.packs, buy: run.stonesToBuy })}
                </p>
              ) : null}
            </WorkspaceSurface>}

            <GarmentPhotoPanel outline={shape.outline} avoid={shape.avoid} points={allPoints} stoneRadiusMm={getStoneSizeProfile(stoneSize).stoneDiameterMm / 2} zoneWidthMm={shape.widthMm} zoneHeightMm={shape.heightMm} />

            <p className="text-xs leading-5 text-ink-muted">{t('The sheet is made so it can be pressed next to a copy of itself. How the joins look on real fabric is not yet tried: test on a scrap first.')}</p>
          </div>
        </div>
      </div>
    </WorkspacePage>
  );
}
