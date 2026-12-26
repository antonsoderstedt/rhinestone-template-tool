'use client';

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useFontCatalogRevision } from '@/app/lib/useFontCatalog';
import { DEFAULT_PREVIEW_TEXT } from '../lib/fontLaunch';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { WorkspaceAsset } from '../lib/workspaceVault';
import {
  DEFAULT_HTV_STATE,
  createHtvTextLayer,
  createHtvVectorLayer,
  htvReducer,
  type HtvLayer,
  type HtvVectorLayer,
} from './HtvState';
import { combineVectorLayers, offsetVectorLayerPolylines } from './htvFormOps';
import { useStudioTheme } from '../lib/studioTheme';
import StudioToolSearch from '../components/StudioToolSearch';
import HtvTopbar from './HtvTopbar';
import HtvToolsPanel from './HtvToolsPanel';
import HtvCanvas from './HtvCanvas';
import HtvLettering from './HtvLettering';
import { useHtvDraft } from './useHtvDraft';
import HtvInspectorPanel from './HtvInspectorPanel';
import HtvSilhouetteConverterModal from './HtvSilhouetteConverterModal';
import HtvGarmentPreviewPanel from './HtvGarmentPreviewPanel';
import HtvGarmentStage from './HtvGarmentStage';
import dynamic from 'next/dynamic';
import { ProductionCheck } from '../components/ProductionCheck';
import { htvRevision, saveHtvProject } from './htvProject';
import { htvPdf, htvProduction } from './htvProduction';
import HtvColourFilesPanel from './HtvColourFilesPanel';
import { createHtvSvgExport, HTV_REGISTRATION_BAND_MM, type HtvExportOptions } from './htvExport';
import { MAX_HTV_DESIGN_BYTES, htvDesignFileName, isHtvDesignFileName, parseHtvDesign, checkedHtvDesign } from './htvDesignFile';
import { saveHtvTemplate } from '../lib/catalog/studioCatalog';
import type { SaveTemplateOptions } from '../lib/catalog/saveTemplate';
import type { SaveCatalogResult } from '../editor/SaveCatalogTemplate';
// Loaded when first needed: three.js alone is ~300 KiB and most visits never open the 3D tab or the export dialog.
const HtvGarment3D = dynamic(() => import('./HtvGarment3D'), { ssr: false });
const ExportDialog = dynamic(() => import('../components/ExportDialog'));
import { describeExportFilename } from '../components/summarizeExportStatus';
import { sanitizeExportFilename } from '../components/exportDialogHelpers';
import { centerPolylines, hasVisibleArtwork } from './htvGeometry';
import { createShapePolylines, getShapeDisplayName, type HtvShapeId } from './htvShapeLibrary';
import { getDesignTemplate, type HtvDesignTemplateId } from './htvDesignTemplates';
import { getPlacementsForGarmentType } from './htvPlacementZones';
import { findHtvSizeIssues, summarizeHtvSize } from './htvSizeCheck';
import { planFitToPlacement } from './htvFitToPlacement';
import { getPlacementZoneSizeMm } from './htvPlacementZones';
import { useMeasuredTextSizes } from './useMeasuredTextSizes';
import { KeyboardShortcutsHost } from '../components/KeyboardShortcuts';
import MobileStudioBar from '../components/MobileStudioBar';
import { useIsMobileStudio } from '../lib/useMediaQuery';
import { Download, Plus, SlidersHorizontal } from 'lucide-react';
import { isKeyHandlingWidget, isModalOpen, resolveStudioShortcut } from '../lib/studioShortcuts';
import { decodeRasterImageDataUrl } from '../lib/rasterImageDecode';
import {
  DEFAULT_OUTLINE_FONT_ID,
  isAvailableOutlineFontId,
  listOutlineFonts,
  svgStringToPolylines,
  type TraceableImageData,
} from '@/src/lib/rhinestone-engine/index';
import {
  isHtvDesignEntry,
  deserializeHtvState,
  EMPTY_WORKSPACE_VAULT,
  findAssetById,
  findHtvDesignById,
  readWorkspaceVault,
} from '../lib/workspaceVault';

import { useLanguage, useT } from '../lib/i18n';
import { trackExport } from '../lib/tracking/track';
const DEFAULT_TEXT_FONT_ID = listOutlineFonts().find((f) => !f.isLegacy)?.fontId ?? '';

export default function HtvShell() {
  const t = useT();
  const { theme, toggleTheme } = useStudioTheme();
  const searchParams = useSearchParams();
  const [state, dispatch] = useReducer(htvReducer, DEFAULT_HTV_STATE);
  const [toast, setToast] = useState<{ message: string; tone: 'success' | 'warning' | 'error' } | null>(null);
  const sv = useLanguage() === 'sv';
  const [lettering, setLettering] = useState<'auto' | 'open' | 'closed'>('auto');
  const draftWarning = useCallback(() => setToast({ tone: 'warning', message: sv
    ? 'Utkastet kunde inte sparas permanent. Ladda ner en designfil för att behålla ändringarna.'
    : 'Your draft could not be saved permanently. Download a design file to keep these edits.' }), [sv]);
  const beginDraft = useHtvDraft(state, draftWarning);
  const documentRef = useRef(state);
  useEffect(() => { documentRef.current = state; }, [state]);
  const projectName = state.projectName === DEFAULT_HTV_STATE.projectName ? t('Untitled HTV Design') : state.projectName;
  const [missingDesign, setMissingDesign] = useState(false);
  const [opened, setOpened] = useState<ReturnType<typeof htvRevision> | null>(null);
  const saving = useRef(false);
  const [garmentPreviewOpen, setGarmentPreviewOpen] = useState(false);
  const [designSurface, setDesignSurface] = useState<'canvas' | 'garment' | '3d'>('canvas');
  // Phones and tablets: which panel the bottom bar has open under the canvas.
  const [mobilePanel, setMobilePanel] = useState<'none' | 'add' | 'inspect'>('none');
  const isMobile = useIsMobileStudio();
  const [placementOverlayMode, setPlacementOverlayMode] = useState<'active-only' | 'all-active'>('all-active');
  const [pendingImage, setPendingImage] = useState<{ image: TraceableImageData; previewDataUrl: string } | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [libraryAssets, setLibraryAssets] = useState<WorkspaceAsset[]>([]);
  const [workspaceVault, setWorkspaceVault] = useState(EMPTY_WORKSPACE_VAULT);
  const nextLayerIdRef = useRef(0);
  const handledQueryRef = useRef<string | null>(null);
  const fontCatalogRevision = useFontCatalogRevision();

  useEffect(() => {
    const sync = () => {
      const vault = readWorkspaceVault();
      queueMicrotask(() => {
        setWorkspaceVault(vault);
        setLibraryAssets(vault.assets.filter((asset) => !asset.archived).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)));
      });
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('focus', sync); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 5000 : 3000);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const syncNextLayerId = useCallback((layerIds: readonly { id: string }[]) => {
    let max = 0;
    for (const layer of layerIds) {
      const match = /(\d+)$/.exec(layer.id);
      if (!match) continue;
      const value = Number(match[1]);
      if (value > max) max = value;
    }
    nextLayerIdRef.current = max + 1;
  }, []);

  const createLayerId = useCallback((prefix: string) => {
    const id = `${prefix}-${nextLayerIdRef.current}`;
    nextLayerIdRef.current += 1;
    return id;
  }, []);

  const handleAddText = useCallback(() => {
    const layer = createHtvTextLayer({ id: createLayerId('text'), fontId: DEFAULT_TEXT_FONT_ID, text: 'TEXT', placementId: state.garment.placementZone });
    dispatch({ type: 'ADD_LAYERS', layers: [layer] });
  }, [createLayerId, state.garment.placementZone]);

  const handleAddShape = useCallback((shapeId: HtvShapeId) => {
    const { polylines, widthMm, heightMm } = createShapePolylines(shapeId);
    const layer = createHtvVectorLayer({
      id: createLayerId('shape'),
      name: getShapeDisplayName(shapeId),
      polylines,
      naturalWidthMm: widthMm,
      naturalHeightMm: heightMm,
      placementId: state.garment.placementZone,
      sourceKind: 'library-asset',
    });
    dispatch({ type: 'ADD_LAYERS', layers: [layer] });
  }, [createLayerId, state.garment.placementZone]);

  const handleAddTemplate = useCallback((templateId: HtvDesignTemplateId) => {
    const template = getDesignTemplate(templateId);
    if (!template) return;
    const layers = template.build(createLayerId, DEFAULT_TEXT_FONT_ID)
      .map((layer) => ({ ...layer, placementId: state.garment.placementZone }));
    dispatch({ type: 'ADD_LAYERS', layers });
  }, [createLayerId, state.garment.placementZone]);

  const handleCombineLayers = useCallback((ids: string[]) => {
    const layers = state.layers.filter((l): l is HtvVectorLayer => ids.includes(l.id) && l.type === 'vector' && !l.locked && l.visible && l.placementId === state.garment.placementZone);
    if (layers.length < 2) return;
    const { polylines, widthMm, heightMm, centerX, centerY } = combineVectorLayers(layers);
    if (!polylines.length) return;
    const newLayer = createHtvVectorLayer({
      id: createLayerId('combine'),
      name: 'Combined shape',
      polylines,
      naturalWidthMm: widthMm,
      naturalHeightMm: heightMm,
      sourceKind: 'library-asset',
      placementId: layers[0]!.placementId,
      x: centerX, y: centerY,
      colorId: layers[0]!.colorId,
    });
    dispatch({ type: 'COMBINE_LAYERS', ids: layers.map((layer) => layer.id), layer: newLayer });
  }, [state.layers, state.garment.placementZone, createLayerId]);

  const handleOffsetLayer = useCallback((id: string, offsetMm: number) => {
    const layer = state.layers.find((l) => l.id === id);
    if (!layer || layer.type !== 'vector' || layer.locked || !layer.visible) return;
    const { polylines, widthMm, heightMm } = offsetVectorLayerPolylines(layer, offsetMm / layer.scale);
    const newLayer = createHtvVectorLayer({
      id: createLayerId('offset'),
      name: `${layer.name} outline`,
      polylines,
      naturalWidthMm: widthMm,
      naturalHeightMm: heightMm,
      sourceKind: 'library-asset',
      colorId: layer.colorId,
      placementId: layer.placementId,
      flipX: layer.flipX,
      flipY: layer.flipY,
      x: layer.x,
      y: layer.y,
      rotationDeg: layer.rotationDeg,
      scale: layer.scale,
    });
    dispatch({ type: 'ADD_LAYERS', layers: [newLayer] });
  }, [state.layers, createLayerId]);

  // A conflict creates a different project. A reload must follow the copy,
  // and reopening an uploaded file must never target the previous design.
  const rememberDesign = useCallback((id = '') => {
    const url = new URL(location.href);
    for (const key of ['designId','asset','font','text']) url.searchParams.delete(key);
    if (id) url.searchParams.set('designId',id);
    handledQueryRef.current = id + '|||';
    if (url.href !== location.href) window.history.replaceState(null,'',url);
  }, []);

  const loadDesign = useCallback((next: typeof state, revision: ReturnType<typeof htvRevision> | null = null) => {
    beginDraft(next);
    dispatch({ type: 'LOAD_STATE', state: next });
    setMissingDesign(false);
    setOpened(revision);
    rememberDesign(revision?.id);
    setLettering('auto');
    setSaveFailed(false);
  }, [beginDraft, rememberDesign]);

  const openById = useCallback((id: string) => {
    const design = findHtvDesignById(id);
    if (!isHtvDesignEntry(design)) {
      setMissingDesign(true);
      return false;
    }
    loadDesign(deserializeHtvState({ ...design.snapshot, projectName: design.name }), htvRevision(design));
    return true;
  }, [loadDesign]);

  const handleImportFile = useCallback(async (file: File): Promise<boolean> => {
    if (isHtvDesignFileName(file.name)) {
      // A saved HTV design: it replaces the design on the screen, as opening one from My Designs does.
      if (file.size > MAX_HTV_DESIGN_BYTES) {
        setToast({ message: t('This design file is too large to open.'), tone: 'error' });
        return false;
      }
      const parsed = parseHtvDesign(await file.text());
      if (!parsed.ok) {
        const reason = parsed.reason === 'newer'
          ? t('This design file was made by a newer version of the studio.')
          : parsed.reason === 'invalid'
            ? t('This design file is damaged: {why}', { why: parsed.detail ?? '' })
            : t('This is not an HTV design file.');
        setToast({ message: reason, tone: 'error' });
        return false;
      }
      loadDesign(parsed.state);
      setToast({ message: t('Opened “{name}”.', { name: parsed.state.projectName }), tone: 'success' });
      return true;
    }
    const isSvg = file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');
    try {
      if (isSvg) {
        const text = await file.text();
        const raw = svgStringToPolylines(text);
        if (raw.length === 0) {
          setToast({ message: sv ? 'Inga läsbara former hittades i SVG-filen.' : 'This SVG had no shapes the importer could read.', tone: 'warning' });
          return false;
        }
        const { polylines, widthMm, heightMm } = centerPolylines(raw);
        const layer = createHtvVectorLayer({
          id: createLayerId('svg'),
          name: file.name.replace(/\.svg$/i, ''),
          polylines,
          naturalWidthMm: widthMm,
          naturalHeightMm: heightMm,
          placementId: state.garment.placementZone,
          sourceKind: 'svg-upload',
        });
        dispatch({ type: 'ADD_LAYERS', layers: [layer] });
        return true;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = () => reject(new Error('Could not read the file.'));
        reader.readAsDataURL(file);
      });
      const image = await decodeRasterImageDataUrl(dataUrl);
      setPendingImage({ image, previewDataUrl: dataUrl });
      return true;
    } catch (err) {
      setToast({ message: err instanceof Error ? err.message : 'Could not import this file.', tone: 'error' });
      return false;
    }
  }, [createLayerId, state.garment.placementZone, t, loadDesign, sv]);

  const refreshLibraryAssets = useCallback(() => {
    const vault = readWorkspaceVault();
    setLibraryAssets(vault.assets.filter((asset) => !asset.archived).sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)));
  }, []);

  useEffect(() => {
    const handleFocus = () => refreshLibraryAssets();
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleFocus);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleFocus);
    };
  }, [refreshLibraryAssets]);

  const insertWorkspaceAsset = useCallback(async (asset: WorkspaceAsset) => {
    dispatch({ type: 'SET_PROJECT_NAME', name: asset.name });
    if (asset.kind === 'svg' && asset.svgText) {
      const raw = svgStringToPolylines(asset.svgText);
      if (raw.length === 0) {
        setToast({ message: 'This library SVG had no readable shapes.', tone: 'warning' });
        return;
      }
      const { polylines, widthMm, heightMm } = centerPolylines(raw);
      dispatch({
        type: 'ADD_LAYERS',
        layers: [createHtvVectorLayer({
          id: createLayerId('svg'),
          name: asset.name,
          polylines,
          naturalWidthMm: widthMm,
          naturalHeightMm: heightMm,
          placementId: state.garment.placementZone,
          sourceKind: 'svg-upload',
        })],
      });
      return;
    }

    const image = await decodeRasterImageDataUrl(asset.sourceDataUrl);
    setPendingImage({ image, previewDataUrl: asset.sourceDataUrl });
  }, [createLayerId, state.garment.placementZone]);

  const handleAddLibraryAsset = useCallback(async (assetId: string) => {
    const asset = findAssetById(assetId);
    if (!asset) {
      setToast({ message: 'That library asset could not be found.', tone: 'warning' });
      refreshLibraryAssets();
      return;
    }
    await insertWorkspaceAsset(asset);
  }, [insertWorkspaceAsset, refreshLibraryAssets]);

  const handleApplySilhouette = useCallback((result: { polylines: ReturnType<typeof centerPolylines>['polylines']; widthMm: number; heightMm: number }) => {
    const layer = createHtvVectorLayer({
      id: createLayerId('trace'),
      name: 'Traced image',
      polylines: result.polylines,
      naturalWidthMm: result.widthMm,
      naturalHeightMm: result.heightMm,
      placementId: state.garment.placementZone,
      sourceKind: 'silhouette-trace',
    });
    dispatch({ type: 'ADD_LAYERS', layers: [layer] });
    setPendingImage(null);
  }, [createLayerId, state.garment.placementZone]);

  /** Downloads the design as an `.htv.json` file, to keep, move to another device or send. */
  const handleDownloadDesignFile = useCallback(() => {
    const raw = checkedHtvDesign({ ...state, projectName });
    if (!raw) {
      setToast({ message: sv ? 'Filen kan inte öppnas igen. Kontrollera mått, textlängd och antal lager.' : 'The file cannot be reopened. Check dimensions, text length and layer count.', tone: 'error' });
      return;
    }
    const filename = htvDesignFileName(projectName || 'htv-design');
    const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    trackExport(filename);
    setToast({ message: t('Saved the design file {name}.', { name: filename }), tone: 'success' });
  }, [state, t, projectName, sv]);

  /** Keeps the design in the site's template catalog: the design file and a small picture of the cut shapes. */
  const handleSaveCatalogTemplate = useCallback(async (options: SaveTemplateOptions, existingIds: string[]): Promise<SaveCatalogResult> => {
    if (state.layers.length === 0) return { ok: false, reason: 'nothing' };
    const name = options.name.trim() || projectName;
    // The picture shows the layers of the placement being worked on (or all of them when that one is empty); a design with nothing to
    // draw (only hidden layers) is still saved, without a picture.
    const onPlacement = state.layers.filter((layer) => layer.placementId === state.garment.placementZone);
    let preview: string | null = null;
    try {
      preview = (await createHtvSvgExport(onPlacement.length > 0 ? onPlacement : state.layers, name, { marginMm: 2 })).svg;
    } catch {
      preview = null;
    }
    const raw = checkedHtvDesign({ ...state, projectName: name });
    return raw ? saveHtvTemplate(raw, preview, options, existingIds) : { ok: false, reason: 'too-big' };
  }, [state, projectName]);

  const handleSaveDesign = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    const save = () => documentRef.current === state ? saveHtvProject({ ...state, projectName }, opened, sv) : null;
    try {
      const result = navigator.locks ? await navigator.locks.request('rt-htv-save', save) : save();
      if (!result) {
        setSaveFailed(true);
        setToast(null);
        return;
      }
      const { entry, conflict } = result;
      setSaveFailed(false);
      setMissingDesign(false);
      setWorkspaceVault(readWorkspaceVault());
      setOpened(htvRevision(entry));
      rememberDesign(entry.designId);
      beginDraft({ ...state, projectName: entry.name }, true);
      if (state.projectName !== entry.name) dispatch({ type: 'SET_PROJECT_NAME', name: entry.name });
      setToast(conflict
        ? { tone: 'warning', message: sv ? 'Projektet ändrades eller togs bort i en annan flik. Dina ändringar sparades som en egen kopia.' : 'The project changed or was removed elsewhere. Your edits were saved as a separate copy.' }
        : { tone: 'success', message: sv ? 'HTV-designen sparades i Projekt.' : 'HTV design saved to My Designs.' });
    } catch {
      setSaveFailed(true);
    } finally {
      saving.current = false;
    }
  }, [state, opened, projectName, sv, beginDraft, rememberDesign]);

  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const [htvExportOptions, setHtvExportOptions] = useState<Required<Pick<HtvExportOptions, 'mirror' | 'weedBorder' | 'registrationMarks'>>>({
    mirror: true,
    weedBorder: false,
    registrationMarks: false,
  });
  const [htvExportPreview, setHtvExportPreview] = useState<{
    forLayers: readonly HtvLayer[];
    forOptions: typeof htvExportOptions;
    forMarginMm: number;
    svg: string | null;
    widthMm: number | null;
    heightMm: number | null;
    designWidthMm: number | null;
    designHeightMm: number | null;
    layerCount: number;
    error: string | null;
  } | null>(null);

  const exportLayers = useMemo(
    () => state.layers.filter((layer) => layer.placementId === state.garment.placementZone),
    [state.garment.placementZone, state.layers],
  );
  const weedMarginMm = workspaceVault.settings.htvWeedMarginMm;
  const cutMarginMm = weedMarginMm + (htvExportOptions.registrationMarks ? HTV_REGISTRATION_BAND_MM : 0);
  const exportOptions = useMemo(() => ({ ...htvExportOptions, marginMm: weedMarginMm }), [htvExportOptions, weedMarginMm]);
  const measuredTextSizes = useMeasuredTextSizes(state.layers);
  const sizeSummary = useMemo(
    () => summarizeHtvSize(state.layers, state.garment.placementZone, state.garment.type, cutMarginMm, measuredTextSizes, state.garment.size),
    [state.layers, state.garment.placementZone, state.garment.type, state.garment.size, cutMarginMm, measuredTextSizes],
  );

  // The one-click fix for a design that is bigger than its placement area or than a mat.
  const fitPlan = useMemo(
    () => (sizeSummary.issues.some((issue) => issue.id === 'exceeds-placement' || issue.id === 'exceeds-mat')
      ? planFitToPlacement(exportLayers, sizeSummary.zoneSizeMm, measuredTextSizes, cutMarginMm)
      : null),
    [exportLayers, measuredTextSizes, sizeSummary.issues, sizeSummary.zoneSizeMm, cutMarginMm],
  );
  const fitToPlacement = useCallback(() => {
    if (!fitPlan) return;
    dispatch({ type: 'BATCH_UPDATE_LAYERS', updates: fitPlan.updates });
    setToast({ message: sv ? `Motivet anpassades till ${Math.round(fitPlan.scale * 100)} % av den tidigare storleken.` : `Made the design ${Math.round(fitPlan.scale * 100)}% of its size so it fits.`, tone: 'success' });
  }, [fitPlan, sv]);

  useEffect(() => {
    if (!exportDialogOpen) return;
    let cancelled = false;
    void createHtvSvgExport(exportLayers, state.projectName, { ...htvExportOptions, marginMm: weedMarginMm })
      .then((result) => {
        if (cancelled) return;
        setHtvExportPreview({
          forLayers: exportLayers,
          forOptions: htvExportOptions,
          forMarginMm: weedMarginMm,
          svg: result.svg,
          widthMm: result.widthMm,
          heightMm: result.heightMm,
          designWidthMm: result.designWidthMm,
          designHeightMm: result.designHeightMm,
          layerCount: result.layerCount,
          error: null,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setHtvExportPreview({
          forLayers: exportLayers,
          forOptions: htvExportOptions,
          forMarginMm: weedMarginMm,
          svg: null,
          widthMm: null,
          heightMm: null,
          designWidthMm: null,
          designHeightMm: null,
          layerCount: 0,
          error: sv ? 'Inga skärlinjer kunde skapas. Kontrollera synliga lager och typsnitt.' : err instanceof Error ? err.message : 'Could not prepare the export.',
        });
      });
    return () => { cancelled = true; };
  }, [exportDialogOpen, exportLayers, htvExportOptions, state.projectName, weedMarginMm, sv]);

  const htvExportFresh = htvExportPreview
    && htvExportPreview.forLayers === exportLayers
    && htvExportPreview.forOptions === htvExportOptions
    && htvExportPreview.forMarginMm === weedMarginMm
    ? htvExportPreview
    : null;

  // The export dialog already reports whether the file fits a mat; here we add whether the artwork fits its placement, using the exact size.
  const exportPlacementNotes = useMemo(() => {
    if (!htvExportFresh || htvExportFresh.designWidthMm === null || htvExportFresh.designHeightMm === null) return [];
    return findHtvSizeIssues({
      designSizeMm: { widthMm: htvExportFresh.designWidthMm, heightMm: htvExportFresh.designHeightMm },
      zoneSizeMm: getPlacementZoneSizeMm(state.garment.type, state.garment.placementZone, state.garment.size),
      zoneName: sizeSummary.zoneName,
      weedMarginMm,
    })
      .filter((issue) => issue.id === 'exceeds-placement')
      .map((issue) => ({ tone: 'warning' as const, text: sv ? `Minska motivet till tryckytan ${sizeSummary.zoneSizeMm.widthMm} × ${sizeSummary.zoneSizeMm.heightMm} mm eller byt placering.` : issue.message }));
  }, [htvExportFresh, sv, sizeSummary.zoneSizeMm, sizeSummary.zoneName, state.garment.placementZone, state.garment.type, state.garment.size, weedMarginMm]);

  const handleExport = useCallback(() => {
    if (!sizeSummary.designSizeMm || !exportLayers.some(hasVisibleArtwork)) {
      setToast({ message: sv ? 'Lägg till ett synligt lager på den valda placeringen.' : 'Nothing to export yet. Add a layer to the active placement first.', tone: 'warning' });
      return;
    }
    setExportDialogOpen(true);
  }, [exportLayers, sizeSummary.designSizeMm, sv]);

  const handleExportDownload = useCallback((filename: string) => {
    if (!htvExportFresh?.svg) return;
    const blob = new Blob([htvExportFresh.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    trackExport(filename);
    setExportDialogOpen(false);
    setToast({ message: sv ? `${htvExportFresh.layerCount} lager exporterades som SVG.` : `Exported ${htvExportFresh.layerCount} layer(s) as SVG.`, tone: 'success' });
  }, [htvExportFresh, sv]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isKeyHandlingWidget(e.target) || isModalOpen()) return;

      const editable = state.layers.filter((layer) => layer.placementId === state.garment.placementZone && layer.visible && !layer.locked);
      const selection = editable.filter((layer) => state.selectedLayerIds.has(layer.id)).map((layer) => layer.id);
      if (e.key === 'Escape' && state.selectedLayerIds.size > 0) {
        e.preventDefault();
        dispatch({ type: 'SET_SELECTED_LAYERS', ids: [] });
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedLayerIds.size > 0) {
        e.preventDefault();
        dispatch({ type: 'DELETE_LAYERS', ids: selection });
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && state.selectedLayerIds.size > 0) {
        e.preventDefault();
        dispatch({ type: 'DUPLICATE_LAYERS', ids: selection });
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'UNDO' });
      }
      if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        dispatch({ type: 'REDO' });
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        dispatch({ type: 'SET_SELECTED_LAYERS', ids: editable.map((l) => l.id) });
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && state.selectedLayerIds.size > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const updates = editable
          .filter((l) => state.selectedLayerIds.has(l.id))
          .map((l) => ({ id: l.id, updates: { x: l.x + dx, y: l.y + dy } }));
        dispatch({ type: 'BATCH_UPDATE_LAYERS', updates });
      }

      // Save, export, view (fit / zoom). `?` is handled by <KeyboardShortcutsHost>.
      const shortcut = resolveStudioShortcut(e, { tools: false, nudgeStepMm: 1, nudgeShiftStepMm: 10 });
      if (!shortcut) return;
      if (shortcut.type === 'save') {
        e.preventDefault();
        handleSaveDesign();
      } else if (shortcut.type === 'export') {
        e.preventDefault();
        handleExport();
      } else if (shortcut.type === 'fit' || shortcut.type === 'zoom-reset') {
        e.preventDefault();
        dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: 1, panX: 0, panY: 0 } });
      } else if (shortcut.type === 'zoom-in') {
        e.preventDefault();
        dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: Math.min(state.canvas.zoom * 1.2, 5) } });
      } else if (shortcut.type === 'zoom-out') {
        e.preventDefault();
        dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: Math.max(state.canvas.zoom / 1.2, 0.2) } });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state.selectedLayerIds, state.layers, state.garment.placementZone, state.canvas.zoom, handleSaveDesign, handleExport]);

  // On a phone, adding something (text, a shape, a file…) moves on to the inspector so it can be edited at once.
  function showLettering() {
    setMobilePanel('none');
    setDesignSurface('canvas');
    setLettering('open');
  }

  const showInspectorOnPhone = () => {
    setLettering('auto');
    if (isMobile) setMobilePanel('inspect');
  };

  const activePlacementLayers = state.layers.filter((layer) => layer.placementId === state.garment.placementZone);
  const visibleCount = activePlacementLayers.filter(hasVisibleArtwork).length;
  const production = htvProduction(sizeSummary, visibleCount, state.layers.length - visibleCount, htvExportOptions.mirror, sv);
  const canExport = production.state !== 'blocked';

  useEffect(() => {
    const activePlacements = getPlacementsForGarmentType(state.garment.type).map((item) => item.id);
    if (!activePlacements.includes(state.garment.placementZone)) {
      const fallback = activePlacements[0] ?? 'full-front';
      dispatch({ type: 'UPDATE_GARMENT', updates: { placementZone: fallback, activePlacementZones: [fallback], size: state.garment.type === 'tote' ? 'OS' : state.garment.size === 'OS' ? 'M' : state.garment.size } });
    }
  }, [state.garment.type, state.garment.placementZone, state.garment.size]);

  useEffect(() => {
    const placementLayers = state.layers.filter((layer) => layer.placementId === state.garment.placementZone);
    const selectionForPlacement = [...state.selectedLayerIds].filter((id) => placementLayers.some((layer) => layer.id === id));
    if (selectionForPlacement.length !== state.selectedLayerIds.size) {
      dispatch({ type: 'SET_SELECTED_LAYERS', ids: selectionForPlacement });
    }
  }, [state.garment.placementZone, state.layers, state.selectedLayerIds]);

  useEffect(() => {
    syncNextLayerId(state.layers);
  }, [state.layers, syncNextLayerId]);

  useEffect(() => {
    const designId = searchParams.get('designId');
    const assetId = searchParams.get('asset');
    const fontId = searchParams.get('font');
    const launchText = searchParams.get('text');
    const queryKey = `${designId ?? ''}|${assetId ?? ''}|${fontId ?? ''}|${launchText ?? ''}`;

    if (searchParams.toString() !== new URLSearchParams(location.search).toString()) return;
    if (queryKey === '|||') return;
    if (handledQueryRef.current === queryKey) return;
    // A font from the font library can only be found once the library's catalog has loaded.
    if (fontId && fontCatalogRevision === 0) return;

    const applyQueryIntent = async () => {
      if (designId) {
        handledQueryRef.current = queryKey;
        openById(designId);
        return;
      }

      if (assetId) {
        const asset = findAssetById(assetId);
        if (asset) {
          await insertWorkspaceAsset(asset);
          handledQueryRef.current = queryKey;
          return;
        }
      }

      if (fontId) {
        const resolvedFontId = isAvailableOutlineFontId(fontId) ? fontId : DEFAULT_OUTLINE_FONT_ID;
        if (resolvedFontId !== fontId) {
          setToast({ message: 'Font not found — using a default font instead.', tone: 'warning' });
        }
        dispatch({ type: 'SET_PROJECT_NAME', name: `${launchText ?? 'Preview'} HTV Design` });
        dispatch({
          type: 'ADD_LAYERS',
          layers: [createHtvTextLayer({
            id: createLayerId('text'),
            text: launchText ?? DEFAULT_PREVIEW_TEXT,
            fontId: resolvedFontId,
            placementId: state.garment.placementZone,
          })],
        });
        handledQueryRef.current = queryKey;
      }
    };

    void applyQueryIntent();
  }, [openById, createLayerId, fontCatalogRevision, searchParams, insertWorkspaceAsset, state.garment.placementZone]);

  return (
    <div data-tool-scope="" data-theme={theme} className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[var(--studio-bg)] text-[var(--studio-ink)]">
      <KeyboardShortcutsHost studio="htv" />
      <HtvTopbar
        search={<StudioToolSearch
          examples={sv ? 'namn, lager, tryckyta' : 'name, layers, placement'}
          revealPanel={panel => { if (panel === 'add' || panel === 'inspect') setMobilePanel(panel); }}
          views={[
            ...(canExport ? [{ sv: 'Granska skärfilen', en: 'Review cut file', terms: 'svg exportera download export spegelvänd passmärken skärfiler colour files mirror weed rensa färger', show: handleExport }] : []),
            { sv: 'Namntryck på mått', en: 'Sized name print', terms: 'text skriva ord båge bågformad bold lettering teckensnitt', show: showLettering },
            { sv: 'Designa på plagget', en: 'Design on garment', terms: 'tröja förhandsvisning garment preview', show: () => { setMobilePanel('none'); setDesignSurface('garment'); } },
            { sv: 'Vrid plagget i 3D', en: 'Rotate garment in 3D', terms: 'snurra rotera preview förhandsvisning', show: () => { setMobilePanel('none'); setDesignSurface('3d'); } },
            { sv: 'Tillbaka till arbetsytan', en: 'Return to canvas', terms: 'yta canvas arbetsyta', show: () => { setMobilePanel('none'); setDesignSurface('canvas'); } },
          ]}
        />}
        projectName={projectName}
        canUndo={state.history.past.length > 0}
        canRedo={state.history.future.length > 0}
        canExport={canExport}
        canPreviewGarment={activePlacementLayers.length > 0}
        designSurface={designSurface}
        recentDesigns={workspaceVault.htvDesigns.filter(isHtvDesignEntry).slice(0, 5).map((design) => ({ id: design.designId, name: design.name }))}
        dispatch={dispatch}
        onSaveDesign={handleSaveDesign}
        onOpenRecent={openById}
        onExport={handleExport}
        onOpenGarmentPreview={() => setGarmentPreviewOpen(true)}
        onToggleDesignSurface={setDesignSurface}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {missingDesign && (
        <div role="alert" className="flex flex-wrap items-center gap-3 bg-amber-50 px-4 py-2 text-sm text-amber-950">
          <span>{sv ? 'Projektet saknas eller går inte att öppna i den här webbläsaren.' : 'This project is missing or cannot be opened in this browser.'}</span>
          <Link className="font-medium underline" href="/designs">{sv ? 'Visa projekt' : 'View projects'}</Link>
          <label className="cursor-pointer font-medium underline focus-within:outline">
            {sv ? 'Öppna designfil' : 'Open design file'}
            <input type="file" accept=".json" className="sr-only" onChange={event => {
              const file = event.target.files?.[0];
              if (file) void handleImportFile(file);
              event.target.value = '';
            }} />
          </label>
          <button className="underline" onClick={() => setMissingDesign(false)}>{sv ? 'Stäng' : 'Close'}</button>
        </div>
      )}
      {state.layers.length > 0 && <ProductionCheck {...production} action={<>
        {fitPlan && <button type="button" className="font-semibold underline" onClick={fitToPlacement}>
          {sv ? 'Anpassa till tryckytan' : 'Fit to the print area'}
        </button>}
        {opened ? (
          <>
          <Link className="text-xs font-semibold underline" href={`/studio3?tool=registration&htv=${encodeURIComponent(opened.id)}`}>
            {sv ? 'Passning i Studio 3 · senast sparade version' : 'Align in Studio 3 · last saved version'}
          </Link>
          <Link className="text-xs underline" href={`/combine?htv=${encodeURIComponent(opened.id)}`}>
            {sv ? 'Kombinera med strass · senast sparade version' : 'Combine with rhinestones · last saved version'}
          </Link>
          </>
        ) : (
          <button className="text-xs underline" onClick={handleSaveDesign}>
            {sv ? 'Spara först för att kombinera med strass' : 'Save first to combine with rhinestones'}
          </button>
        )}
      </>} />}

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--studio-bg)] lg:flex-row">
        <div className={`order-2 min-h-0 w-full shrink-0 overflow-hidden border-t border-[var(--studio-border)] max-lg:h-[44dvh] ${mobilePanel !== 'add' ? 'max-lg:hidden' : ''} lg:order-none lg:h-full lg:max-h-none lg:w-[272px] lg:border-t-0`}>
          <HtvToolsPanel
            state={state}
            dispatch={dispatch}
            libraryAssets={libraryAssets}
            onLettering={showLettering}
            onAddText={(...args) => { showInspectorOnPhone(); return handleAddText(...args); }}
            onImportFile={(...args) => { showInspectorOnPhone(); return handleImportFile(...args); }}
            onOpenCatalogFile={(file) => { showInspectorOnPhone(); return handleImportFile(file); }}
            onSaveDesignFile={handleDownloadDesignFile}
            canSaveDesign={state.layers.length > 0}
            onSaveCatalogTemplate={handleSaveCatalogTemplate}
            onAddShape={(...args) => { showInspectorOnPhone(); return handleAddShape(...args); }}
            onAddTemplate={(...args) => { showInspectorOnPhone(); return handleAddTemplate(...args); }}
            onAddLibraryAsset={(...args) => { showInspectorOnPhone(); return handleAddLibraryAsset(...args); }}
            designSurface={designSurface}
            onToggleDesignSurface={setDesignSurface}
            placementOverlayMode={placementOverlayMode}
            onTogglePlacementOverlayMode={setPlacementOverlayMode}
          />
        </div>

        <main id="main-content" tabIndex={-1} aria-label={t('Design surface')} className="relative order-1 min-h-[58vh] min-w-0 flex-1 max-lg:min-h-0 lg:order-none lg:min-h-0">
          <h1 className="sr-only">{t('HTV Studio')}</h1>
          {designSurface === 'garment' ? (
            <HtvGarmentStage state={state} dispatch={dispatch} showAllPlacementOverlays={placementOverlayMode === 'all-active'} />
          ) : designSurface === '3d' ? (
            <HtvGarment3D
              state={state}
              fallback={<HtvGarmentStage state={state} dispatch={dispatch} showAllPlacementOverlays={placementOverlayMode === 'all-active'} />}
            />
          ) : (
            <HtvCanvas state={state} dispatch={dispatch} measuredSizes={measuredTextSizes} />
          )}
          {(lettering === 'open' || (lettering === 'auto' && !state.layers.length)) && (
            <HtvLettering
              hidden={designSurface !== 'canvas'}
              garment={state.garment}
              onPlace={(layer) => {
                dispatch({ type: 'ADD_LAYERS', layers: [{ ...layer, id: createLayerId('text') }] });
                showInspectorOnPhone();
              }}
              onClose={() => setLettering('closed')}
              onRestore={!state.layers.length ? loadDesign : undefined}
            />
          )}
        </main>

        <div className={`order-3 min-h-0 w-full shrink-0 overflow-hidden border-t border-[var(--studio-border)] max-lg:h-[44dvh] ${mobilePanel !== 'inspect' ? 'max-lg:hidden' : ''} lg:order-none lg:h-full lg:max-h-none lg:w-[288px] lg:border-t-0`}>
          <HtvInspectorPanel
            state={state}
            dispatch={dispatch}
            onCombineLayers={handleCombineLayers}
            onOffsetLayer={handleOffsetLayer}
          />
        </div>

        {pendingImage && (
          <HtvSilhouetteConverterModal
            image={pendingImage.image}
            previewDataUrl={pendingImage.previewDataUrl}
            onCancel={() => setPendingImage(null)}
            onApply={handleApplySilhouette}
          />
        )}

        <ExportDialog
          open={exportDialogOpen}
          title={t('Export HTV SVG')}
          cutLinePdf={htvPdf}
          svg={htvExportFresh?.svg ?? null}
          loading={exportDialogOpen && !htvExportFresh}
          error={htvExportFresh?.error ?? null}
          widthMm={htvExportFresh?.widthMm ?? null}
          heightMm={htvExportFresh?.heightMm ?? null}
          summaryRows={[
            { label: 'Layers', value: String(htvExportFresh?.layerCount ?? exportLayers.length) },
            { label: 'Weed margin', value: `${weedMarginMm.toLocaleString(sv ? 'sv-SE' : 'en-GB')} mm` },
          ]}
          notes={[
            ...exportPlacementNotes,
            ...(htvExportOptions.mirror
              ? [{ tone: 'info' as const, text: sv ? 'Filen är spegelvänd. Lägg strykvinylens bärark på mattan och stäng av extra spegling i skärprogrammet.' : 'Already mirrored for iron-on vinyl. Place the carrier on the mat and turn off extra mirroring in the cutting app.' }]
              : [{ tone: 'warning' as const, text: sv ? 'Spegling är av. Kontrollera vinylen före skärning så att texten hamnar rätt vid pressning.' : 'Not mirrored. Check the vinyl before cutting so the print reads correctly.' }]),
            ...(state.layers.length > visibleCount
              ? [{ tone: 'info' as const, text: sv ? `${state.layers.length - visibleCount} lager är dolda eller finns på andra placeringar och utelämnas.` : `${state.layers.length - visibleCount} hidden layers or layers on other placements are excluded.` }]
              : []),
          ]}
          defaultFilename={describeExportFilename(projectName, { widthMm: htvExportFresh?.widthMm, heightMm: htvExportFresh?.heightMm }, 'htv-design')}
          onDownload={handleExportDownload}
          onClose={() => setExportDialogOpen(false)}
        >
          <label className="flex items-center gap-2 text-xs text-zinc-200">
            <input
              type="checkbox"
              checked={htvExportOptions.mirror}
              onChange={(event) => setHtvExportOptions((current) => ({ ...current, mirror: event.target.checked }))}
            />
            {t('Mirror horizontally (recommended for iron-on vinyl)')}
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-200">
            <input
              type="checkbox"
              checked={htvExportOptions.weedBorder}
              onChange={(event) => setHtvExportOptions((current) => ({ ...current, weedBorder: event.target.checked }))}
            />
            {t('Weed border (cut line around the design)')}
          </label>
          <label className="flex items-center gap-2 text-xs text-zinc-200">
            <input
              type="checkbox"
              checked={htvExportOptions.registrationMarks}
              onChange={(event) => setHtvExportOptions((current) => ({ ...current, registrationMarks: event.target.checked }))}
            />
            {t('Registration marks (corner crosses)')}
          </label>
          <HtvColourFilesPanel
            layers={exportLayers}
            projectName={projectName}
            options={exportOptions}
            filenameBase={sanitizeExportFilename(projectName || 'htv-design', 'htv-design').replace(/\.svg$/, '')}
            onDownloaded={(message) => setToast({ message, tone: 'success' })}
          />
        </ExportDialog>

        <HtvGarmentPreviewPanel open={garmentPreviewOpen} state={state} showAllPlacementOverlays={placementOverlayMode === 'all-active'} onClose={() => setGarmentPreviewOpen(false)} />
      </div>

      {saveFailed && (
        <div role="alert" className="fixed inset-x-4 bottom-24 z-40 mx-auto max-w-xl rounded-md bg-danger-50 p-4 text-danger-700 shadow-lg">
          {t('Not saved. Check storage space or reload to see changes from another tab.')}
          <button type="button" className="ml-3 underline" onClick={handleDownloadDesignFile}>{t('Download a local copy')}</button>
        </div>
      )}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 max-lg:bottom-24 left-1/2 z-40 -translate-x-1/2 rounded-md px-4 py-2 text-sm font-medium shadow-lg ${
            toast.tone === 'success' ? 'bg-success-600 text-ink-inverse' : toast.tone === 'warning' ? 'bg-warning-600 text-ink-inverse' : 'bg-danger-600 text-ink-inverse'
          }`}
        >
          {toast.message}
        </div>
      )}

      <MobileStudioBar
        items={[
          { id: 'add', label: 'Add', icon: Plus, active: mobilePanel === 'add', onSelect: () => setMobilePanel((current) => (current === 'add' ? 'none' : 'add')) },
          { id: 'inspect', label: 'Inspect', icon: SlidersHorizontal, active: mobilePanel === 'inspect', onSelect: () => setMobilePanel((current) => (current === 'inspect' ? 'none' : 'inspect')) },
          { id: 'export', label: 'Export', icon: Download, primary: true, disabled: !canExport, onSelect: handleExport },
        ]}
      />
    </div>
  );
}
