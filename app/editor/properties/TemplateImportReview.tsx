'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createBasicSvgExport, createImportedTemplate, getDefaultMaterialProfile, type RhinestoneTemplate } from '@/src/lib/rhinestone-engine/index';
import { confirmSourceWidth, inspectImport, makeImportCopy, type ImportConflict } from '@/src/lib/rhinestone-engine/templateImport/preflight';
import { LARGE_DESIGN_MM, needsSizeReview } from '@/src/lib/library/designQuality';
import { getTemplateStoneBounds } from '@/src/lib/rhinestone-engine/sizing/templateSizing';
import { useLanguage, useT } from '../../lib/i18n';
import { readActiveCalibrationProfile } from '../../lib/workspaceVault';
import type { ToolPropertiesProps } from './shared';

function ConflictPreview({ template, pair, sv }: { template: RhinestoneTemplate; pair: ImportConflict; sv: boolean }) {
  const [zoom, setZoom] = useState(false);
  const x = (pair.first.center.x + pair.second.center.x) / 2;
  const y = (pair.first.center.y + pair.second.center.y) / 2;
  const side = Math.max(pair.first.holeDiameterMm, pair.second.holeDiameterMm) * 6;
  const box = getTemplateStoneBounds(template);
  const view = zoom ? [x - side / 2, y - side / 2, side, side] : [box.minX, box.minY, box.width, box.height];
  // One path for the background avoids thousands of additional DOM nodes.
  const path = template.stones.map(s => {
    const d = s.holeDiameterMm;
    return 'M' + (s.center.x-d/2) + ' ' + s.center.y + 'a' + d/2 + ' ' + d/2 + ' 0 1 0 ' + d + ' 0a' + d/2 + ' ' + d/2 + ' 0 1 0 -' + d + ' 0';
  }).join('');
  return <>
    <svg aria-hidden="true" className="h-28 w-full rounded-md bg-zinc-900" viewBox={view.join(' ')}>
      <path d={path} fill="#e0e7ff"/>
      {[pair.first,pair.second].map(s => <circle key={s.id} cx={s.center.x} cy={s.center.y} r={s.holeDiameterMm / 2} fill="#fb923c"/>)}
      {!zoom && <circle cx={x} cy={y} r={Math.max(side/2, Math.max(box.width, box.height)/20)} fill="none" stroke="#fb923c" strokeWidth={Math.max(box.width, box.height)/100}/>}
    </svg>
    <p>{sv ? 'Minsta mellanrum' : 'Smallest gap'} {pair.gapMm.toFixed(3)} mm · x {x.toFixed(2)}, y {y.toFixed(2)} mm</p>
    <button type="button" className="underline" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>
      {zoom ? (sv ? 'Visa hela mallen' : 'Show whole template') : (sv ? 'Visa konflikt' : 'Show conflict')}
    </button>
  </>;
}

export default function TemplateImportReview({state,dispatch}: ToolPropertiesProps) {
  const sv = useLanguage() === 'sv';
  const t = useT();
  const {pendingSvgText, pendingFileName, defaultStoneSize} = state.templateImportTool;
  const reviewPanel = useRef<HTMLElement>(null);
  useEffect(() => { reviewPanel.current?.focus(); }, []);
  const [usePaint, setPaint] = useState(false);
  const [copy, setCopy] = useState(false);
  const [width, setWidth] = useState('');
  const [checked, setChecked] = useState(false);
  const [profile, setProfile] = useState<ReturnType<typeof readActiveCalibrationProfile>>(null);
  useEffect(() => {
    const refresh = () => setProfile(readActiveCalibrationProfile());
    queueMicrotask(refresh);
    window.addEventListener('focus',refresh);
    window.addEventListener('storage',refresh);
    return () => {
      window.removeEventListener('focus',refresh);
      window.removeEventListener('storage',refresh);
    };
  },[]);
  const parsed = useMemo(() => pendingSvgText && createImportedTemplate({svgText:pendingSvgText, defaultStoneSizeId:defaultStoneSize, usePaintAsColour:usePaint}), [pendingSvgText,defaultStoneSize,usePaint]);
  if (!parsed || !pendingSvgText) return null;
  const confirmedWidth = Number(width.replace(',', '.'));
  const invalid = !!width && (!(confirmedWidth > 0) || !Number.isFinite(confirmedWidth / (parsed.template.widthMm || 1)));
  const template = parsed.needsScaleConfirmation && width && !invalid ? confirmSourceWidth(parsed.template, confirmedWidth) : parsed.template;
  const review = inspectImport(template);
  const suggestion = review.suggestedScale && makeImportCopy(template, review.suggestedScale);
  const proposed = suggestion && { widthMm: suggestion.widthMm!, heightMm: suggestion.heightMm! };
  const usingCopy = !!(copy && suggestion);
  const selectedSize = usingCopy && proposed ? proposed : review;
  const holes = new Set(template.stones.map(s => Number(s.holeDiameterMm.toFixed(4))));
  const unknown = template.stones.some(s => s.metadata?.unidentifiedDiameter);
  const needsCheck = unknown || parsed.needsScaleConfirmation;
  const mismatch = profile?.approvedAt && template.stones.some(s => {
    const measured = profile.overrides.find(entry => entry.stoneSize === s.stoneSize);
    return measured && Math.abs(measured.holeDiameterMm - s.holeDiameterMm) > 0.0005;
  });
  const cancel = () => dispatch({type:'UPDATE_TEMPLATE_IMPORT_TOOL',updates:{pendingSvgText:null,pendingFileName:null,importError:null}});
  const confirm = () => {
    if (invalid || (needsCheck && !checked)) return;
    try {
      // Preserve the original source unless the user requested a modified copy.
      const replacement = copy && suggestion ? suggestion : template;
      const svgText = parsed.needsScaleConfirmation || usePaint || replacement !== parsed.template
        ? createBasicSvgExport(replacement, { decimalPlaces:6, paddingMm:0 })
        : pendingSvgText;
      const materialized = createImportedTemplate({svgText,defaultStoneSizeId:defaultStoneSize});
      if (materialized.template.stones.length !== template.stones.length || (usingCopy && (
        inspectImport(materialized.template).worst || materialized.template.stones.some((stone, i) =>
          Math.abs(stone.holeDiameterMm - template.stones[i].holeDiameterMm) > 0.000001)
      ))) {
        throw Error(sv ? 'Kopian ändrade antalet hål, diametern eller har för täta hål.' : 'The copy changed hole count or diameter, or has insufficient spacing.');
      }
      dispatch({type:'UPDATE_TEMPLATE_IMPORT_TOOL',updates:{
        uploadedSvgText:svgText, svgFileName:pendingFileName, pendingSvgText:null, pendingFileName:null, importError:null,
        warnings:materialized.warnings, detectedColors:materialized.detectedColors, detectedDiameters:materialized.detectedDiameters,
        ignoredElements:materialized.ignoredElements,importSummary:null,
      }});
    } catch (error) {
      dispatch({type:'UPDATE_TEMPLATE_IMPORT_TOOL',updates:{importError:String(error)}});
    }
  };
  return <section ref={reviewPanel} tabIndex={-1} aria-label={sv ? 'Granska mall' : 'Review template'} className="space-y-2 rounded-xl border border-[var(--studio-border)] p-3 text-xs leading-5 text-[var(--studio-ink)]">
    <strong className="block break-words">{pendingFileName}</strong>
    <p>Original · {template.stones.length} {sv ? 'stenar' : 'stones'} · {review.widthMm.toFixed(3)} × {review.heightMm.toFixed(3)} mm</p>
    <p>{sv ? 'Hål' : 'Holes'} Ø {[...holes].join(', ')} mm</p>
    {Math.max(review.widthMm, review.heightMm) > LARGE_DESIGN_MM && <p>{sv ? 'Originalet är över en meter. Kontrollera måtten.' : 'The original exceeds one metre. Check the dimensions.'}</p>}
    {parsed.needsScaleConfirmation && <label className="block">
      {sv ? 'Fysisk skala saknas. Kontrollera måttet eller korrigera hela mönstret inklusive hålen.' : 'No physical scale. Check the dimensions or correct the whole pattern including the holes.'}
      <span className="block">{sv ? 'Verklig bredd över yttersta hålen (mm)' : 'Actual hole pattern width (mm)'}</span>
      <input aria-label={sv ? 'Verklig bredd över yttersta hålen (mm)' : 'Actual hole pattern width (mm)'} inputMode="decimal" value={width} placeholder={parsed.template.widthMm?.toFixed(3)} aria-invalid={invalid}
        className="w-full rounded bg-[var(--studio-well)] p-2" onChange={e=>{setWidth(e.target.value);setChecked(false);setCopy(false);}}/>
    </label>}
    {invalid && <p role="alert">{sv ? 'Kontrollera bredden i mm.' : 'Check the width in mm.'}</p>}
    {unknown && <p className="text-warning-600">{sv ? 'Okänd håldiameter. Förvald SS-storlek är endast en etikett.' : 'Unknown hole diameter. The default stone size is a label only.'}</p>}
    {mismatch && <p className="text-warning-600">{sv ? 'Fasta hål avviker från mätningen. Provskär först.' : 'Fixed holes differ from the measurement. Test cut first.'}</p>}
    <p>{profile?.name || getDefaultMaterialProfile().name} · {sv ? 'minst' : 'min.'} {review.minGapMm} mm</p>
    {review.worst ? <>
      <p className="text-warning-600">{review.overlaps} {sv ? 'överlapp' : 'overlaps'} · {review.tight} {sv ? 'för täta par' : 'tight pairs'}</p>
      <ConflictPreview pair={review.worst} template={template} sv={sv}/>
      {proposed ? <div className="space-y-1 rounded-lg border border-[var(--studio-border)] bg-[var(--studio-well)] p-2">
        <label className="flex items-start gap-2 font-medium"><input type="checkbox" className="mt-1" checked={copy} onChange={e=>setCopy(e.target.checked)}/> {sv ? 'Använd en bredare kopia med samma hål' : 'Use a wider copy with the same holes'}</label>
        <p>{proposed.widthMm.toFixed(2)} × {proposed.heightMm.toFixed(2)} mm</p>
        {needsSizeReview(review.widthMm, proposed) && <p className="font-medium">
          {Math.max(proposed.widthMm, proposed.heightMm) > LARGE_DESIGN_MM
            ? (sv ? 'Kopian blir över en meter.' : 'The copy exceeds one metre.')
            : (sv ? 'Kopian blir över 25 % bredare.' : 'The copy is over 25% wider.')}
          {' '}{sv ? 'Granska de markerade hålen. De kan vara dubbletter.' : 'Check the highlighted holes for duplicates.'}
        </p>}
      </div> : <p>{sv ? 'Sammanfallande hål måste redigeras.' : 'Coincident holes require editing.'}</p>}
      {!usingCopy && <p>{sv ? 'Originalet behöver rättas före export.' : 'The original needs correction before export.'}</p>}
    </> : <p>{sv ? 'Mellanrummen räcker.' : 'Spacing passes.'}</p>}
    {parsed.warnings.filter(w=>!w.startsWith('Confirm the physical')&&!w.startsWith('Unknown hole')).map(w=><p key={w}>{w}</p>)}
    {(usePaint || parsed.hasUnassignedPaint) && <label className="block"><input type="checkbox" checked={usePaint} onChange={e=>setPaint(e.target.checked)}/> {sv ? 'Använd ritningens färger som stenfärger' : 'Use drawing colours as stone colours'}</label>}
    {needsCheck && <label className="block"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> {sv ? 'Jag har kontrollerat skalan och hålstorlekarna.' : 'I checked the physical scale and hole sizes.'}</label>}
    {review.worst && <p role="status">{usingCopy ? (sv ? 'Kopia' : 'Copy') : 'Original'} · {selectedSize.widthMm.toFixed(2)} × {selectedSize.heightMm.toFixed(2)} mm</p>}
    <button type="button" disabled={invalid || (needsCheck&&!checked)} className="w-full rounded-lg bg-accent-500 py-2 text-sm text-ink-inverse disabled:opacity-50" onClick={confirm}>{review.worst && !usingCopy ? (sv ? 'Öppna original för redigering' : 'Open original for editing') : t('Import stones to canvas')}</button>
    <button type="button" className="w-full py-1 underline" onClick={cancel}>{t('Cancel')}</button>
  </section>;
}
