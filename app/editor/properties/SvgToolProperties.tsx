'use client';

import {useActiveCalibration} from '../../lib/useActiveCalibration';
import {measuredHoles} from '@/src/lib/rhinestone-engine/profiles/productionCalibration';
import { useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { isHeartPattern } from '@/src/lib/rhinestone-engine/artwork/heartRows';
import { SourceDimensions } from '../controls/SourceDimensions';
import { artworkShapes, galleryShapeId, isGalleryHeart } from '../../lib/artworkShapes';
import { inkNotice } from '@/src/lib/rhinestone-engine/artwork/featureDetails';
import { ProtectedChoice } from '../auto/ProtectedChoice';
import { autoInventory } from '../auto/inventory';
import { defaultVisualGap, visualGaps, autoPairs, autoSingles } from '@/src/lib/rhinestone-engine/project/projectFormat';
import { autoEnabled } from '../auto/availability';
const enabled = autoEnabled(process.env.NEXT_PUBLIC_RHINESTONE_AUTO);
const AutoStudio = dynamic(() => import('../auto/AutoStudio'), { ssr: false });
const startAuto = () => new Worker(new URL('../auto/worker.ts', import.meta.url), { type: 'module' });
import { getTemplatePhysicalSize, validateAssetUpload, DEFAULT_ASSET_UPLOAD_MAX_SIZE_BYTES } from '@/src/lib/rhinestone-engine/index';
import PhysicalStonePreview from '../controls/PhysicalStonePreview';
import StoneProfileControl from '../controls/StoneProfileControl';
import DensityControl from '../controls/DensityControl';
import PhysicalDimensionsControl from '../controls/PhysicalDimensionsControl';
import NumericInput from '../controls/NumericInput';
import { sizingForImage, sizingForSvg, type UploadSizing } from '../autoSizeUpload';
import { aspectRatioOf, linkedSize, sizeWhenLocking } from '../controls/linkedSize';
import ShapeGalleryPicker from '../controls/ShapeGalleryPicker';
import LibraryAssetPicker from '../controls/LibraryAssetPicker';
import { useLookThumbnails } from '../useLookThumbnails';
import { ArtworkAdvice, ArtworkLayersList, ArtworkLookControl } from '../controls/ArtworkControls';
import { setupFromState, setupUpdates, type ArtworkSetupId } from '../artworkGeneration';
import { useT } from '../../lib/i18n';
import { ToolPropertiesProps } from './shared';

export function SvgToolProperties({ state, dispatch, artworkInfo = null }: ToolPropertiesProps) {
  const t = useT();
  const { svgTool } = state;
  const calibration = useActiveCalibration();
  const readId=useRef(0);
  const [advanced,setAdvanced]=useState(false);
  const [pilot, setPilot] = useState(false);
  const source = svgTool.assetKind === 'image' ? svgTool.uploadedImageDataUrl : svgTool.uploadedSvgText;
  const auto = !!svgTool.artworkPlacement && svgTool.artworkPlacement !== 'classic';
  const authored = !!galleryShapeId(source ?? "");
  const heart = isGalleryHeart(source);
  const heartRows = auto && heart && isHeartPattern(svgTool.autoRows);
  const policy = svgTool.autoPolicy ?? 'auto';
  const single = policy !== 'auto' && policy !== 'both';
  const inventory = autoInventory(svgTool);
  const counts: Record<string, number> = {};
  if (auto && state.template) for (const stone of state.template.stones) counts[stone.stoneSize] = (counts[stone.stoneSize] ?? 0) + 1;
  const hybrid = !authored && svgTool.autoRows === 'hybrid';
  const hybridCounts = { curves:0, area:0, focus:0 };
  if (hybrid && state.template) for (const stone of state.template.stones) {
    const method = stone.metadata?.hybridSource ?? state.template.metadata?.hybridShape;
    if (method === 'curves' || method === 'area' || method === 'focus') hybridCounts[method]++;
  }
  const fittedLayout = svgTool.autoRows === 'fitted' && state.template?.stones.find(
    s => String(s.metadata?.layout).startsWith('fitted-'))?.metadata?.layout;
  const densityApplied = svgTool.autoRows === 'density' && state.template?.stones.some(
    s => String(s.metadata?.layout).startsWith('density-'));
  const flowLayout = svgTool.autoRows === 'flowing' && state.template?.stones.find(
    stone => String(stone.metadata?.layout).startsWith('flow-'))?.metadata?.layout;
  const continuousRows = svgTool.autoRows === 'continuous' && state.template?.stones.some(
    stone => String(stone.metadata?.layout).startsWith('continuous'));
  const regionalRows = svgTool.autoRows === 'regions' && state.template?.stones.some(
    stone => stone.metadata?.layout === 'regions');
  const shapeRows = svgTool.autoRows === 'shape' && state.template?.stones.some(
    stone => String(stone.metadata?.layout).startsWith('shape-'));
  const lookThumbnails = useLookThumbnails(svgTool);
  // Why the last file was refused, shown under the file picker until a good file is loaded.
  const [uploadError, setUploadError] = useState<string | null>(null);
  // What the tool decided about the size of the file that was just chosen, shown under the size boxes.
  const [autoSizeNote, setAutoSizeNote] = useState<UploadSizing['size'] | null>(null);
  // The setup the tool chose for the file that was just chosen, marked as recommended in the Look control.
  const [recommendedSetup, setRecommendedSetup] = useState<ArtworkSetupId | null>(null);
  const currentTemplateSize = state.template ? getTemplatePhysicalSize(state.template) : null;
  // the artwork's own proportions, so that with the ratio locked a new width gives the matching height (and the other way round)
  const sizes = { widthMm: svgTool.targetWidthMm, heightMm: svgTool.targetHeightMm };
  const aspect = aspectRatioOf(artworkInfo?.feasibility, svgTool.targetWidthMm, svgTool.targetHeightMm);
  const scaledWidthMm = typeof svgTool.targetWidthMm === 'number'
    ? svgTool.targetWidthMm
    : currentTemplateSize?.widthMm ?? null;
  const scaledHeightMm = typeof svgTool.targetHeightMm === 'number'
    ? svgTool.targetHeightMm
    : currentTemplateSize?.heightMm ?? null;
  const scaledStoneCount = state.template?.stones.length ?? 0;
  const currentArtworkName = svgTool.assetKind === 'image' ? svgTool.imageFileName : svgTool.svgFileName;
  const uploadInputId = 'artwork-upload-input';
  /** The size, the stone and the look the tool chose for a file: what the first look at the result should be (ADR 0077). */
  const applySizing = (sized: UploadSizing) => {
    const setup: ArtworkSetupId | null = sized.setup ? (sized.setup.edgeStoneSize ? 'two-sizes' : sized.setup.look) : null;
    setRecommendedSetup(setup);
    dispatch({
      type: 'UPDATE_SVG_TOOL',
      updates: { ...sized.updates, ...(setup && sized.setup ? setupUpdates(setup, sized.updates.stoneSize ?? svgTool.stoneSize, sized.setup.edgeStoneSize) : {}) },
    });
  };

  const loadArtworkFile = (file: File | null | undefined) => {
    if (!file) return;
    const request=++readId.current;

    const lowerName = file.name.toLowerCase();
    const isSvg = file.type === 'image/svg+xml' || lowerName.endsWith('.svg');

    // A file that is too large is refused before it is read; an SVG is also checked once its text is known.
    if (file.size > DEFAULT_ASSET_UPLOAD_MAX_SIZE_BYTES) {
      setUploadError(`${file.name}: ${validateAssetUpload({ fileName: file.name, sizeBytes: file.size, svgText: null }).message}`);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => setUploadError(`${file.name}: the file could not be read.`);
    reader.onload = () => {
      if(request!==readId.current) return;
      if (isSvg) {
        const svgText = reader.result as string;
        const check = validateAssetUpload({ fileName: file.name, mimeType: file.type, sizeBytes: file.size, svgText });
        if (!check.valid) {
          setUploadError(`${file.name}: ${check.message} Nothing was changed — pick a different file.`);
          return;
        }
        setUploadError(null);
        dispatch({
          type: 'UPDATE_SVG_TOOL',
          updates: {
            assetKind: 'svg',
            uploadedSvgText: svgText,
            svgFileName: file.name,
            uploadedImageDataUrl: null,
            imageFileName: null,
          },
        });
        // the size that looks best with this stone, instead of a fixed 100 mm (ADR 0075)
        const sized = sizingForSvg(svgText, svgTool.stoneSize);
        setAutoSizeNote(sized?.size ?? null);
        if (sized) applySizing(sized);
      } else {
        setUploadError(null);
        const dataUrl = reader.result as string;
        dispatch({
          type: 'UPDATE_SVG_TOOL',
          updates: {
            assetKind: 'image',
            uploadedImageDataUrl: dataUrl,
            imageFileName: file.name,
            uploadedSvgText: null,
            svgFileName: null,
          },
        });
        void sizingForImage(dataUrl, svgTool).then((sized) => {
          if(request!==readId.current) return;
          setAutoSizeNote(sized?.size ?? null);
          if (sized) applySizing(sized);
        });
      }
    };
    if (isSvg) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    loadArtworkFile(file);
    e.target.value = ''; // Reset for re-upload
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    loadArtworkFile(e.dataTransfer.files?.[0]);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const fileItem = Array.from(e.clipboardData.items).find((item) => item.kind === 'file');
    if (!fileItem) return;
    e.preventDefault();
    loadArtworkFile(fileItem.getAsFile());
  };

  const lockedRatio = (auto && svgTool.assetKind === 'svg') || svgTool.preserveAspectRatio;
  const dotSize=auto ? single ? policy : undefined : svgTool.stoneSize;
  const dimensions = (
    <>
    <SourceDimensions svg={svgTool.uploadedSvgText} image={svgTool.uploadedImageDataUrl}
      width={Number(svgTool.targetWidthMm)} recommended={autoSizeNote} padding={state.paddingMm}
      stones={!artworkInfo?.pending&&!artworkInfo?.error?(state.editableTemplate.isEditable?state.editableTemplate.stones:state.template?.stones):undefined}
      stoneSize={dotSize} diameter={dotSize?measuredHoles(calibration).get(dotSize):undefined}
      resize={(targetWidthMm,targetHeightMm)=>dispatch({type:'UPDATE_SVG_TOOL',updates:{targetWidthMm,targetHeightMm}})}
      apply={(stones,targetHeightMm)=>dispatch({type:'APPLY_AUTO',template:{name:svgTool.imageFileName||'Dots',unit:'mm',id:'source-dots',stones},updates:{targetHeightMm,preserveAspectRatio:true}})}
    />
    <PhysicalDimensionsControl
      widthMm={svgTool.targetWidthMm}
      derivedHeight={heartRows}
      heightMm={heartRows ? (currentTemplateSize && !artworkInfo?.pending && !artworkInfo?.error ? Number(currentTemplateSize.heightMm.toFixed(2)) : '') : svgTool.targetHeightMm}
      fixedRatio={auto && svgTool.assetKind === 'svg'}
      preserveAspectRatio={lockedRatio}
      onWidthChange={(val) => { dispatch({ type: 'UPDATE_SVG_TOOL', updates: linkedSize('width', val, sizes, lockedRatio, aspect) }); }}
      onHeightChange={(val) => { dispatch({ type: 'UPDATE_SVG_TOOL', updates: linkedSize('height', val, sizes, lockedRatio, aspect) }); }}
      onPreserveAspectRatioChange={(val) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: val ? { preserveAspectRatio: true, ...sizeWhenLocking(sizes, aspect) } : { preserveAspectRatio: false } })}
    />
    </>
  );
  const sharedArtworkControls = (
    <>
          {!auto && <ArtworkLookControl
            thumbnails={lookThumbnails}
            setup={setupFromState(svgTool.coverageMode, svgTool.edgeStoneSize)}
            recommended={recommendedSetup}
            rowCount={svgTool.contourSettings.rowCount}
            onSetupChange={(setup) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: setupUpdates(setup, svgTool.stoneSize, svgTool.edgeStoneSize) })}
            stoneSize={svgTool.stoneSize}
            edgeStoneSize={svgTool.edgeStoneSize}
            onEdgeStoneSizeChange={(edgeStoneSize) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { edgeStoneSize } })}
            exactSpacing={svgTool.exactSpacing}
            onExactSpacingChange={(exactSpacing) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { exactSpacing } })}
            interiorPattern={svgTool.interiorPattern}
            onInteriorPatternChange={(interiorPattern) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { interiorPattern } })}
            onRowCountChange={(rowCount) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { contourSettings: { ...svgTool.contourSettings, rowCount } } })}
          />}

          {artworkInfo && artworkInfo.source.length > 0 && (
            <label className="flex items-center gap-2 text-sm text-ink-secondary">
              <input
                type="checkbox"
                checked={svgTool.showSourceBehind}
                onChange={(event) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { showSourceBehind: event.target.checked } })}
                className="h-3.5 w-3.5 rounded"
              />
              {t('Show the original behind the stones')}
            </label>
          )}

          {artworkInfo && (
            <ArtworkLayersList
              layers={artworkInfo.layers}
              stoneColours={svgTool.layerStoneColours}
              onStoneColour={(colour, hex) => {
                const next = { ...svgTool.layerStoneColours };
                if (hex) next[colour] = hex;
                else delete next[colour];
                dispatch({ type: 'UPDATE_SVG_TOOL', updates: { layerStoneColours: next } });
              }}
              onToggle={(colour, role) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { layerRoles: { ...svgTool.layerRoles, [colour]: role } } })}
            />
          )}

          {/* Stone Size */}
          {!auto && <StoneProfileControl
            value={svgTool.stoneSize}
            onChange={(size) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { stoneSize: size } })}
          />}

          {/* Target Dimensions */}
          {typeof scaledWidthMm === 'number' && typeof scaledHeightMm === 'number' && (
            <p className="rounded-xl border border-info-500/30 bg-info-500/10 px-3 py-2 text-xs text-info-700">
              {t('Scaled to {width} × {height} mm — change below. Stone count: {count}.', { width: scaledWidthMm.toFixed(1), height: scaledHeightMm.toFixed(1), count: scaledStoneCount ?? 0 })}
            </p>
          )}
          {!auto && autoSizeNote && autoSizeNote.reason !== 'default' && (
            <p className="rounded-xl border border-info-500/30 bg-info-500/10 px-3 py-2 text-xs text-info-700" data-testid="auto-size-note">
              {autoSizeNote.reason === 'grown' && t('Made {width} mm wide so the detail is wider than a {size} stone. Change the size below if you like.', { width: Math.round(autoSizeNote.widthMm), size: autoSizeNote.stoneSize })}
              {autoSizeNote.reason === 'smaller-stone' && t('This artwork is too fine for the stone you had chosen, so {size} stones are used at {width} mm. Change them below if you like.', { size: autoSizeNote.stoneSize, width: Math.round(autoSizeNote.widthMm) })}
              {autoSizeNote.reason === 'limit' && t('As big as the mat takes ({width} mm), and still too fine for {size} stones: some detail is lost.', { width: Math.round(autoSizeNote.widthMm), size: autoSizeNote.stoneSize })}
            </p>
          )}
          {!auto && dimensions}

          {!auto && artworkInfo && (
            <ArtworkAdvice
              info={artworkInfo}
              stoneSize={svgTool.stoneSize}
              onSetWidth={(widthMm) => {
                const ratio = artworkInfo.feasibility ? artworkInfo.feasibility.heightMm / Math.max(artworkInfo.feasibility.widthMm, 1e-6) : 1;
                dispatch({ type: 'UPDATE_SVG_TOOL', updates: { targetWidthMm: widthMm, targetHeightMm: svgTool.preserveAspectRatio ? Number((widthMm * ratio).toFixed(1)) : svgTool.targetHeightMm } });
              }}
              onSetStoneSize={(size) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { stoneSize: size } })}
            />
          )}

          {artworkInfo && artworkInfo.warnings.length > 0 && (
            <details open={artworkInfo.warnings.length <= 3} className="text-xs text-ink-muted" data-testid="import-report">
              <summary className="cursor-pointer font-medium text-ink-secondary">{t('Left out or changed in your file')} ({artworkInfo.warnings.length})</summary>
              <ul className="mt-1 space-y-1" aria-label={t('Notes about this file')}>
                {artworkInfo.warnings.map((warning) => (
                  <li key={warning}>{t(warning)}</li>
                ))}
              </ul>
            </details>
          )}

          {/* Density */}
          {!auto && <DensityControl
            stoneSize={svgTool.stoneSize}
            densityPreset={svgTool.densityPreset}
            customSpacingMm={svgTool.customSpacingMm}
            onDensityChange={(preset) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { densityPreset: preset } })}
            onCustomSpacingChange={(val) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { customSpacingMm: val } })}
          />}
    </>
  );

  return (
    <div className="space-y-4">
      {source && (enabled || auto) && (
        <section className="space-y-2 rounded-xl border border-border bg-surface-sunken p-3">
          <div role="group" aria-label={t('Stone placement')} className="flex gap-1">
            {(['auto', 'classic'] as const).map(mode => (
              <button key={mode} type="button" aria-pressed={auto === (mode === 'auto')}
                className="flex-1 rounded-lg px-3 py-2 text-sm font-medium text-ink-secondary aria-pressed:bg-accent-500 aria-pressed:text-ink-inverse"
                onClick={() => auto !== (mode === 'auto') && dispatch({ type: 'UPDATE_SVG_TOOL', updates: { artworkPlacement: mode === 'auto' ? 'balanced' : 'classic' } })}>
                {mode === 'auto' ? 'Auto' : t('Classic')}
              </button>
            ))}
          </div>
          {auto && <>
            {dimensions}
            {!authored && <div role="group" aria-label={t('Placement')} className="grid grid-cols-3 gap-1">
              {(['curves','area','focus'] as const).map(method=><button type="button" key={method}
                className="rounded border border-border p-1 text-xs aria-pressed:border-accent-500 aria-pressed:bg-accent-50 aria-pressed:text-accent-700"
                aria-pressed={svgTool.autoRows===method} onClick={()=>dispatch({type:'UPDATE_SVG_TOOL',updates:{autoRows:method}})}>
                <svg aria-hidden="true" viewBox="0 0 46 28" className="mx-auto h-8" fill="currentColor">
                 {Array.from({length:20},(_,i)=><circle key={i} cx={23+18*Math.cos(Math.PI*i/10)} cy={14+11*Math.sin(Math.PI*i/10)} r="1.5"/>)}
                 {(method==='area'?[9,14,19]:method==='focus'?[14]:[]).map(y=><g key={y}>{[11,17,23,29,35].map(x=><circle key={x} cx={x} cy={method==='focus'?y+(x===23?3:-2):y} r="1.6"/>)}</g>)}
                </svg>{method==='curves'?t('Lines'):method==='area'?t('Fill'):t('Details')}
              </button>)}
            </div>}
            <button type="button" data-testid="protected-auto" aria-pressed={svgTool.autoRows==='protected'}
              className="w-full rounded-lg border border-border px-2 py-2 text-sm font-medium aria-pressed:border-accent-500 aria-pressed:bg-accent-50 aria-pressed:text-accent-700"
              onClick={()=>dispatch({type:'UPDATE_SVG_TOOL',updates:{autoRows:svgTool.autoRows==='protected'?'curves':'protected'}})}>
              {t('Protected Auto · test')}
            </button>
            {svgTool.autoRows==='protected' && !artworkInfo?.pending && !artworkInfo?.error &&
              typeof state.template?.metadata?.protectedProbe==='string' && <ProtectedChoice data={state.template.metadata.protectedProbe}/>}
            {!authored && <button type="button" aria-pressed={hybrid}
              className="w-full rounded-lg border border-border px-2 py-2 text-sm font-medium aria-pressed:border-accent-500 aria-pressed:bg-accent-50 aria-pressed:text-accent-700"
              onClick={()=>dispatch({type:'UPDATE_SVG_TOOL',updates:{autoRows:'hybrid'}})}>
              {t('Combine shape and details')}
            </button>}
            {hybrid && <div className="text-xs text-ink-secondary" aria-live="polite">
              {artworkInfo?.pending ? t('Comparing lines, fill and details…') :
                !artworkInfo?.error && state.template?.metadata?.generatedBy==='hybrid' ?
                <div data-testid="hybrid-result">
                  <p>{Number(state.template.metadata.hybridChanges)>0 ?
                    t('Combined placements. Stones by method') : t('Kept one placement. Stones by method')}</p>
                  <p>{t('Lines')} {hybridCounts.curves} · {t('Fill')} {hybridCounts.area} · {t('Details')} {hybridCounts.focus}</p>
                </div> : !artworkInfo?.error && t('Compares the outline and separate details in your upload.')}
            </div>}
            {(!authored || heart) && <details open={heart || advanced} onToggle={e=>{if(!heart)setAdvanced(e.currentTarget.open);}}>
              <summary className="cursor-pointer text-xs">{heart?t('Heart rows'):t('Advanced comparison')}</summary>
              <label className="block text-xs text-ink-secondary">{t('Stone rows')}
              <select aria-label={t('Stone rows')} className="mt-1 w-full rounded-lg border border-border bg-surface p-2 text-sm text-ink"
                value={svgTool.autoRows ?? 'area'}
                onChange={event => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { autoRows: event.target.value as typeof svgTool.autoRows } })}>
                <option value="protected">{t('Protected Auto · test')}</option>
                <option value="curves">{t('Follow lines like gallery shapes')}</option>
                {!authored && <option value="area">{t('Fill areas')}</option>}
                {!authored && <option value="adaptive">{t('P · Adaptive fill')}</option>}
                {!authored && <option value="shape">{t('Q · Shape-aware fill')}</option>}
                {!authored && <option value="regions">{t('R · Local rows')}</option>}
                {!authored && <option value="continuous">{t('S · Continuous rows')}</option>}
                {!authored && <option value="flowing">{t('T · Adaptive curves')}</option>}
                {!authored && <option value="density">{t('U · Visual density')}</option>}
                {!authored && <option value="fitted">{t('V · Fitted rows')}</option>}
                {!authored && <option value="interpret">{t('W · Complex artwork')}</option>}
                {!authored && <option value="weight">{t('X · Line emphasis')}</option>}
                {!authored && <option value="hybrid">{t('Combine shape and details')}</option>}
                {!authored && <option value="focus">{t('Y · Distinctive details')}</option>}
                {heart && <>
                  <option value="heartV" disabled={!single}>{t('P · V rows and arcs')}</option>
                  <option value="heart3" disabled={!single}>{t('P · Three outlines')}</option>
                  <option value="heart1" disabled={!single}>{t('P · Single outline')}</option>
                </>}
              </select>
            </label></details>}
            {(svgTool.autoRows === 'density' || svgTool.autoRows === 'fitted' || svgTool.autoRows === 'interpret' || svgTool.autoRows === 'weight' || svgTool.autoRows === 'focus') && <>
              <label className="block text-xs text-ink-secondary">{t('Target gap between visible stones')}
                <select aria-label={t('Target gap between visible stones')} className="mt-1 w-full rounded-lg border border-border bg-surface p-2 text-sm text-ink"
                  value={svgTool.visualGap ?? defaultVisualGap}
                  onChange={event => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { visualGap: event.target.value as typeof svgTool.visualGap } })}>
                  {visualGaps.map(gap => <option key={gap} value={gap}>{gap} mm</option>)}
                </select>
              </label>
              <p className="text-xs text-ink-secondary">{t('Applies to fills. Hole size and minimum clearance stay fixed.')}</p>
              {state.template && !artworkInfo?.pending && !artworkInfo?.error &&
                (svgTool.autoRows === 'focus' ? <p className="text-xs text-ink-secondary" data-testid="focus-result">
                  {artworkInfo?.warnings.includes(inkNotice) ? t(inkNotice) :
                    state.template.stones.some(s => s.metadata?.feature) ?
                    t('Y emphasised interior lines or paired details.') : t('Y kept the placement from X.')}
                </p> : svgTool.autoRows === 'weight' ? <p className="text-xs text-ink-secondary" data-testid="weight-result">
                  {state.template.stones.some(s => s.metadata?.layout === 'line-weight') ?
                    t('X emphasised wider lines. Check the crossings.') :
                    t('X kept the placement from W.')}
                </p> : svgTool.autoRows === 'interpret' ? <p className="text-xs text-ink-secondary" data-testid="interpret-result">
                  {state.template.stones.some(s => s.metadata?.interpretation) ?
                    t('W adjusted narrow strokes or openings. Check the fine details.') :
                    t('W used the standard rows for this artwork.')}
                </p> : svgTool.autoRows === 'fitted' ? <p className="text-xs text-ink-secondary" data-testid="fitted-result">
                  {!fittedLayout ? t('V kept the placement from U.') :
                    fittedLayout === 'fitted-span' ? t('V fitted rows between edges.') :
                    fittedLayout === 'fitted-tips' ? t('V anchored narrow tips.') :
                    fittedLayout === 'fitted-repair' ? t('V filled gaps between stones.') : t('V evened out local gaps.')}
                </p> : <p className="text-xs text-ink-secondary" data-testid="density-result">
                  {densityApplied ? t('U adjusted row spacing. Actual gaps may vary.') : t('U kept the placement from T.')}
                </p>)}
            </>}
            {state.template && !artworkInfo?.pending && !artworkInfo?.error &&
              <PhysicalStonePreview stones={state.template.stones} />}
            {svgTool.autoRows === 'flowing' && state.template && !artworkInfo?.pending && !artworkInfo?.error &&
              <p className="text-xs text-ink-secondary" data-testid="flow-result">
                {!flowLayout ? t('T kept the placement from S.') :
                  flowLayout === 'flow-slide' ? t('T adjusted spacing along curves.') :
                  flowLayout === 'flow-blend' || flowLayout === 'flow-ease' ? t('T adjusted the transition from outline to fill.') :
                  flowLayout === 'flow-rim' || flowLayout === 'flow-band' || flowLayout === 'flow-double' ?
                    t('T grouped smaller stones into contour rows.') : t('T fitted new rows along the contour.')}
              </p>}
            {svgTool.autoRows === 'continuous' && state.template && !artworkInfo?.pending && !artworkInfo?.error &&
              <p className="text-xs text-ink-secondary" data-testid="continuous-result">
                {continuousRows ? t('S adjusted spacing along connected rows.') : t('S kept the placement from R.')}
              </p>}
            {svgTool.autoRows === 'regions' && state.template && !artworkInfo?.pending && !artworkInfo?.error &&
              <p className="text-xs text-ink-secondary" data-testid="region-result">
                {regionalRows ? t('R fitted rows to separate parts of this design.') : t('R kept the placement from Q.')}
              </p>}
            {svgTool.autoRows === 'shape' && state.template && !artworkInfo?.pending && !artworkInfo?.error &&
              <p className="text-xs text-ink-secondary" data-testid="shape-result">
                {shapeRows ? t('Q fitted rows to the geometry of this design.') : t('Q kept the adaptive fill for this design.')}
              </p>}
            {heart && !single && <p className="text-xs text-ink-secondary">{t('Select One size for the three P hearts.')}</p>}
            {heartRows && <p className="text-xs text-ink-secondary">{t('P redraws the heart to fit the width. Height follows the rows.')}</p>}
            <label className="block text-xs text-ink-secondary">{t('Placement style')}
              <select className="mt-1 w-full rounded-lg border border-border bg-surface p-2 text-sm text-ink"
                value={svgTool.artworkPlacement}
                onChange={event => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { artworkPlacement: event.target.value as typeof svgTool.artworkPlacement } })}>
                <option value="balanced">{t('Balanced')}</option>
                <option value="elegant">{t('Elegant')}</option>
                <option value="coverage">{t('Maximum coverage')}</option>
              </select>
            </label>
            <label className="block text-xs text-ink-secondary">{t('Size selection')}
              <select aria-label={t('Size selection')} className="mt-1 w-full rounded-lg border border-border bg-surface p-2 text-sm text-ink"
                value={single ? 'one' : policy}
                onChange={event => dispatch({ type: 'UPDATE_SVG_TOOL', updates: {
                  autoPolicy: event.target.value === 'one' ? (inventory.pair.includes(svgTool.stoneSize) ? svgTool.stoneSize : inventory.pair[1]) :
                    event.target.value === 'both' ? 'both' : 'auto',
                }})}>
                <option value="one">{t('One size')}</option>
                <option value="both" disabled={heartRows}>{t('Two sizes')}</option>
                <option value="auto" disabled={heartRows}>{t('Free choice')}</option>
              </select>
            </label>
            {single ? (
              <div role="group" aria-label={t('Available stone sizes')} className="grid grid-cols-3 gap-1">
                {autoSingles.map(size => (
                  <button type="button" key={size} aria-pressed={policy === size}
                    className={`rounded-lg border py-2 text-xs font-medium ${policy === size ? 'border-violet-400 bg-accent-500 text-white' : 'border-border bg-surface text-ink'}`}
                    onClick={() => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { autoPolicy: size } })}>
                    {policy === size && <span aria-hidden="true">✓ </span>}{size}
                  </button>
                ))}
              </div>
            ) : (
              <label className="block text-xs text-ink-secondary">{t('Available stone sizes')}
                <select aria-label={t('Available stone sizes')} className="mt-1 w-full rounded-lg border border-border bg-surface p-2 text-sm text-ink"
                  value={svgTool.autoPair ?? 'SS6+SS10'}
                  onChange={event => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { autoPair: event.target.value as typeof svgTool.autoPair } })}>
                  {autoPairs.map(pair => <option key={pair} value={pair}>{pair.replace('+', ' + ')}</option>)}
                </select>
              </label>
            )}
            <p className="text-xs text-ink-secondary">{single ? t('Only {size}. Test cut before production.', { size: policy }) :
              policy === 'both' ? t('Both sizes are required. Test cut before production.') :
              t('Auto uses one or both sizes. Test cut before production.')}</p>
            {artworkInfo?.warnings.filter(w=>w.startsWith('Branch missing near ')).map(w=><p role="alert" key={w} className="text-sm text-warning-700">{t('Part of the artwork is missing. Try a smaller stone or increase the width.')} {w}</p>)}
            {artworkInfo?.pending ? <p role="status" className="text-sm text-ink">{t('Placing stones…')}</p> :
              artworkInfo?.error ? <p role="alert" className="text-sm text-danger-600">{
                artworkInfo.error === 'EMPTY_PROTECTED_MASK'
                  ? t('No visible artwork. Check the background or invert the image.')
                  : artworkInfo.error === 'PROTECTED_FILL_UNAVAILABLE'
                  ? t('No complete fill fits. Increase the width or use smaller stones.')
                  : artworkInfo.error === 'HEART_UNAVAILABLE'
                  ? t('These rows need a gallery heart and one size. Try a wider heart or smaller stones.')
                  : artworkInfo.error === 'CURVES_UNAVAILABLE'
                  ? t('No continuous rows fit. Increase the width, use smaller stones or choose Fill areas.')
                  : artworkInfo.error === 'BOTH_SIZES_UNAVAILABLE'
                  ? t('No complete placement with both {pair}. Increase the width, change the pair or allow one size.',{pair:inventory.pair.join(' + ')})
                  : artworkInfo.error === 'COLOURS_UNAVAILABLE'
                  ? t('Some colours do not fit. Increase the width, use smaller stones or simplify the colours.')
                  : artworkInfo.error === 'SIZE_UNAVAILABLE'
                  ? t('No placement fits the selected sizes. Try a wider design or change the size selection.')
                  : artworkInfo.error + ' ' + t('Try a wider design or switch to Classic.')
              }</p> :
              state.template && <p className="text-sm font-medium text-ink" data-testid="auto-counts">
                {Object.entries(counts).map(([size, n]) => n + ' × ' + size).join(' · ')}
              </p>}
          </>}
          {enabled && <button type="button" className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-xs text-ink"
            onClick={() => setPilot(true)}>{svgTool.autoRows==='protected'?t('Compare with Lines'):t('Compare placements')}</button>}
        </section>
      )}
      {enabled && pilot && source && <dialog className="ae-dialog" ref={el => { if (el && !el.open) el.showModal(); }}
        onCancel={() => setPilot(false)} aria-label="Auto">
        <AutoStudio padding={state.paddingMm} measurements={Object.fromEntries(measuredHoles(calibration))}
          apply={({recipe,stones})=>{
            const autoPolicy = recipe.mode==='small' ? recipe.pair[0] : recipe.mode==='large' ? recipe.pair[1] : recipe.mode;
            dispatch({type:'APPLY_AUTO', template:{name:recipe.name,id:'auto-comparison',unit:'mm',stones},updates:{
              autoPolicy, autoPair:autoPairs.find(pair=>pair===recipe.pair.join('+')),autoRows:recipe.autoRows,
              artworkPlacement:recipe.design,visualGap:recipe.visualGap,
              ...linkedSize('width',recipe.width,sizes,lockedRatio,aspect)
            }});
            setPilot(false);
          }} settings={{
          imageThreshold: svgTool.imageThreshold, imageColorCount: svgTool.imageColorCount,
          imageInvert: svgTool.imageInvert, imageDetail: svgTool.imageDetail, layerRoles: svgTool.layerRoles,
          layerStoneColours: svgTool.layerStoneColours, preserveAspectRatio: svgTool.preserveAspectRatio,
          targetHeightMm: svgTool.targetHeightMm,
        }} visualGap={svgTool.visualGap} autoRows={svgTool.autoRows} initialPair={inventory.pair.join('+')} initialPolicy={inventory.mode} initialDesign={svgTool.artworkPlacement === 'classic' ? undefined : svgTool.artworkPlacement} start={startAuto} close={() => setPilot(false)} examples={[{
          source, name: svgTool.imageFileName || svgTool.svgFileName || 'Auto', width: svgTool.targetWidthMm || 150,
        }]} />
      </dialog>}
      {/* File Upload */}
      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-medium text-ink-secondary">{t('Upload artwork')}</span>
        <div
          tabIndex={0}
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onPaste={handlePaste}
          className="rounded-xl border border-dashed border-border bg-surface-sunken px-4 py-4 text-center text-sm text-ink-secondary transition hover:border-border-strong focus:border-accent-400"
        >
          <p>{t('Drag and drop or paste artwork here.')}</p>
          <p className="mt-1 text-xs text-ink-muted">{t('Use the file picker below if you prefer browsing.')}</p>
        </div>
        <input
          id={uploadInputId}
          type="file"
          accept=".svg,image/svg+xml,.png,.jpg,.jpeg,.webp,.bmp,.gif,image/png,image/jpeg,image/webp,image/bmp,image/gif"
          onChange={handleFileSelect}
          className="peer sr-only"
        />
        {/* The browser's own file button is in the browser's language; this one is ours. */}
        <span className="inline-flex w-fit cursor-pointer items-center rounded-md bg-accent-500 px-3 py-2 text-xs font-medium text-ink-inverse hover:bg-accent-600 peer-focus-visible:ring-2">
          {t('Choose a file')}
        </span>
        <span className="text-xs text-ink-muted">{t('Supports SVG, PNG, JPG, WEBP, BMP, and GIF.')}</span>
        {uploadError && (
          <span role="alert" className="rounded-xl border border-danger-500/30 bg-danger-50 px-3 py-2 text-xs text-danger-600">{uploadError}</span>
        )}
        {currentArtworkName && (
          <span className="text-xs text-ink-secondary mt-1">📄 {currentArtworkName}</span>
        )}
      </label>

      <LibraryAssetPicker
        currentName={svgTool.assetKind === 'image' ? svgTool.imageFileName : svgTool.svgFileName}
        onPick={(asset) => {
          if (asset.kind === 'svg') {
            const check = validateAssetUpload({ fileName: asset.fileName, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes, svgText: asset.svgText });
            if (!check.valid) {
              setUploadError(`${asset.name}: ${check.message}`);
              return;
            }
            setUploadError(null);
            dispatch({ type: 'UPDATE_SVG_TOOL', updates: { assetKind: 'svg', uploadedSvgText: asset.svgText, svgFileName: asset.fileName, uploadedImageDataUrl: null, imageFileName: null } });
          } else {
            setUploadError(null);
            dispatch({ type: 'UPDATE_SVG_TOOL', updates: { assetKind: 'image', uploadedImageDataUrl: asset.sourceDataUrl, imageFileName: asset.fileName, uploadedSvgText: null, svgFileName: null } });
          }
        }}
      />

      <ShapeGalleryPicker artwork selectedSvg={svgTool.uploadedSvgText}
        selectedName={svgTool.assetKind === 'svg' ? svgTool.svgFileName : null}
        onPick={(shape) => {
          setUploadError(null);
          setAutoSizeNote(null);
          setRecommendedSetup(null);
          dispatch({
            type: 'UPDATE_SVG_TOOL',
            updates: { autoRows: artworkShapes.some(s => s.svg === shape.svg) ? 'curves' : 'area', artworkPlacement: auto ? svgTool.artworkPlacement : undefined, assetKind: 'svg', uploadedSvgText: shape.svg, svgFileName: shape.label, uploadedImageDataUrl: null, imageFileName: null, densityPreset: 'airy' },
          });
        }}
      />

      {svgTool.assetKind === 'image' && svgTool.uploadedImageDataUrl && (
        <>
          <div className="overflow-hidden rounded-xl border border-border bg-surface-sunken">
            <div className="border-b border-border px-3 py-2 text-xs font-medium text-ink-secondary">{t('Original image')}</div>
            {/* eslint-disable-next-line @next/next/no-img-element -- client-side data: URI, no network fetch for next/image to optimize */}
            <img
              src={svgTool.uploadedImageDataUrl}
              alt={currentArtworkName ?? 'Uploaded artwork preview'}
              className="max-h-56 w-full object-contain bg-[radial-gradient(circle_at_top,_rgba(168,85,247,0.14),_transparent_35%),linear-gradient(180deg,_#111827,_#09090b)]"
            />
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-ink-secondary">{t('Number of stone colours')}</span>
            <div role="group" aria-label={t('Number of stone colours')} className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  aria-pressed={(svgTool.imageColorCount ?? 1) === count}
                  onClick={() => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { imageColorCount: count as 1 | 2 | 3 | 4 } })}
                  className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${(svgTool.imageColorCount ?? 1) === count ? 'border-accent-400 bg-accent-50 text-ink' : 'border-border bg-surface-sunken text-ink-secondary hover:border-border hover:bg-surface-raised'}`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          {sharedArtworkControls}

          <NumericInput
            label={t('Brightness cutoff')}
            value={svgTool.imageThreshold}
            onChange={(value) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { imageThreshold: typeof value === 'number' ? value : 128 } })}
            min={0}
            max={255}
            step={1}
            helpText={t('Only used for pictures without a plain background. Lower keeps only the darker parts.')}
          />

          <NumericInput
            label={t('Detail')}
            value={svgTool.imageDetail}
            onChange={(value) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { imageDetail: typeof value === 'number' ? value : 128 } })}
            min={0}
            max={255}
            step={1}
            helpText={t('Higher keeps small details. Lower smooths away specks and holes.')}
          />

          <label className="flex items-center gap-2 text-sm text-ink-secondary">
            <input
              type="checkbox"
              checked={svgTool.imageInvert}
              onChange={(e) => dispatch({ type: 'UPDATE_SVG_TOOL', updates: { imageInvert: e.target.checked } })}
              className="h-3.5 w-3.5 rounded"
            />
            {t('Stones on the background instead of the shape')}
          </label>
        </>
      )}

      {svgTool.assetKind === 'svg' && svgTool.uploadedSvgText && <>{sharedArtworkControls}</>}
    </div>
  );
}
