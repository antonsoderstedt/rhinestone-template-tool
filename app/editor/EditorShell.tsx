'use client';

import { useReducer, useCallback, useRef, useMemo, useState, useEffect } from 'react';
import { useFontCatalogRevision } from '@/app/lib/useFontCatalog';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { DEFAULT_PREVIEW_TEXT } from '../lib/fontLaunch';
import GettingStartedGuide from './GettingStartedGuide';
import EmptyCanvasPrompt from './EmptyCanvasPrompt';
import { useSearchParams } from 'next/navigation';
import { editorReducer, DEFAULT_EDITOR_STATE, type EditorAction } from './EditorState';
import type { EditableStone } from './EditorState';
import { checkExportReadiness, createTemplateLibraryEntry, parseRhinestoneProject, createBasicSvgExport, getMatFit, LEGACY_OUTLINE_FONT_ID, LocalStorageTemplateLibraryRepository, validateAssetUpload, serializeRhinestoneProject, DEFAULT_OUTLINE_FONT_ID, isAvailableOutlineFontId, autoFixSpacing, enlargeToCuttableSpacing, getDefaultMaterialProfile } from '@/src/lib/rhinestone-engine/index';
import type { RhinestoneTemplate, TemplateLibraryEntry, TemplateLibraryRecord, TemplateLibraryRepository } from '@/src/lib/rhinestone-engine/index';
import { useStudioTheme } from '../lib/studioTheme';
import { planPreviousSessionKeep } from './previousSession';
import TestPatchPanel from './TestPatchPanel';
import PatternBrowser from './properties/PatternBrowser';
import PatternPackPanel from './PatternPackPanel';
import { patternPackSourceOf } from './patternPackSource';
import MoreFormatsPanel from './MoreFormatsPanel';
import DesignSpaceGuide from './DesignSpaceGuide';
import ReportProblemDialog from '../components/ReportProblemDialog';
import SharePanel from './SharePanel';
import { useActiveCalibration } from '../lib/useActiveCalibration';
import { fitGenerated, measuredHoles, applyHoleValues, applyMeasuredHoles } from '@/src/lib/rhinestone-engine/profiles/productionCalibration';
import { calibrationStatusBySize } from '../lib/calibrationStatus';
import { calibrationFreshness } from '../lib/calibrationFreshness';
import { writeStorageItem } from '../lib/storageQuota';
import { decodeSharePayload, readSharePayload } from '../lib/shareLink';
import VersionHistoryDialog from './VersionHistoryDialog';
import { labelVersion, readVersions, recordVersion, writeVersions } from '../lib/versionHistory';
import EditorTopbar from './EditorTopbar';
import ObjectBar from './ObjectBar';
import { previewReflow, ReflowPreview, type Reflow } from './ReflowPreview';
import EditorCanvas from './EditorCanvas';
import EditorStatusBar from './EditorStatusBar';
import EditorDialog from './EditorDialog';
import { buildFitToMatPlan, canResizeDesign } from './fitToMat';
import { detailSuggestion, generatorStoneSize, hasSpacingIssues, nextLargerStone, type QuickFixAction } from './quickFixItems';
import dynamic from 'next/dynamic';
import PromptDialog from '../components/PromptDialog';
import { verifyCutSheets } from '@/src/lib/rhinestone-engine/exportQa/cutSheets';
import { readSvgSizeMm } from '../components/exportDialogHelpers';
import EditorToast from './EditorToast';
import { useLibraryActions } from './shell/useLibraryActions';
import { KeyboardShortcutsHost } from '../components/KeyboardShortcuts';
import { Download, ScanSearch, SlidersHorizontal, Wrench } from 'lucide-react';
import MobileStudioBar from '../components/MobileStudioBar';
import { useIsMobileStudio } from '../lib/useMediaQuery';
import { RHINESTONE_NUDGE_SHIFT_STEP_MM, RHINESTONE_NUDGE_STEP_MM, isKeyHandlingWidget, isModalOpen, nudgeCenters, resolveStudioShortcut } from '../lib/studioShortcuts';
import TemplateLibraryPanel from './TemplateLibraryPanel';
import { useStableValue } from './useStableValue';
import { type ArtworkInfo } from './artworkGeneration';
import { describeExportFilename, getExportGate, summarizeExportStatus } from '../components/summarizeExportStatus';
import { resolveGeneratorMutationDecision, shouldPromptForGeneratorMutation } from './generatorChangePolicy';
import { EDITOR_TOOLS, getSourcePanelTool, railToolFor } from './editorUi';
import { buildEffectiveTemplate, buildProjectFileFromEditorState, readRhinestoneAutosave, restorePart, savedStoneToEditableStone } from './projectPersistence';
import { buildProjectFilename, downloadJson, downloadProject, MAX_PROJECT_FILE_BYTES, readProjectFile, readProjectJson } from '../lib/projectUtils';
import type { CatalogTemplate } from '../lib/catalog/catalogClient';
import { formatOfFileName } from '../lib/catalog/catalogFormat';
import type { SaveTemplateOptions } from '../lib/catalog/saveTemplate';
import { saveRhinestoneTemplate } from '../lib/catalog/studioCatalog';
import type { SaveCatalogResult } from './SaveCatalogTemplate';
import { trackExport } from '../lib/tracking/track';
import { findAssetById, readWorkspaceSettings } from '../lib/workspaceVault';
import { generateAndResolveTemplate } from './generateAndResolveTemplate';
import { calculateCanvasWorkspaceBounds, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM, validatePersistedCanvasView } from './canvasCoordinates';
import { useT } from '../lib/i18n';
import { CanvasActionStrip, MobilePanel, setToolSettingsCollapsed, StudioContextPanel, StudioToolDrawer, StudioToolRail } from './shell/StudioChrome';
import { SKIP_GENERATION, produceSourceTemplate, replaceOutlineFontStatus } from './generation/produceSourceTemplate';
import { parseGarmentPlacement } from '../lib/starterDesigns';

const ExportDialog = dynamic(() => import('../components/ExportDialog'));
const SplitExportPanel = dynamic(() => import('./SplitExportPanel'));
const GarmentPreviewPanel = dynamic(() => import('../components/GarmentPreviewPanel'), { ssr: false });

/** Deleting at least this many stones in one step shows an Undo toast (every delete does). */
const DELETE_UNDO_THRESHOLD = 1;

/** A cheap fingerprint of where the stones are: the same design gives the same text, an edit (almost certainly) another. */
function designSignature(stones: ReadonlyArray<{ center: { x: number; y: number }; holeDiameterMm: number }>): string {
  let sum = 0;
  for (const s of stones) sum += s.center.x * 31 + s.center.y * 17 + s.holeDiameterMm * 7;
  return `${stones.length}:${sum.toFixed(3)}`;
}

export default function EditorShell() {
  const t = useT();
  const { theme, toggleTheme } = useStudioTheme();
  const searchParams = useSearchParams();
  const AUTOSAVE_STORAGE_KEY = 'rhinestone-template-library-autosave';
  const [documentState, dispatch] = useReducer(editorReducer, DEFAULT_EDITOR_STATE);
  const activeCalibrationProfile = useActiveCalibration();
  // Derive the view from the untouched design. Profile changes affect bounds, collision checks and all exports together.
  const calibratedTemplate=useMemo(()=>{
    const template=documentState.template;
    if(!template)return null;
    const updated=applyMeasuredHoles(template,activeCalibrationProfile);
    return updated===template?template:fitGenerated(updated);
  },[documentState.template,activeCalibrationProfile]);
  const state = useMemo(() => {
    const values = measuredHoles(activeCalibrationProfile);
    if (!values.size) return documentState;
    const {editableTemplate, parts} = documentState;
    return {
      ...documentState,
      template: calibratedTemplate,
      editableTemplate: {...editableTemplate, stones: applyHoleValues(editableTemplate.stones, values)},
      parts: parts.map(part => ({...part, stones: applyHoleValues(part.stones, values)})),
    };
  }, [documentState, activeCalibrationProfile, calibratedTemplate]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const templateLibraryRepositoryRef = useRef<TemplateLibraryRepository | null>(null);
  // What the design looked like when it was last saved to My Designs, so "New" only asks when there is something to lose.
  const savedDesignSignatureRef = useRef<string | null>(null);
  const generationRequestRef = useRef(0);
  const lastSpacingAdjustmentCountRef = useRef<number | null>(null);
  const handledQueryRef = useRef<string | null>(null);
  const launchIntentHandledRef = useRef(false);
  const autosaveProtectedRef = useRef(false);
  const restoreTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (restoreTimerRef.current !== null) window.clearTimeout(restoreTimerRef.current);
  }, []);
  const fontCatalogRevision = useFontCatalogRevision();
  const [pendingGeneratorAction, setPendingGeneratorAction] = useState<EditorAction | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'warning' | 'error' | 'info';
    action?: { label: string; onClick: () => void };
  } | null>(null);
  const [namePrompt, setNamePrompt] = useState<{ mode: 'rename' | 'duplicate'; templateId: string; initialValue: string } | null>(null);
  const [templateLibraryOpen, setTemplateLibraryOpen] = useState(false);
  const [garmentPreviewOpen, setGarmentPreviewOpen] = useState(false);
  const [designSurface, setDesignSurface] = useState<'canvas' | 'garment'>('canvas');
  const [fitRequestId, setFitRequestId] = useState(0);
  // Phones and tablets: which panel the bottom bar has open under the canvas.
  const [patternsOpen, setPatternsOpen] = useState(false);
  const [fullCanvas, setFullCanvas] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobilePanel>('none');
  const isMobile = useIsMobileStudio();
  const [spacingAdjustmentNote, setSpacingAdjustmentNote] = useState<string | null>(null);
  const [activeLibraryTemplateId, setActiveLibraryTemplateId] = useState<string | null>(null);
  const [autosaveEntry, setAutosaveEntry] = useState<TemplateLibraryEntry | null>(null);
  const [autosaveDecision, setAutosaveDecision] = useState<'deciding' | 'ready' | 'restored'>('deciding');
  const initialAutosaveRestoreRef = useRef(false);
  const [libraryRecord, setLibraryRecord] = useState<TemplateLibraryRecord>({ version: 1, builtInTemplates: [], userTemplates: [] });
  const [artworkInfo, setArtworkInfo] = useState<ArtworkInfo | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [outlineFontStatus, setOutlineFontStatus] = useState<{
    status: 'idle' | 'loading' | 'error';
    message: string | null;
    fontId: string;
  }>({
    status: 'idle',
    message: null,
    fontId: LEGACY_OUTLINE_FONT_ID,
  });
  const [pendingDialog, setPendingDialog] = useState<
    | null
    | {
        kind: 'new-project' | 'export-blocked' | 'autosave-restore' | 'asset-open-error';
        title: string;
        message: string;
        details?: string[];
        confirmLabel: string;
        confirmTone?: 'default' | 'destructive';
        icon?: 'sparkles' | 'warning' | 'info';
        tertiaryAction?: {
          label: string;
          onClick: () => void;
          tone?: 'default' | 'destructive';
        };
      }
  >(null);
  const requestCanvasFit = useCallback(() => {
    setFitRequestId((current) => current + 1);
  }, []);

  const canvasViewStorageKey = useMemo(() => {
    const normalizedName = state.projectName.trim().toLowerCase().replace(/\s+/g, '-') || 'untitled-project';
    return `rhinestone-canvas-view:${normalizedName}`;
  }, [state.projectName]);

  // Deleting stones is easy to do by accident (and Select all + Delete removes everything),
  // so every delete offers a one-click Undo. History already supports undo; this only surfaces it.
  const editableStoneCount = state.editableTemplate.stones.length;
  const historyDepth = state.history.past.length;
  const previousStoneStatsRef = useRef({ stoneCount: editableStoneCount, historyDepth });
  const suppressDeleteToastRef = useRef(false);
  useEffect(() => {
    const previous = previousStoneStatsRef.current;
    previousStoneStatsRef.current = { stoneCount: editableStoneCount, historyDepth };
    const removed = previous.stoneCount - editableStoneCount;
    if (suppressDeleteToastRef.current) {
      // An auto-fix removed stones and already told the user; do not call that a "delete".
      suppressDeleteToastRef.current = false;
      return;
    }
    if (removed >= DELETE_UNDO_THRESHOLD && historyDepth === previous.historyDepth + 1) {
      setToast({
        message: removed === 1 ? 'Deleted 1 stone.' : `Deleted ${removed} stones.`,
        tone: 'info',
        action: { label: 'Undo', onClick: () => { dispatch({ type: 'UNDO' }); setToast(null); } },
      });
    }
  }, [dispatch, editableStoneCount, historyDepth]);

  useEffect(() => {
    if (!toast) return;
    const timeoutId = window.setTimeout(
      () => setToast(null),
      toast.action ? 8000 : toast.tone === 'error' ? 5000 : 3200,
    );
    return () => window.clearTimeout(timeoutId);
  }, [toast]);

  const refreshTemplateLibrary = useCallback(async () => {
    if (!templateLibraryRepositoryRef.current) return;
    const record = await templateLibraryRepositoryRef.current.list();
    setLibraryRecord({
      ...record,
      builtInTemplates: [...record.builtInTemplates].sort((left, right) => left.name.localeCompare(right.name)),
      userTemplates: [...record.userTemplates].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)),
    });
  }, []);

  useEffect(() => {
    templateLibraryRepositoryRef.current = new LocalStorageTemplateLibraryRepository();
    void refreshTemplateLibrary().catch(() => setToast({ message: 'Could not open My Designs.', tone: 'error' }));
    let rawAutosave: string | null = null;
    try {
      rawAutosave = globalThis.localStorage?.getItem(AUTOSAVE_STORAGE_KEY);
    } catch {
      autosaveProtectedRef.current = true;
      queueMicrotask(() => setToast({ message: 'Autosave unavailable. Download a project file before leaving.', tone: 'error' }));
    }
    const previousSession = readRhinestoneAutosave(rawAutosave);
    if (rawAutosave !== null && !previousSession) {
      autosaveProtectedRef.current = true;
      const raw = rawAutosave;
      queueMicrotask(() => setToast({
        message: 'The previous session could not be read. Autosave is paused to protect it.',
        tone: 'error',
        action: { label: 'Download a local copy', onClick: () => downloadJson('previous-session.json', raw) },
      }));
    }

    // Arriving with a launch link (a font, an asset or a saved design) means the
    // user wants that design, so it wins over restoring the last session. The last
    // session is not thrown away: it is copied into My Designs first.
    const params = new URLSearchParams(globalThis.location?.search ?? '');
    const hasLaunchIntent = ['designId', 'asset', 'font', 'text', 'tool'].some((key) => params.has(key)) || readSharePayload(globalThis.location?.hash ?? '') !== null;
    const entry = hasLaunchIntent ? null : previousSession;
    if (hasLaunchIntent && previousSession && !launchIntentHandledRef.current) {
      launchIntentHandledRef.current = true;
      autosaveProtectedRef.current = true;
      const repository = templateLibraryRepositoryRef.current;
      const baseName = String(previousSession.name || 'Design').replace(/\s*\(Autosave\)$/, '');
      void repository?.list().then(async (record) => {
        const plan = planPreviousSessionKeep(previousSession, record.userTemplates);
        if (!plan.keep) {
          autosaveProtectedRef.current = false;
          return;
        }
        await repository.save({
          ...previousSession,
          templateId: `previous-session-${previousSession.updatedAt}`,
          name: `${baseName} (previous session)`,
          readOnly: false,
          tags: previousSession.tags.filter((tag) => tag !== 'autosave'),
        });
        // Never prune a previous session until a replacement has a storage receipt.
        autosaveProtectedRef.current = false;
        for (const templateId of plan.prune) await repository.delete(templateId);
        await refreshTemplateLibrary();
        setToast({ message: 'Your previous session was saved in My Designs.', tone: 'info' });
      }).catch(() => {
        setToast({
          message: autosaveProtectedRef.current
            ? 'Previous session kept. Autosave is paused. Download your current project before leaving.'
            : 'Previous session saved. Older copies could not be cleared.',
          tone: 'error',
          action: { label: 'Download a local copy', onClick: () => downloadJson('previous-session.json', JSON.stringify(previousSession.snapshot.project)) },
        });
      });
    }

    // A first visit (nothing to restore) starts from the Settings defaults. Dispatched
    // synchronously so it is applied before the launch-link effect below sets its text/font.
    if (!entry) dispatch({ type: 'APPLY_WORKSPACE_DEFAULTS', settings: readWorkspaceSettings() });
    queueMicrotask(() => {
      setAutosaveEntry(entry);
      setAutosaveDecision(entry ? 'restored' : 'ready');
    });
  }, [refreshTemplateLibrary]);

  /** Blank project that starts from the Settings defaults (stone size, density, artwork size). */
  const resetToNewProject = useCallback(() => {
    if (restoreTimerRef.current !== null) window.clearTimeout(restoreTimerRef.current);
    setActiveLibraryTemplateId(null);
    savedDesignSignatureRef.current = null;
    setFullCanvas(false);
    setMobilePanel('none');
    dispatch({ type: 'RESET_EDITOR' });
    // The sample lettering is for a first visit. New opens the source choices on a blank canvas.
    dispatch({ type: 'UPDATE_TEXT_TOOL', updates: { text: '' } });
    dispatch({ type: 'APPLY_WORKSPACE_DEFAULTS', settings: readWorkspaceSettings() });
  }, []);

  // ─── Template Generation ───────────────────────────────────────────────────

  const sourceTool = useMemo(() => getSourcePanelTool(state), [state]);

  // The generation effect is keyed on tool *content*, not slice identity: while an update is stuck waiting for
  // its lane React rebuilds `state` on every render, so identical settings arrive as new objects (see useStableValue).
  const generationGridTool = useStableValue(state.gridTool);
  const generationTextTool = useStableValue(state.textTool);
  const generationSvgTool = useStableValue(state.svgTool);

  /**
   * Generate template based on active tool and its state.
   * This runs whenever tool state changes.
   */
  useEffect(() => {
    if (autosaveDecision === 'deciding') return;
    const requestId = ++generationRequestRef.current;
    if (state.workingIdle) return;

    const auto = sourceTool === 'svg' && generationSvgTool.artworkPlacement && generationSvgTool.artworkPlacement !== 'classic'
      && (generationSvgTool.uploadedSvgText || generationSvgTool.uploadedImageDataUrl);
    const emptyInfo = { source: [], layers: [], warnings: [], feasibility: null, stoneSize: generationSvgTool.stoneSize };
    const generateTemplate = async () => {
      try {
        let template: RhinestoneTemplate | null = null;

        const produced = await produceSourceTemplate({
          state,
          sourceTool,
          gridTool: generationGridTool,
          textTool: generationTextTool,
          svgTool: generationSvgTool,
          requestId,
          currentRequestId: () => generationRequestRef.current,
          setOutlineFontStatus,
          setArtworkInfo,
          dispatch,
        });
        if (produced === SKIP_GENERATION) return;
        template = produced.template;

        const generationResult = await generateAndResolveTemplate({
          sourceTool,
          generateTemplate: () => template,
        });
        if (requestId !== generationRequestRef.current) return;
        template = generationResult.template;
        const sizes = generationResult.sizes;
        if (!auto && sourceTool === 'svg' && sizes && !sizes.complete) {
          const message = 'Final layout: ' + sizes.final.main + ' ' + sizes.main + ', ' +
            sizes.final.edge + ' ' + sizes.edge + '.' +
            (sizes.reason === 'spacing' ? ' The last spacing pass removed a size.' : '');
          setArtworkInfo(info => info && !info.warnings.includes(message)
            ? { ...info, warnings: [...info.warnings, message] } : info);
        }

        const spacingAdjustment = generationResult.spacingAdjustment;
        const adjustedStoneCount = spacingAdjustment?.adjustedStoneCount ?? 0;
        // Nudging a few stones apart is routine (the result is always cuttable), so it is not announced. Say
        // something only when stones had to be removed or the design is too dense for the stone size.
        const worthMentioning = (spacingAdjustment?.removedStoneCount ?? 0) > 0 || Boolean(spacingAdjustment?.tooDenseForStoneSize);
        if (adjustedStoneCount > 0 && worthMentioning) {
          const message = spacingAdjustment?.tooDenseForStoneSize
            ? `Adjusted ${adjustedStoneCount} stones for minimum spacing. This design is too dense for this stone size — increase the size or use a smaller stone.`
            : `Adjusted ${adjustedStoneCount} stones for minimum spacing.`;
          setSpacingAdjustmentNote(message);

          if (lastSpacingAdjustmentCountRef.current !== adjustedStoneCount) {
            setToast({ message, tone: spacingAdjustment?.tooDenseForStoneSize ? 'warning' : 'info' });
            lastSpacingAdjustmentCountRef.current = adjustedStoneCount;
          }
        } else {
          setSpacingAdjustmentNote(null);
          lastSpacingAdjustmentCountRef.current = 0;
        }

        // A generator that produced no stones (for example a digits-only font given letters) has made no design,
        // which is not an error: the panel says why, and the status stays neutral instead of "BLOCKED".
        const producedDesign = template && template.stones.length > 0 ? template : null;
        dispatch({ type: 'SET_TEMPLATE', template: producedDesign });
        if (producedDesign) {
          requestCanvasFit();
        }
      } catch (err) {
        if (requestId !== generationRequestRef.current) return;
        if (auto) {
          setArtworkInfo({ ...emptyInfo, error: err instanceof Error ? err.message : String(err) });
        } else console.error('Template generation error:', err);
        setOutlineFontStatus(replaceOutlineFontStatus({
          status: 'error',
          message: err instanceof Error ? err.message : String(err),
          fontId: generationTextTool.fontId,
        }));
        if (sourceTool !== 'rhinestone-font' && sourceTool !== 'template-import') {
          dispatch({ type: 'SET_TEMPLATE', template: null });
        }
      }
    };

    if (sourceTool === 'svg' && (generationSvgTool.uploadedSvgText || generationSvgTool.uploadedImageDataUrl)) {
      // A previous drawing must never be exportable under the next placement settings.
      dispatch({ type: 'SET_TEMPLATE', template: null });
      setArtworkInfo(auto ? { ...emptyInfo, pending: true } : null);
    }
    if (auto) {
      // Coalesce edits in the size boxes before starting a layout.
      const timer = setTimeout(() => void generateTemplate(), 180);
      return () => clearTimeout(timer);
    }
    void generateTemplate();
    // The dependencies are the exact settings that change what is generated, listed field by field on purpose: `state` as a whole changes
    // on every edit, and each edit would then start a new generation (see useStableValue above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    requestCanvasFit,
    autosaveDecision,
    sourceTool,
    state.workingIdle,
    generationGridTool,
    generationTextTool,
    generationTextTool.contourSettings,
    generationTextTool.radialSettings,
    generationSvgTool,
    generationSvgTool.contourSettings,
    generationSvgTool.radialSettings,
    state.rhinestoneFontTool.text,
    state.rhinestoneFontTool.rhinestoneFontId,
    state.rhinestoneFontTool.presentationMode,
    state.rhinestoneFontTool.stoneSize,
    state.rhinestoneFontTool.letterSpacingMm,
    state.rhinestoneFontTool.lineSpacingMm,
    state.rhinestoneFontTool.stoneSpacingFactor,
    state.rhinestoneFontTool.unsupportedCharacters,
    state.rhinestoneFontTool.warnings,
    state.svgAlphabetTool.text,
    state.svgAlphabetTool.svgAlphabetId,
    state.svgAlphabetTool.stoneSize,
    state.svgAlphabetTool.letterSpacingMm,
    state.svgAlphabetTool.lineSpacingMm,
    state.svgAlphabetTool.unsupportedCharacters,
    state.svgAlphabetTool.warnings,
    state.letterStencilTool.text,
    state.letterStencilTool.sourceType,
    state.letterStencilTool.svgAlphabetId,
    state.letterStencilTool.rhinestoneFontId,
    state.letterStencilTool.stoneSize,
    state.letterStencilTool.cardPaddingMm,
    state.letterStencilTool.cardCornerRadiusMm,
    state.letterStencilTool.minCardWidthMm,
    state.letterStencilTool.stoneSpacingFactor,
    state.letterStencilTool.cardExtraHeightMm,
    state.letterStencilTool.layoutMode,
    state.letterStencilTool.cutSheetGapMm,
    state.letterStencilTool.unsupportedCharacters,
    state.letterStencilTool.warnings,
    state.templateImportTool.uploadedSvgText,
    state.templateImportTool.defaultStoneSize,
    state.templateImportTool.ignoredElements,
    state.templateImportTool.importSummary,
    state.templateImportTool.warnings,
  ]);

  // ─── Export Readiness ──────────────────────────────────────────────────────

  const effectiveTemplate = useMemo(() => buildEffectiveTemplate(state), [state]);
  const restoredCanvasViewKeyRef = useRef<string | null>(null);
  const persistManualCanvasView = useCallback(
    (view: { zoom: number; panX: number; panY: number }) => {
      writeStorageItem(globalThis.localStorage, canvasViewStorageKey, JSON.stringify({ ...view, manual: true }));
    },
    [canvasViewStorageKey],
  );

  useEffect(() => {
    if (restoredCanvasViewKeyRef.current === canvasViewStorageKey) return;
    restoredCanvasViewKeyRef.current = canvasViewStorageKey;

    const raw = globalThis.localStorage?.getItem(canvasViewStorageKey);
    let restored = null;
    if (raw && effectiveTemplate) {
      try {
        const parsed = JSON.parse(raw) as unknown;
        const stones = effectiveTemplate.stones.map((stone) => ({
          center: stone.center,
          holeDiameterMm: stone.holeDiameterMm,
        }));
        const workspace = calculateCanvasWorkspaceBounds(stones);
        const content = calculateCanvasWorkspaceBounds(stones, {
          paddingMm: 20,
          minWidthMm: 0,
          minHeightMm: 0,
        });
        restored = validatePersistedCanvasView(parsed, workspace, content);
      } catch {
        restored = null;
      }
    }

    if (restored) {
      dispatch({ type: 'UPDATE_CANVAS', updates: restored });
    } else {
      requestCanvasFit();
    }
  }, [canvasViewStorageKey, effectiveTemplate, requestCanvasFit]);

  const activeLibraryEntry = useMemo(
    () => libraryRecord.userTemplates.find((entry) => entry.templateId === activeLibraryTemplateId) ?? null,
    [activeLibraryTemplateId, libraryRecord.userTemplates],
  );

  const inferLibraryCategory = useCallback((generatorId: string | null): TemplateLibraryEntry['category'] => {
    switch (generatorId) {
      case 'manual-grid':
        return 'grid';
      case 'svg-upload':
      case 'template-import':
        return 'svg';
      case 'manual-editor':
        return 'manual';
      case 'outline-text':
      case 'dot-matrix-text':
      case 'rhinestone-font':
      case 'rhinestone-font-line':
      case 'rhinestone-font-digits':
      case 'svg-alphabet':
      case 'letter-stencil':
      default:
        return 'text';
    }
  }, []);

  const buildPreviewRef = useCallback((template: NonNullable<typeof effectiveTemplate>) => {
    const svgString = createBasicSvgExport(template, {
      includeGuideBox: false,
      includeLabels: false,
      paddingMm: 4,
      decimalPlaces: 2,
    });
    return `data:image/svg+xml;utf8,${encodeURIComponent(svgString)}`;
  }, []);

  const buildLibraryTags = useCallback((category: TemplateLibraryEntry['category']) => {
    const tags = new Set<string>([category, state.activeTool]);
    if (effectiveTemplate) {
      for (const sizeId of new Set(effectiveTemplate.stones.map((stone) => stone.stoneSize))) {
        tags.add(sizeId.toLowerCase());
      }
    }
    return Array.from(tags);
  }, [effectiveTemplate, state.activeTool]);

  const buildCurrentLibraryEntry = useCallback((templateId: string, name: string, createdAt: string, favorite: boolean) => {
    if (!effectiveTemplate) return null;
    const project = buildProjectFileFromEditorState(state);
    if (!project) return null;

    const category = inferLibraryCategory(project.generatorState.generatorId);
    return createTemplateLibraryEntry({
      templateId,
      name,
      category,
      tags: buildLibraryTags(category),
      builtIn: false,
      readOnly: false,
      favorite,
      previewRef: buildPreviewRef(effectiveTemplate),
      widthMm: effectiveTemplate.widthMm ?? null,
      heightMm: effectiveTemplate.heightMm ?? null,
      stoneCount: effectiveTemplate.stones.length,
      stoneSizes: Array.from(new Set(effectiveTemplate.stones.map((stone) => stone.stoneSize))),
      colorLayerCount: Array.from(new Set(effectiveTemplate.stones.map((stone) => String(stone.metadata?.stoneColour ?? stone.metadata?.layerColour ?? stone.metadata?.fill ?? stone.metadata?.stroke ?? 'default')))).length,
      createdAt,
      updatedAt: new Date().toISOString(),
      snapshot: templateId === 'autosave-current-design' ? project : { ...project, projectName: name },
    });
  }, [buildLibraryTags, buildPreviewRef, effectiveTemplate, inferLibraryCategory, state]);

  const storageFullWarnedRef = useRef(false);
  useEffect(() => {
    if (!effectiveTemplate) return;
    // A user can reload immediately after accepting a comparison. Persist the
    // pending editable snapshot once, before the document leaves the screen.
    let pending = true;
    const saveDraft = () => {
      if (!pending) return;
      pending = false;
      if (autosaveProtectedRef.current) return;
      const entry = buildCurrentLibraryEntry('autosave-current-design', `${state.projectName} (Autosave)`, autosaveEntry?.createdAt ?? new Date().toISOString(), false);
      if (!entry) return;
      const nextAutosaveEntry: TemplateLibraryEntry = {
        ...entry,
        readOnly: true,
        tags: [...entry.tags, 'autosave'],
      };
      try {
        const raw = JSON.stringify(nextAutosaveEntry);
        if (writeStorageItem(globalThis.localStorage, AUTOSAVE_STORAGE_KEY, raw) !== 'ok' ||
            globalThis.localStorage.getItem(AUTOSAVE_STORAGE_KEY) !== raw) throw Error('Autosave failed');
        storageFullWarnedRef.current = false;
      } catch {
        if (!storageFullWarnedRef.current) {
          storageFullWarnedRef.current = true;
          setToast({ message: 'Draft not saved. Keep this page open or download a copy.', tone: 'error',
            action: { label: 'Download a local copy', onClick: () => downloadProject(entry.snapshot.project, buildProjectFilename(state.projectName)) },
          });
        }
        return;
      }
      setAutosaveEntry(nextAutosaveEntry);
    };
    const timeoutId = window.setTimeout(saveDraft, 900);
    window.addEventListener('pagehide', saveDraft);
    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('pagehide', saveDraft);
    };
  }, [autosaveEntry?.createdAt, buildCurrentLibraryEntry, effectiveTemplate, state.projectName]);

  const exportReadiness = useMemo(() => {
    if (!effectiveTemplate) return null;
    return checkExportReadiness(effectiveTemplate, {
      includeLabels: state.includeLabels,
      approvedCalibrationProfile: activeCalibrationProfile,
    });
  }, [activeCalibrationProfile, effectiveTemplate, state.includeLabels]);

  const exportStatusSummary = useMemo(() => summarizeExportStatus(exportReadiness), [exportReadiness]);
  const exportDesignWarningNotes = useMemo(
    () => exportStatusSummary.designWarnings.slice(0, 5).map((issue) => ({
      tone: 'warning' as const,
      text: issue.suggestion ? `${issue.message} ${issue.suggestion}` : issue.message,
    })),
    [exportStatusSummary.designWarnings],
  );
  const exportReady = exportStatusSummary.ready;
  const exportErrorCount = exportStatusSummary.designErrors.length;
  const exportWarningCount = exportStatusSummary.designWarnings.length;
  const needsCalibration = exportStatusSummary.needsCalibration;
  const calibrationBySize = useMemo(
    () => calibrationStatusBySize(effectiveTemplate?.stones.map((stone) => stone.stoneSize) ?? [], activeCalibrationProfile, effectiveTemplate?.stones),
    [activeCalibrationProfile, effectiveTemplate],
  );
  // An old approval is advice, not a block: the export dialog says when a new test is due.
  const calibrationFreshnessNote = useMemo(() => calibrationFreshness(activeCalibrationProfile, new Date()).message, [activeCalibrationProfile]);
  const [reflow, setReflow] = useState<Reflow | null>(null);
  const editorDispatch = useCallback((action: EditorAction) => {
    if (shouldPromptForGeneratorMutation(state, action)) {
      setPendingGeneratorAction(action);
      return;
    }
    if (action.type === 'CONVERT_TO_EDITABLE' && !state.editableTemplate.isEditable) {
      setToast({ message: 'You can now select and move individual stones. Changing the settings will ask before it replaces your edits.', tone: 'info' });
    }
    const values = measuredHoles(activeCalibrationProfile);
    const command = values.size ? { ...action, measured: values } : action;
    const change = previewReflow(state, command);
    if (change) setReflow(change);
    else dispatch(command);
  }, [state, activeCalibrationProfile]);

  // Some vendor stone fonts are drawings of dots that overlap on purpose. They are shown exactly as drawn; when the
  // design is exported or the user asks, the whole layout can be enlarged until the stones can be cut. Only worked out
  // when stones actually collide, and only offered when the overlap is that of artwork (a real enlargement), not a few
  // stones that a small nudge fixes.
  const overlapEnlargement = useMemo(() => {
    if (!effectiveTemplate || !exportReadiness?.summary.hasCollisions || effectiveTemplate.stones.length > 4000) return null;
    const result = enlargeToCuttableSpacing(effectiveTemplate, { minGapMm: getDefaultMaterialProfile().minimumEdgeSpacingMm });
    if (result.scale < 1.3) return null;
    return { scale: result.scale, widthMm: (exportReadiness.summary.widthMm ?? 0) * result.scale, template: result.template, removedCount: result.removedCount };
  }, [effectiveTemplate, exportReadiness]);

  const handleEnlargeCuttable = useCallback(() => {
    if (!overlapEnlargement) return;
    suppressDeleteToastRef.current = true;
    dispatch({ type: 'REPLACE_STONES', stones: overlapEnlargement.template.stones });
    setToast({
      message: `Enlarged ×${overlapEnlargement.scale.toFixed(1)} (about ${Math.round(overlapEnlargement.widthMm)} mm wide) so every stone has room to be cut.${overlapEnlargement.removedCount > 0 ? ` ${overlapEnlargement.removedCount} stones that were still too close were removed.` : ''}`,
      tone: 'success',
      action: { label: 'Undo', onClick: () => { dispatch({ type: 'UNDO' }); setToast(null); } },
    });
  }, [overlapEnlargement]);

  // One-click fixes offered by the Quick fixes panel and the "fix errors before export" dialog.
  const handleAutoFixSpacing = useCallback(() => {
    if (!effectiveTemplate) return;
    // Artwork drawn with overlapping dots cannot be nudged apart without smearing the letters: enlarge instead.
    if (overlapEnlargement) {
      handleEnlargeCuttable();
      return;
    }
    const result = autoFixSpacing(effectiveTemplate, { minGapMm: getDefaultMaterialProfile().minimumEdgeSpacingMm });
    if (!result.changed) {
      setToast({ message: 'Nothing to fix: no stones are too close together.', tone: 'info' });
      return;
    }

    suppressDeleteToastRef.current = true;
    dispatch({ type: 'REPLACE_STONES', stones: result.template.stones });

    const moved = result.movedStoneCount;
    const removed = result.removedStoneCount;
    const parts = [
      moved > 0 ? `moved ${moved} ${moved === 1 ? 'stone' : 'stones'}` : null,
      removed > 0 ? `removed ${removed} that could not fit` : null,
    ].filter(Boolean).join(' and ');
    const stillWrong = result.remainingIssues.some((issue) => issue.severity === 'error');
    setToast({
      message: `Fixed spacing: ${parts}.${stillWrong ? ' Some problems remain; see the checks in the Inspect panel.' : ''}`,
      tone: removed > 0 || stillWrong ? 'warning' : 'success',
      action: { label: 'Undo', onClick: () => { dispatch({ type: 'UNDO' }); setToast(null); } },
    });
  }, [effectiveTemplate, handleEnlargeCuttable, overlapEnlargement]);

  const canResize = useMemo(() => canResizeDesign(state), [state]);

  const handleFitToMat = useCallback((mat: '12x12' | '12x24') => {
    if (!exportReadiness) return;
    const plan = buildFitToMatPlan(
      state,
      { widthMm: exportReadiness.summary.widthMm, heightMm: exportReadiness.summary.heightMm },
      mat,
    );
    if (!plan) {
      setToast({ message: 'This design cannot be resized automatically. Change its size in the Design panel, or delete stones.', tone: 'warning' });
      return;
    }
    editorDispatch(plan.action);
    setToast({
      message: `Resizing to about ${Math.round(plan.scale * 100)} % (${plan.targetWidthMm} × ${plan.targetHeightMm} mm) to fit a ${mat === '12x12' ? '12 × 12' : '12 × 24'} in mat.`,
      tone: 'info',
    });
  }, [editorDispatch, exportReadiness, state]);

  /** Makes the thin parts of the artwork fit: the artwork wider, or a smaller stone (the same fix the Artwork panel offers, here at export time). */
  const handleFitDetail = useCallback(() => {
    const suggestion = detailSuggestion(artworkInfo?.feasibility ?? null, state.svgTool.stoneSize);
    if (!suggestion || !artworkInfo?.feasibility) return;
    if (suggestion.kind === 'wider') {
      const ratio = artworkInfo.feasibility.heightMm / Math.max(artworkInfo.feasibility.widthMm, 1e-6);
      editorDispatch({ type: 'UPDATE_SVG_TOOL', updates: { targetWidthMm: suggestion.widthMm, targetHeightMm: Number((suggestion.widthMm * ratio).toFixed(1)), preserveAspectRatio: true } });
      setToast({ message: `Made the artwork ${suggestion.widthMm} mm wide so its thin parts get stones.`, tone: 'info', action: { label: 'Undo', onClick: () => { dispatch({ type: 'UNDO' }); setToast(null); } } });
    } else {
      editorDispatch({ type: 'UPDATE_SVG_TOOL', updates: { stoneSize: suggestion.stoneSize } });
      setToast({ message: `Using ${suggestion.stoneSize} stones so the thin parts get stones.`, tone: 'info' });
    }
  }, [artworkInfo, editorDispatch, state.svgTool.stoneSize]);

  const handleLargerStones = useCallback(() => {
    const generator = generatorStoneSize(state, sourceTool);
    const next = generator ? nextLargerStone(generator.stoneSize) : null;
    if (!generator || !next) return;
    const updates = { stoneSize: next };
    editorDispatch(generator.tool === 'svg' ? { type: 'UPDATE_SVG_TOOL', updates } : generator.tool === 'text' ? { type: 'UPDATE_TEXT_TOOL', updates } : { type: 'UPDATE_GRID_TOOL', updates });
    setToast({ message: `Using ${next} stones: fewer stones to cut, weed and set.`, tone: 'info' });
  }, [editorDispatch, sourceTool, state]);

  const [exportDialogOpen, setExportDialogOpen] = useState(false);
  const handleQuickFix = useCallback((action: QuickFixAction) => {
    if (action === 'artwork-fit-detail') handleFitDetail();
    else if (action === 'larger-stones') handleLargerStones();
    else if (action === 'auto-fix-spacing') handleAutoFixSpacing();
    else if (action === 'enlarge-cuttable') handleEnlargeCuttable();
    else if (action === 'split-parts') setExportDialogOpen(true);
    else handleFitToMat(action === 'fit-12x12' ? '12x12' : '12x24');
  }, [handleAutoFixSpacing, handleEnlargeCuttable, handleFitDetail, handleFitToMat, handleLargerStones]);

  const applyPendingGeneratorAction = useCallback((mode: 'replace' | 'keep' | 'cancel') => {
    if (!pendingGeneratorAction) return;

    for (const action of resolveGeneratorMutationDecision(pendingGeneratorAction, mode)) {
      dispatch(action);
    }
    setPendingGeneratorAction(null);
  }, [pendingGeneratorAction]);


  // The exact SVG shown in the export dialog preview and downloaded from it.
  const exportPreview = useMemo(() => {
    if (!exportDialogOpen || !effectiveTemplate) return null;
    try {
      const options = {
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
        decimalPlaces: 6,
        uncalibratedOverride: needsCalibration,
      };
      const svg = createBasicSvgExport(effectiveTemplate, options);
      verifyCutSheets(effectiveTemplate, [svg], { ...options, profile: activeCalibrationProfile });
      const size = readSvgSizeMm(svg);
      return { svg, options, widthMm: size?.widthMm ?? null, heightMm: size?.heightMm ?? null, error: null as string | null };
    } catch (err) {
      return {
        svg: null as string | null,
        widthMm: null as number | null,
        heightMm: null as number | null,
        error: `Could not prepare the export: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }, [activeCalibrationProfile, effectiveTemplate, exportDialogOpen, needsCalibration, state.includeGuideBox, state.includeLabels, state.paddingMm]);

  const handleExportDownload = useCallback((filename: string, options: { uncalibratedOverride: boolean }) => {
    if (!exportPreview?.svg) return;
    const blob = new Blob([exportPreview.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
    trackExport(filename);
    setExportDialogOpen(false);
    setToast({
      message: options.uncalibratedOverride
        ? 'SVG exported without calibration. Test-cut a small piece before the real job.'
        : 'SVG exported.',
      tone: options.uncalibratedOverride ? 'warning' : 'success',
    });
  }, [exportPreview]);

  const notify = useCallback((message: string, tone: 'success' | 'warning' | 'error' | 'info') => {
    setToast({ message, tone });
  }, []);

  // ─── Topbar Actions ────────────────────────────────────────────────────────

  const handleNewProject = useCallback(() => {
    const stones = effectiveTemplate?.stones ?? [];
    const unsavedWork = stones.length > 0 && designSignature(stones) !== savedDesignSignatureRef.current;
    if (!unsavedWork) {
      // an empty design, or one that is saved as it is: nothing to lose, so no question
      resetToNewProject();
      setToast({ message: 'Started a new project.', tone: 'info' });
      return;
    }
    setPendingDialog({
      kind: 'new-project',
      title: 'Start a new project?',
      message: 'Unsaved changes in the current editor session will be lost.',
      confirmLabel: 'Start new project',
      icon: 'sparkles',
    });
  }, [effectiveTemplate, resetToNewProject]);

  const handleOpenProject = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const applyProjectToEditor = useCallback((project: ReturnType<typeof parseRhinestoneProject>) => {
    // Opening an external file or creating a new project must detach the previously saved design.
    setActiveLibraryTemplateId(null);
    savedDesignSignatureRef.current = null;
    if (restoreTimerRef.current !== null) window.clearTimeout(restoreTimerRef.current);
    // Loading replaces the whole design, so it uses the raw dispatch: the
    // "Regenerate from source settings?" prompt guards user edits, not loads.
    // A generated (non-editable) project must not open inside a leftover editable
    // session, which would keep showing the previous (possibly empty) stones.
    const partsOnly = !!project.parts?.length && !project.editableState &&
      project.generatorState.generatorId === 'manual-editor' && !project.generatorState.stones.length;
    if (partsOnly || (!project.editableState && project.generatorState.generatorId !== 'manual-editor')) {
      dispatch({ type: 'DISCARD_EDITABLE_CHANGES' });
    }
    dispatch({ type: 'SET_PROJECT_NAME', name: project.projectName });
    if (!partsOnly) dispatch({
      type: 'SET_PARTS',
      parts: (project.parts ?? []).map(restorePart),
      workingOffset: project.workingOffset ?? { x: 0, y: 0 },
    });
    dispatch({ type: 'SET_DESIGN_STONE_COLOUR', colour: project.designStoneColour ?? null });

    if (project.exportSettings) {
      dispatch({
        type: 'UPDATE_EXPORT_SETTINGS',
        updates: {
          includeGuideBox: project.exportSettings.includeGuideBox,
          includeLabels: project.exportSettings.includeLabels,
          paddingMm: project.exportSettings.paddingMm,
        },
      });
    } else if ('includeGuideBox' in project.generatorState) {
      dispatch({ type: 'UPDATE_EXPORT_SETTINGS', updates: { includeGuideBox: project.generatorState.includeGuideBox } });
      if ('includeLabels' in project.generatorState) {
        dispatch({ type: 'UPDATE_EXPORT_SETTINGS', updates: { includeLabels: project.generatorState.includeLabels } });
      }
      if ('paddingMm' in project.generatorState) {
        dispatch({ type: 'UPDATE_EXPORT_SETTINGS', updates: { paddingMm: project.generatorState.paddingMm } });
      }
    }

    switch (project.generatorState.generatorId) {
      case 'manual-grid':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'grid' });
        dispatch({
          type: 'UPDATE_GRID_TOOL',
          updates: {
            stoneSize: project.generatorState.stoneSize,
            columns: project.generatorState.columns,
            rows: project.generatorState.rows,
            densityPreset: project.generatorState.densityPreset,
            customSpacingMm: project.generatorState.customSpacingMm,
            ...(project.generatorState.area
              ? { mode: 'area' as const, areaWidthMm: project.generatorState.area.widthMm, areaHeightMm: project.generatorState.area.heightMm, areaPattern: project.generatorState.area.pattern, areaSeed: project.generatorState.area.seed, areaShape: project.generatorState.area.shape ?? 'rectangle', areaStyle: project.generatorState.area.style ?? {} }
              : { mode: 'rows' as const }),
          },
        });
        break;
      case 'outline-text':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'text' });
        dispatch({
          type: 'UPDATE_TEXT_TOOL',
          updates: {
            mode: 'outline',
            text: project.generatorState.text,
            stoneSize: project.generatorState.stoneSize,
            outlineTextStyle: project.generatorState.outlineTextStyle ?? ((project.generatorState.coverageMode ?? project.generatorState.fillMode) === 'outline' ? 'outline' : 'filled-typography'),
            edgeStoneSize: project.generatorState.edgeStoneSize ?? null,
            signSymbolAbove: project.generatorState.signSymbolAbove === true,
            fontId: project.generatorState.fontId ?? LEGACY_OUTLINE_FONT_ID,
            fontSizeMm: project.generatorState.fontSizeMm,
            targetWidthMm: project.generatorState.targetWidthMm ?? '',
            targetHeightMm: project.generatorState.targetHeightMm ?? '',
            preserveAspectRatio: project.generatorState.preserveAspectRatio,
            align: project.generatorState.align,
            letterSpacingMm: project.generatorState.letterSpacingMm,
            lineSpacingMm: project.generatorState.lineSpacingMm,
            coverageMode: project.generatorState.coverageMode ?? project.generatorState.fillMode,
            fillMode: project.generatorState.fillMode,
            fillPattern: project.generatorState.fillPattern,
            placementPattern: project.generatorState.placementPattern ?? 'default',
            contourSettings: project.generatorState.contourSettings ?? state.textTool.contourSettings,
            radialSettings: project.generatorState.radialSettings ?? state.textTool.radialSettings,
            densityPreset: project.generatorState.densityPreset,
            customSpacingMm: project.generatorState.customSpacingMm,
          },
        });
        break;
      case 'dot-matrix-text':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'text' });
        dispatch({
          type: 'UPDATE_TEXT_TOOL',
          updates: {
            mode: 'dot-matrix',
            text: project.generatorState.text,
            stoneSize: project.generatorState.stoneSize,
            targetWidthMm: project.generatorState.targetWidthMm ?? '',
            targetHeightMm: project.generatorState.targetHeightMm ?? '',
            preserveAspectRatio: project.generatorState.preserveAspectRatio,
            letterSpacingColumns: project.generatorState.letterSpacingColumns,
            lineSpacingRows: project.generatorState.lineSpacingRows,
            densityPreset: project.generatorState.densityPreset,
            customSpacingMm: project.generatorState.customSpacingMm,
          },
        });
        break;
      case 'svg-upload':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'svg' });
        dispatch({
          type: 'UPDATE_SVG_TOOL',
          updates: {
            artworkPlacement: project.generatorState.artworkPlacement ?? 'classic',
            visualGap: project.generatorState.visualGap,
            autoRows: project.generatorState.autoRows ?? 'area',
            autoPolicy: project.generatorState.autoPolicy ?? 'auto',
            autoPair: project.generatorState.autoPair ?? 'SS6+SS10',
            assetKind: project.generatorState.assetKind ?? (project.generatorState.uploadedImageDataUrl ? 'image' : 'svg'),
            uploadedSvgText: project.generatorState.uploadedSvgText,
            svgFileName: project.generatorState.assetKind === 'svg' ? 'loaded.svg' : null,
            uploadedImageDataUrl: project.generatorState.uploadedImageDataUrl ?? null,
            imageFileName: project.generatorState.imageFileName ?? null,
            renderMode: project.generatorState.renderMode ?? ((project.generatorState.fillMode === 'fill' && (project.generatorState.placementPattern ?? 'default') === 'hexagonal') ? 'artwork-dots' : 'vector-layout'),
            stoneSize: project.generatorState.stoneSize,
            targetWidthMm: project.generatorState.targetWidthMm ?? '',
            targetHeightMm: project.generatorState.targetHeightMm ?? '',
            dimensionUnit: project.generatorState.dimensionUnit ?? 'mm',
            preserveAspectRatio: project.generatorState.preserveAspectRatio,
            coverageMode: project.generatorState.coverageMode ?? project.generatorState.fillMode,
            fillMode: project.generatorState.fillMode,
            fillPattern: project.generatorState.fillPattern,
            placementPattern: project.generatorState.placementPattern ?? 'default',
            contourSettings: project.generatorState.contourSettings ?? state.svgTool.contourSettings,
            radialSettings: project.generatorState.radialSettings ?? state.svgTool.radialSettings,
            layerRoles: project.generatorState.layerRoles ?? {},
            layerStoneColours: project.generatorState.layerStoneColours ?? {},
            densityPreset: project.generatorState.densityPreset,
            customSpacingMm: project.generatorState.customSpacingMm,
            imageColorCount: project.generatorState.imageColorCount ?? 1,
            imageThreshold: project.generatorState.imageThreshold ?? 128,
            imageDetail: project.generatorState.imageDetail ?? 128,
            imageInvert: project.generatorState.imageInvert ?? false,
            exactSpacing: project.generatorState.exactSpacing ?? false,
            interiorPattern: project.generatorState.interiorPattern ?? 'rows',
            edgeStoneSize: project.generatorState.edgeStoneSize ?? null,
            cleanupEnabled: project.generatorState.cleanupEnabled,
            cleanupSimplify: project.generatorState.cleanupSimplify,
            cleanupSimplifyTol: project.generatorState.cleanupSimplifyTol,
            cleanupRemoveTiny: project.generatorState.cleanupRemoveTiny,
            cleanupMinLength: project.generatorState.cleanupMinLength,
            cleanupRemoveDups: project.generatorState.cleanupRemoveDups,
            cleanupDupTol: project.generatorState.cleanupDupTol,
          },
        });
        break;
      case 'rhinestone-font':
      case 'rhinestone-font-line':
      case 'rhinestone-font-digits':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'rhinestone-font' });
        dispatch({
          type: 'UPDATE_RHINESTONE_FONT_TOOL',
          updates: {
            presentationMode: project.generatorState.presentationMode
              ?? (project.generatorState.generatorId === 'rhinestone-font-line'
                ? 'line'
                : project.generatorState.generatorId === 'rhinestone-font-digits'
                  ? 'digits'
                  : 'stones'),
            text: project.generatorState.text,
            rhinestoneFontId: project.generatorState.rhinestoneFontId,
            stoneSize: project.generatorState.stoneSize,
            letterSpacingMm: project.generatorState.letterSpacingMm,
            lineSpacingMm: project.generatorState.lineSpacingMm,
            stoneSpacingFactor: project.generatorState.stoneSpacingFactor ?? 1,
            unsupportedCharacters: [],
            warnings: [],
          },
        });
        break;
      case 'svg-alphabet':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'svg-alphabet' });
        dispatch({
          type: 'UPDATE_SVG_ALPHABET_TOOL',
          updates: {
            text: project.generatorState.text,
            svgAlphabetId: project.generatorState.svgAlphabetId,
            stoneSize: project.generatorState.stoneSize,
            letterSpacingMm: project.generatorState.letterSpacingMm,
            lineSpacingMm: project.generatorState.lineSpacingMm,
            unsupportedCharacters: [],
            warnings: [],
          },
        });
        break;
      case 'letter-stencil':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'letter-stencil' });
        dispatch({
          type: 'UPDATE_LETTER_STENCIL_TOOL',
          updates: {
            sourceType: project.generatorState.sourceType,
            text: project.generatorState.text,
            svgAlphabetId: project.generatorState.svgAlphabetId,
            rhinestoneFontId: project.generatorState.rhinestoneFontId,
            stoneSize: project.generatorState.stoneSize,
            cardPaddingMm: project.generatorState.cardPaddingMm,
            cardCornerRadiusMm: project.generatorState.cardCornerRadiusMm,
            minCardWidthMm: project.generatorState.minCardWidthMm,
            stoneSpacingFactor: project.generatorState.stoneSpacingFactor ?? 1,
            cardExtraHeightMm: project.generatorState.cardExtraHeightMm ?? 0,
            layoutMode: project.generatorState.layoutMode,
            cutSheetGapMm: project.generatorState.cutSheetGapMm,
            unsupportedCharacters: [],
            warnings: [],
          },
        });
        break;
      case 'template-import':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'template-import' });
        dispatch({
          type: 'UPDATE_TEMPLATE_IMPORT_TOOL',
          updates: {
            uploadedSvgText: project.generatorState.uploadedSvgText,
            svgFileName: project.generatorState.svgFileName,
            pendingSvgText: null,
            pendingFileName: null,
            defaultStoneSize: project.generatorState.defaultStoneSize,
            detectedDiameters: project.generatorState.importMetadata?.detectedDiameters ?? [],
            detectedColors: project.generatorState.importMetadata?.detectedColors ?? [],
            ignoredElements: project.generatorState.importMetadata?.ignoredElements ?? 0,
            warnings: [],
            importSummary: project.generatorState.importMetadata ? `Imported ${project.generatorState.importMetadata.originalStoneCount} stones.` : null,
            importError: null,
          },
        });
        break;
      case 'manual-editor':
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'manual' });
        dispatch({ type: 'SET_TEMPLATE', template: null });
        break;
      default: {
        // Unreachable for any project that passed parseRhinestoneProject's
        // schema validation — this switch is exhaustive over the current
        // GeneratorProjectState union. Kept as defense-in-depth against a
        // future schema member added here without a matching case.
        const unhandled = project.generatorState as { generatorId: string };
        throw new Error(`Project type "${unhandled.generatorId}" is not yet supported in this editor.`);
      }
    }

    if (project.manualToolState) {
      dispatch({
        type: 'UPDATE_MANUAL_TOOL',
        updates: {
          snapToGrid: project.manualToolState.snapToGrid,
          gridSnapSize: project.manualToolState.gridSnapSize,
          addStoneSize: project.manualToolState.addStoneSize,
          interactionMode: project.manualToolState.interactionMode ?? 'place',
          assistBrushSizeMm: project.manualToolState.assistBrushSizeMm ?? 12,
        },
      });
    }

    if (partsOnly) {
      dispatch({ type: 'SET_PARTS', parts: project.parts!.map(restorePart), workingOffset: project.workingOffset ?? { x: 0, y: 0 }, idle: true });
      requestCanvasFit();
      return;
    }
    if (project.activeTool) {
      dispatch({ type: 'SET_ACTIVE_TOOL', tool: project.activeTool });
    }

    if (project.editableState) {
      restoreTimerRef.current = window.setTimeout(() => {
        const editableStones: EditableStone[] = project.editableState!.stones.map(savedStoneToEditableStone);
        dispatch({
          type: 'RESTORE_EDITABLE',
          stones: editableStones,
          editingPart: project.editableState!.editingPart,
          sourceGenerator: project.generatorState.generatorId,
        });
        requestCanvasFit();
      }, 100);
    } else if (project.generatorState.generatorId === 'manual-editor') {
      const manualStones: EditableStone[] = project.generatorState.stones.map(savedStoneToEditableStone);
      restoreTimerRef.current = window.setTimeout(() => {
        dispatch({
          type: 'RESTORE_EDITABLE',
          stones: manualStones,
          sourceGenerator: 'manual-editor',
        });
        requestCanvasFit();
      }, 0);
    }
  }, [requestCanvasFit, state.svgTool.contourSettings, state.svgTool.radialSettings, state.textTool.contourSettings, state.textTool.radialSettings]);

  useEffect(() => {
    const designId = searchParams.get('designId');
    const assetId = searchParams.get('asset');
    const fontId = searchParams.get('font');
    const launchText = searchParams.get('text');
    const toolParam = searchParams.get('tool');
    const launchTool = EDITOR_TOOLS.find((tool) => tool.id === toolParam)?.id ?? null;
    const queryKey = `${designId ?? ''}|${assetId ?? ''}|${fontId ?? ''}|${launchText ?? ''}|${launchTool ?? ''}`;

    if (queryKey === '||||') return;
    // A font from the font library can only be found once the library's catalog has loaded.
    if (fontId && fontCatalogRevision === 0) return;
    if (handledQueryRef.current === queryKey) return;

    const applyQueryIntent = async () => {
      if (launchTool && !designId && !assetId && !fontId) {
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: launchTool });
        handledQueryRef.current = queryKey;
        return;
      }

      if (designId && templateLibraryRepositoryRef.current) {
        const entry = await templateLibraryRepositoryRef.current.get(designId);
        if (entry) {
          const project = parseRhinestoneProject(JSON.stringify({ ...entry.snapshot.project, projectName: entry.name }));
          applyProjectToEditor(project);
          setActiveLibraryTemplateId(entry.builtIn ? null : entry.templateId);
          handledQueryRef.current = queryKey;
          return;
        }
      }

      if (assetId) {
        const asset = findAssetById(assetId);
        if (asset) {
          if (asset.kind === 'svg') {
            const validation = validateAssetUpload({
              fileName: asset.fileName,
              mimeType: asset.mimeType,
              sizeBytes: asset.sizeBytes,
              svgText: asset.svgText,
            });
            if (!validation.valid) {
              setPendingDialog({
                kind: 'asset-open-error',
                title: 'This asset cannot be opened',
                message: validation.code === 'no_supported_shapes'
                  ? 'This SVG has no supported shapes for Rhinestone generation.'
                  : 'This file is not a valid SVG for Rhinestone generation.',
                details: ['Return to Library to upload a different asset, or retry opening this asset.'],
                confirmLabel: 'Back to Library',
                icon: 'warning',
                tertiaryAction: {
                  label: 'Retry open',
                  onClick: () => {
                    handledQueryRef.current = null;
                    setPendingDialog(null);
                    window.location.reload();
                  },
                },
              });
              handledQueryRef.current = queryKey;
              return;
            }
          }

          dispatch({ type: 'SET_PROJECT_NAME', name: asset.name });
          dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'svg' });
          dispatch({
            type: 'UPDATE_SVG_TOOL',
            updates: asset.kind === 'svg'
              ? {
                  assetKind: 'svg',
                  uploadedSvgText: asset.svgText,
                  svgFileName: asset.fileName,
                  uploadedImageDataUrl: null,
                  imageFileName: null,
                }
              : {
                  assetKind: 'image',
                  uploadedImageDataUrl: asset.sourceDataUrl,
                  imageFileName: asset.fileName,
                  uploadedSvgText: null,
                  svgFileName: null,
                },
          });
          handledQueryRef.current = queryKey;
          return;
        }
      }

      if (fontId) {
        const resolvedFontId = isAvailableOutlineFontId(fontId) ? fontId : DEFAULT_OUTLINE_FONT_ID;
        if (resolvedFontId !== fontId) {
          setToast({ message: 'Font not found — using a default font instead.', tone: 'warning' });
        }
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'text' });
        dispatch({ type: 'SET_PROJECT_NAME', name: `${(launchText ?? 'Preview').replace(/\s+/g, ' ').trim()} Rhinestone Design`, auto: true });
        dispatch({
          type: 'UPDATE_TEXT_TOOL',
          updates: {
            mode: 'outline',
            fontId: resolvedFontId,
            text: launchText ?? DEFAULT_PREVIEW_TEXT,
          },
        });
        handledQueryRef.current = queryKey;
      }
    };

    void applyQueryIntent().catch(() => setToast({ message: 'Could not open My Designs.', tone: 'error' }));
  }, [applyProjectToEditor, fontCatalogRevision, searchParams]);

  const handleOpenLibrary = useCallback(() => {
    setTemplateLibraryOpen(true);
  }, []);

  const handleSaveToLibrary = useCallback(async () => {
    if (!effectiveTemplate) {
      setToast({ message: 'Nothing to save yet. Create or open a design first.', tone: 'warning' });
      return;
    }
    if (!templateLibraryRepositoryRef.current) {
      setToast({ message: 'Could not save: the current design could not be serialized.', tone: 'error' });
      return;
    }

    try {
      let entry = null;
      if (activeLibraryTemplateId) {
        const currentEntry = await templateLibraryRepositoryRef.current.get(activeLibraryTemplateId);
        if (currentEntry && !currentEntry.builtIn) {
          // The version being replaced is kept, so a save that turned out worse can be undone later.
          recordVersion(window.localStorage, currentEntry.templateId, {
            savedAt: currentEntry.updatedAt,
            name: currentEntry.name,
            stoneCount: currentEntry.stoneCount,
            projectJson: JSON.stringify(currentEntry.snapshot.project),
          });
          entry = buildCurrentLibraryEntry(currentEntry.templateId, state.projectName.trim() || currentEntry.name, currentEntry.createdAt, currentEntry.favorite);
        }
      }

      if (!entry) {
        const now = new Date().toISOString();
        entry = buildCurrentLibraryEntry(`library-${now}`, state.projectName, now, false);
      }

      if (!entry) {
        setToast({ message: 'Could not save: the current design could not be serialized.', tone: 'error' });
        return;
      }

      await templateLibraryRepositoryRef.current.save(entry);
      setActiveLibraryTemplateId(entry.templateId);
      savedDesignSignatureRef.current = designSignature(effectiveTemplate.stones);
      await refreshTemplateLibrary();
      setToast({ message: activeLibraryTemplateId ? 'Saved to My Designs.' : 'Saved to My Designs. Find it under Open or on the My Designs page.', tone: 'success' });
    } catch {
      const project = buildProjectFileFromEditorState(state);
      setToast({
        message: 'Draft not saved. Keep this page open or download a copy.',
        tone: 'error',
        action: project ? { label: 'Download a local copy', onClick: () => downloadProject(project, buildProjectFilename(state.projectName)) } : undefined,
      });
    }
  }, [activeLibraryTemplateId, buildCurrentLibraryEntry, effectiveTemplate, refreshTemplateLibrary, state]);

  const handleLoadFromLibrary = useCallback(async (templateId: string) => {
    if (!templateLibraryRepositoryRef.current) return;
    const entry = await templateLibraryRepositoryRef.current.get(templateId);
    if (!entry) {
      setToast({ message: 'That design could not be found.', tone: 'error' });
      return;
    }

    try {
      const project = parseRhinestoneProject(JSON.stringify({ ...entry.snapshot.project, projectName: entry.name }));
      applyProjectToEditor(project);
      setActiveLibraryTemplateId(entry.builtIn ? null : entry.templateId);
      setTemplateLibraryOpen(false);
      setToast({ message: 'Design opened.', tone: 'success' });
    } catch (err) {
      setToast({ message: `This design could not be opened: ${err instanceof Error ? err.message.replace(/^\[Project\]\s*/, '') : 'unknown error'}`, tone: 'error' });
    }
  }, [applyProjectToEditor]);

  const handleLoadAutosave = useCallback((): boolean => {
    if (!autosaveEntry) return false;
    try {
      const project = parseRhinestoneProject(JSON.stringify(autosaveEntry.snapshot.project));
      applyProjectToEditor(project);
      setActiveLibraryTemplateId(null);
      setTemplateLibraryOpen(false);
      setToast({ message: 'Autosave opened.', tone: 'success' });
      return true;
    } catch (err) {
      // Preserve the original in place, even when there is no quota for another copy.
      autosaveProtectedRef.current = true;
      setToast({
        message: `Your last session could not be restored (${err instanceof Error ? err.message : 'unknown error'}). Autosave is paused to protect it.`,
        tone: 'error',
        action: { label: 'Download a local copy', onClick: () => downloadJson('previous-session.json', JSON.stringify(autosaveEntry.snapshot.project)) },
      });
      return false;
    }
  }, [applyProjectToEditor, autosaveEntry]);

  // The first visit after a session was saved: say so in a toast (a banner row above the canvas pushed the whole
  // studio down after it loaded) and offer a clean start.
  const startFreshFromAutosave = useCallback(() => {
    if (autosaveProtectedRef.current) return;
    try {
      globalThis.localStorage?.removeItem(AUTOSAVE_STORAGE_KEY);
    } catch {
      setToast({ message: 'Could not clear the previous session.', tone: 'error' });
      return;
    }
    setAutosaveEntry(null);
    setAutosaveDecision('ready');
    resetToNewProject();
    setToast({ message: 'Started fresh.', tone: 'info' });
  }, [AUTOSAVE_STORAGE_KEY, resetToNewProject]);

  useEffect(() => {
    if (autosaveDecision !== 'restored' || !autosaveEntry || initialAutosaveRestoreRef.current) return;
    initialAutosaveRestoreRef.current = true;
    if (handleLoadAutosave()) {
      queueMicrotask(() => setToast({
        message: 'Restored your last session.',
        tone: 'info',
        action: { label: 'Start fresh', onClick: startFreshFromAutosave },
      }));
    }
  }, [autosaveDecision, autosaveEntry, handleLoadAutosave, startFreshFromAutosave]);

  const handleDialogConfirm = useCallback(() => {
    if (!pendingDialog) return;

    if (pendingDialog.kind === 'new-project') {
      resetToNewProject();
      setToast({ message: 'Started a new project.', tone: 'info' });
    }

    if (pendingDialog.kind === 'export-blocked') {
      setPendingDialog(null);
      return;
    }

    if (pendingDialog.kind === 'autosave-restore') {
      handleLoadAutosave();
    }

    if (pendingDialog.kind === 'asset-open-error') {
      window.location.assign(withBasePath('/library'));
    }

    setPendingDialog(null);
  }, [handleLoadAutosave, pendingDialog, resetToNewProject]);

  const { favorite: handleFavoriteLibraryEntry, remove: handleDeleteLibraryEntry, askRename: handleRenameLibraryEntry, askDuplicate: handleDuplicateLibraryEntry, submitNamePrompt } = useLibraryActions({
    repositoryRef: templateLibraryRepositoryRef,
    refresh: refreshTemplateLibrary,
    setToast,
    namePrompt,
    setNamePrompt,
    onRenameActive: (name) => dispatch({ type: 'SET_PROJECT_NAME', name }),
    activeLibraryTemplateId,
    buildCurrentLibraryEntry,
  });

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = ''; // Reset for re-loading same file

    void readProjectFile(file)
      .then((project) => {
        applyProjectToEditor(project);
        setToast({ message: 'Project opened.', tone: 'success' });
      })
      .catch((err) => {
        setToast({ message: `Invalid project file: ${err instanceof Error ? err.message : String(err)}`, tone: 'error' });
      });
  }, [applyProjectToEditor]);

  /** A template from the site's catalog: an SVG opens as artwork (like a library asset), a saved project as a project. */
  const handleOpenCatalogFile = useCallback(async (file: File, template: CatalogTemplate): Promise<boolean> => {
    try {
      if (formatOfFileName(file.name) === 'json') {
        // The size is checked before the file is read into memory.
        if (file.size > MAX_PROJECT_FILE_BYTES) return false;
        applyProjectToEditor(readProjectJson(await file.text()));
        // The catalog template is not one of "My Designs": saving must not overwrite one of those.
        setActiveLibraryTemplateId(null);
      } else {
        const text = await file.text();
        const validation = validateAssetUpload({ fileName: file.name, mimeType: 'image/svg+xml', sizeBytes: file.size, svgText: text });
        if (!validation.valid) return false;
        dispatch({ type: 'SET_PROJECT_NAME', name: template.name });
        dispatch({ type: 'SET_ACTIVE_TOOL', tool: 'svg' });
        dispatch({
          type: 'UPDATE_SVG_TOOL',
          updates: { assetKind: 'svg', uploadedSvgText: text, svgFileName: file.name, uploadedImageDataUrl: null, imageFileName: null },
        });
      }
      setTemplateLibraryOpen(false);
      setToast({ message: `Opened "${template.name}".`, tone: 'success' });
      return true;
    } catch {
      return false;
    }
  }, [applyProjectToEditor]);

  /** The design on the screen as a new template in the site's catalog (a project file and a picture of the stones). */
  const handleSaveCatalogTemplate = useCallback(async (options: SaveTemplateOptions, existingIds: string[]): Promise<SaveCatalogResult> => {
    if (!effectiveTemplate) return { ok: false, reason: 'nothing' };
    const project = buildProjectFileFromEditorState(state);
    if (!project) return { ok: false, reason: 'nothing' };
    const name = options.name.trim();
    const previewSvg = createBasicSvgExport(effectiveTemplate, { includeGuideBox: false, includeLabels: false, paddingMm: 4, decimalPlaces: 2 });
    return saveRhinestoneTemplate(serializeRhinestoneProject({ ...project, projectName: name || project.projectName }), previewSvg, options, existingIds);
  }, [effectiveTemplate, state]);

  const handleSaveProject = useCallback(() => {
    if (!effectiveTemplate) {
      setToast({ message: 'Nothing to export yet. Create or open a design first.', tone: 'warning' });
      return;
    }

    const project = buildProjectFileFromEditorState(state);
    if (!project) {
      setToast({ message: 'Project export failed because the current editor state could not be serialized.', tone: 'error' });
      return;
    }

    const filename = buildProjectFilename(state.projectName);
    downloadProject(project, filename);
    setToast({ message: 'Project file downloaded. Keep it as a backup or share it.', tone: 'success' });
  }, [effectiveTemplate, state]);

  const handleExport = useCallback(() => {
    const gate = getExportGate(Boolean(effectiveTemplate), exportStatusSummary);

    if (gate === 'no-design') {
      setToast({ message: 'Export unavailable because the design is empty.', tone: 'warning' });
      return;
    }

    if (gate === 'blocked-design-errors') {
      setPendingDialog({
        kind: 'export-blocked',
        title: 'Fix errors before export',
        message: 'This design has critical export issues. Resolve them before exporting to SVG.',
        details: exportStatusSummary.designErrors
          .slice(0, 4)
          .map((issue) => issue.suggestion ? `${issue.message} Suggestion: ${issue.suggestion}` : issue.message),
        confirmLabel: 'Review issues',
        confirmTone: 'default',
        icon: 'warning',
        tertiaryAction: hasSpacingIssues(exportReadiness)
          ? { label: overlapEnlargement ? `Enlarge ×${overlapEnlargement.scale.toFixed(1)} to make cuttable` : 'Fix spacing automatically', onClick: () => { setPendingDialog(null); handleAutoFixSpacing(); } }
          : undefined,
      });
      return;
    }

    // Ready, warnings-only and "needs calibration" all go through the export dialog,
    // which previews the file and shows size, mat fit, warnings and calibration state.
    setExportDialogOpen(true);
  }, [effectiveTemplate, exportReadiness, exportStatusSummary, handleAutoFixSpacing, overlapEnlargement]);

  // A design opened from a share link: unpacked here, on this computer, and opened as a copy of its own (not saved until the
  // user saves it). The address is cleaned afterwards so reloading does not open it again over later work.
  const shareHandledRef = useRef(false);
  useEffect(() => {
    const payload = readSharePayload(window.location.hash);
    if (!payload || shareHandledRef.current) return;
    shareHandledRef.current = true;
    void decodeSharePayload(payload)
      .then((json) => {
        applyProjectToEditor(parseRhinestoneProject(json));
        setActiveLibraryTemplateId(null);
        setToast({ message: 'Opened a shared design. It is a copy: save it to keep it.', tone: 'success' });
      })
      .catch((error: unknown) => {
        setToast({ message: error instanceof Error ? error.message : 'The shared design could not be opened.', tone: 'error' });
      })
      .finally(() => window.history.replaceState(null, '', window.location.pathname + window.location.search));
  }, [applyProjectToEditor]);

  const handleOpenSetup = useCallback(() => {
    // Navigate to setup page
    window.location.href = withBasePath('/setup');
  }, []);

  // ─── Keyboard shortcuts (tools, view, save/export, nudge) ──────────────────
  // Undo/redo, copy/paste, delete, select-all, duplicate, Esc and Space-pan live in EditorCanvas.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isKeyHandlingWidget(event.target) || isModalOpen()) return;
      const shortcut = resolveStudioShortcut(event, {
        tools: true,
        nudgeStepMm: RHINESTONE_NUDGE_STEP_MM,
        nudgeShiftStepMm: RHINESTONE_NUDGE_SHIFT_STEP_MM,
      });
      if (!shortcut) return;

      switch (shortcut.type) {
        case 'tool':
          event.preventDefault();
          dispatch({ type: 'SET_ACTIVE_TOOL', tool: shortcut.tool });
          return;
        case 'fit':
          event.preventDefault();
          requestCanvasFit();
          return;
        case 'zoom-in':
        case 'zoom-out':
        case 'zoom-reset': {
          event.preventDefault();
          const zoom = shortcut.type === 'zoom-reset'
            ? 1
            : shortcut.type === 'zoom-in'
              ? Math.min(state.canvas.zoom * 1.2, MAX_CANVAS_ZOOM)
              : Math.max(state.canvas.zoom / 1.2, MIN_CANVAS_ZOOM);
          const view = shortcut.type === 'zoom-reset'
            ? { zoom, panX: 0, panY: 0 }
            : { zoom, panX: state.canvas.panX, panY: state.canvas.panY };
          dispatch({ type: 'UPDATE_CANVAS', updates: view });
          persistManualCanvasView(view);
          return;
        }
        case 'export':
          event.preventDefault();
          handleExport();
          return;
        case 'save':
          event.preventDefault();
          void handleSaveToLibrary();
          return;
        case 'nudge': {
          const { isEditable, stones } = state.editableTemplate;
          if (!isEditable || state.selectedStoneIds.size === 0) return;
          event.preventDefault();
          const selected = stones
            .filter((stone) => state.selectedStoneIds.has(stone.id))
            .map((stone) => ({ id: stone.id, x: stone.center.x, y: stone.center.y }));
          editorDispatch({ type: 'MOVE_STONES', feedback:true, moves: nudgeCenters(selected, shortcut.dx, shortcut.dy) });
          return;
        }
        case 'help':
          return; // handled by <KeyboardShortcutsHost>
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    state.canvas.zoom, state.canvas.panX, state.canvas.panY, state.editableTemplate, state.selectedStoneIds,
    editorDispatch, requestCanvasFit, persistManualCanvasView, handleExport, handleSaveToLibrary,
  ]);

  // ─── Canvas Click Handler ──────────────────────────────────────────────────

  // ─── Render ────────────────────────────────────────────────────────────────

  if (autosaveDecision === 'deciding') {
    return (
      <div data-theme={theme} suppressHydrationWarning className="flex h-full min-h-0 flex-1 items-center justify-center bg-[var(--studio-bg)] text-sm text-[var(--studio-ink-muted)]">
        {t('Loading your workspace…')}
      </div>
    );
  }

  return (
    <div data-theme={theme} className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[var(--studio-bg)] text-[var(--studio-ink)]">
      {/* Hidden file input for Open Project */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.rhinestone.json,application/json"
        onChange={handleFileChange}
        className="hidden"
      />

      <KeyboardShortcutsHost studio="rhinestone" />
      <EditorTopbar
        projectName={state.projectName}
        canUndo={state.history.past.length > 0 || state.partsHistory.past.length > 0}
        canRedo={state.history.future.length > 0 || state.partsHistory.future.length > 0}
        canExport={Boolean(effectiveTemplate)}
        canPreviewGarment={Boolean(effectiveTemplate) && (effectiveTemplate?.stones.length ?? 0) > 0}
        exportReady={exportReady}
        exportErrorCount={exportErrorCount}
        exportWarningCount={exportWarningCount}
        needsCalibration={needsCalibration}
        recentDesigns={libraryRecord.userTemplates.slice(0, 5).map((entry) => ({ id: entry.templateId, name: entry.name }))}
        designSurface={designSurface}
        dispatch={dispatch}
        onNewProject={handleNewProject}
        onOpenProject={handleOpenProject}
        onOpenRecent={(id) => void handleLoadFromLibrary(id)}
        onSave={() => void handleSaveToLibrary()}
        onExportProjectFile={handleSaveProject}
        onOpenLibrary={handleOpenLibrary}
        onExport={handleExport}
        onOpenSetup={handleOpenSetup}
        onOpenGarmentPreview={() => setGarmentPreviewOpen(true)}
        onToggleDesignSurface={(surface) => {
          setDesignSurface(surface);
          setGarmentPreviewOpen(surface === 'garment');
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      <GarmentPreviewPanel
        open={garmentPreviewOpen}
        template={effectiveTemplate}
        initialPlacement={parseGarmentPlacement(searchParams.get('placement')) ?? undefined}
        onClose={() => { setGarmentPreviewOpen(false); setDesignSurface('canvas'); }}
      />

      <TemplateLibraryPanel
        open={templateLibraryOpen}
        autosaveEntry={autosaveEntry}
        builtInEntries={libraryRecord.builtInTemplates}
        userEntries={libraryRecord.userTemplates}
        onClose={() => setTemplateLibraryOpen(false)}
        onSaveCurrent={handleSaveToLibrary}
        onLoad={handleLoadFromLibrary}
        onLoadAutosave={handleLoadAutosave}
        onFavorite={handleFavoriteLibraryEntry}
        onDelete={handleDeleteLibraryEntry}
        onRename={handleRenameLibraryEntry}
        onDuplicate={handleDuplicateLibraryEntry}
        onOpenCatalogFile={handleOpenCatalogFile}
        canSaveCatalogTemplate={Boolean(effectiveTemplate)}
        currentName={state.projectName}
        onSaveCatalogTemplate={handleSaveCatalogTemplate}
      />

      <PromptDialog
        open={namePrompt !== null}
        title={namePrompt?.mode === 'duplicate' ? 'Duplicate design' : 'Rename design'}
        label={namePrompt?.mode === 'duplicate' ? 'Name of the copy' : 'Design name'}
        initialValue={namePrompt?.initialValue ?? ''}
        confirmLabel={namePrompt?.mode === 'duplicate' ? 'Duplicate' : 'Rename'}
        onSubmit={(value) => { void submitNamePrompt(value); }}
        onCancel={() => setNamePrompt(null)}
      />

      <EditorDialog
        open={Boolean(pendingGeneratorAction)}
        title={t('Regenerate from source settings?')}
        description={t('The current design is editable. Regenerating will replace your manual stone edits with a new generated baseline from the source panel.')}
        confirmLabel={t('Regenerate and replace edits')}
        onConfirm={() => applyPendingGeneratorAction('replace')}
        onCancel={() => applyPendingGeneratorAction('cancel')}
        tertiaryAction={{
          label: 'Keep editable design',
          onClick: () => applyPendingGeneratorAction('keep'),
        }}
        tone="destructive"
        icon="warning"
      />

      <ExportDialog
        open={exportDialogOpen}
        title={t('Export SVG')}
        svg={exportPreview?.svg ?? null}
        error={exportPreview?.error ?? null}
        widthMm={exportPreview?.widthMm ?? null}
        heightMm={exportPreview?.heightMm ?? null}
        summaryRows={[
          { label: 'Stones', value: String(effectiveTemplate?.stones.length ?? 0) },
          { label: 'Cutter', value: exportReadiness?.summary.cutter ?? '—' },
        ]}
        notes={exportDesignWarningNotes}
        calibration={{ needsCalibration, onCalibrate: handleOpenSetup, perSize: calibrationBySize, freshnessNote: calibrationFreshnessNote }}
        defaultFilename={describeExportFilename(state.projectName, { stoneSizes: (effectiveTemplate?.stones ?? []).map((stone) => stone.stoneSize), widthMm: exportPreview?.widthMm, heightMm: exportPreview?.heightMm })}
        onDownload={handleExportDownload}
        onClose={() => setExportDialogOpen(false)}
      >
        {(gate) => {
          if (!effectiveTemplate || !exportPreview?.svg) return null;
          const svgOptions = exportPreview.options;
          if (!svgOptions) return null;
          const filenameBase = describeExportFilename(state.projectName, { stoneSizes: effectiveTemplate.stones.map((stone) => stone.stoneSize), widthMm: exportPreview?.widthMm, heightMm: exportPreview?.heightMm });
          const doesNotFit = exportPreview?.widthMm != null && exportPreview.heightMm != null
            && getMatFit(exportPreview.widthMm, exportPreview.heightMm).status !== 'fits-12x12';
          return (
            <>
              {(doesNotFit || (Boolean(effectiveTemplate.metadata?.printId) && effectiveTemplate.stones.some(s => s.stoneSize !== effectiveTemplate.stones[0]?.stoneSize))) && (
                <SplitExportPanel
                  profile={activeCalibrationProfile}
                  template={effectiveTemplate}
                  svgOptions={svgOptions}
                  designName={state.projectName.trim() || 'Rhinestone design'}
                  filenameBase={filenameBase}
                  downloadAllowed={gate.downloadAllowed}
                  uncalibrated={gate.uncalibrated}
                  onDownloaded={(message) => setToast({ message, tone: gate.uncalibrated ? 'warning' : 'success' })}
                />
              )}
              <SharePanel designName={state.projectName} getStones={() => effectiveTemplate?.stones ?? []} getProjectJson={() => { const project = buildProjectFileFromEditorState(state); return project ? JSON.stringify(project) : null; }} onDone={(message, tone) => setToast({ message, tone })} />
              <DesignSpaceGuide widthMm={exportPreview?.widthMm ?? null} heightMm={exportPreview?.heightMm ?? null} />
              <MoreFormatsPanel
                template={effectiveTemplate}
                paddingMm={state.paddingMm}
                svgOptions={svgOptions}
                filenameBase={filenameBase}
                downloadAllowed={gate.downloadAllowed}
                uncalibrated={gate.uncalibrated}
                onDownloaded={(message) => setToast({ message, tone: gate.uncalibrated ? 'warning' : 'success' })}
              />
              {sourceTool === 'grid' && !state.editableTemplate.isEditable && (() => {
                const packSource = patternPackSourceOf(state.gridTool);
                return packSource ? (
                  <PatternPackPanel
                    profile={activeCalibrationProfile}
                    source={packSource}
                    baseStyle={state.gridTool.areaStyle ?? {}}
                    svgOptions={svgOptions}
                    filenameBase={filenameBase}
                    downloadAllowed={gate.downloadAllowed}
                    uncalibrated={gate.uncalibrated}
                    onDownloaded={(message) => setToast({ message, tone: gate.uncalibrated ? 'warning' : 'success' })}
                  />
                ) : null;
              })()}
              <TestPatchPanel
                profile={activeCalibrationProfile}
                template={effectiveTemplate}
                svgOptions={svgOptions}
                filenameBase={filenameBase}
                downloadAllowed={gate.downloadAllowed}
                uncalibrated={gate.uncalibrated}
                onDownloaded={(message) => setToast({ message, tone: gate.uncalibrated ? 'warning' : 'success' })}
              />
            </>
          );
        }}
      </ExportDialog>

      <EditorDialog
        open={Boolean(pendingDialog)}
        title={t(pendingDialog?.title ?? '')}
        description={t(pendingDialog?.message ?? '')}
        details={pendingDialog?.details}
        confirmLabel={t(pendingDialog?.confirmLabel ?? 'Confirm')}
        onConfirm={handleDialogConfirm}
        onCancel={() => setPendingDialog(null)}
        tone={pendingDialog?.confirmTone ?? 'default'}
        icon={pendingDialog?.icon ?? 'info'}
        tertiaryAction={pendingDialog?.tertiaryAction}
      />

      {toast && (
        <div className="absolute bottom-20 right-4 z-30 max-lg:bottom-auto max-lg:left-4 max-lg:top-16">
          <EditorToast
            message={t(toast.message)}
            tone={toast.tone}
            action={toast.action}
            onDismiss={() => setToast(null)}
          />
        </div>
      )}

      {/* Keep the panel components mounted, including unfinished inputs, while offering more canvas space. */}
      <div className={`flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--studio-bg)] lg:flex-row ${fullCanvas ? 'lg:[&>aside]:hidden' : ''}`}>
        {patternsOpen && (
          <PatternBrowser
            grid={state.gridTool}
            replacesDraft={!state.editableTemplate.editingPart && !!(state.editableTemplate.isEditable ? state.editableTemplate.stones.length : state.template?.stones.length)}
            onClose={() => setPatternsOpen(false)}
            onChoose={(updates, template) => {
              setPatternsOpen(false);
              setFullCanvas(false);
              if (!isMobile) setToolSettingsCollapsed(false);
              setMobilePanel('design');
              dispatch({ type: 'APPLY_PATTERN', updates, template });
              requestCanvasFit();
            }}
          />
        )}
        <StudioToolRail
          onOpenPatterns={() => setPatternsOpen(true)}
          activeTool={state.activeTool}
          mobileOpen={mobilePanel === 'tools'}
          onSelectTool={(tool) => {
            setFullCanvas(false);
            if (!isMobile && tool !== 'select') setToolSettingsCollapsed(false);
            dispatch({ type: 'SET_ACTIVE_TOOL', tool });
            // On a phone, picking a tool opens that tool's settings (or the inspector for Select).
            setMobilePanel(tool === 'select' ? 'inspect' : 'design');
          }}
        />

        <StudioToolDrawer state={state} dispatch={editorDispatch} outlineFontStatus={outlineFontStatus} artworkInfo={artworkInfo} />

        <main id="main-content" tabIndex={-1} aria-label={t('Canvas')} className="relative order-1 flex min-h-[58vh] min-w-0 flex-1 flex-col bg-[var(--studio-surface)] max-lg:min-h-0 lg:order-none lg:min-h-0">
          <h1 className="sr-only">{t('Rhinestone Studio')}</h1>
          {/* With a panel open on a phone the canvas needs every pixel, so the guide and the hint strip step aside. */}
          {!(isMobile && mobilePanel !== 'none') && (
            <>
              {!effectiveTemplate && <GettingStartedGuide />}
              <CanvasActionStrip
                fullCanvas={fullCanvas}
                togglePanels={() => setFullCanvas(current => !current)}
                activeTool={state.activeTool}
                hasTemplate={Boolean(effectiveTemplate)}
                isEditable={state.editableTemplate.isEditable}
                dispatch={editorDispatch}
              />
            </>
          )}
          {state.blockedBy !== undefined && (
            <div role="alert" className="px-3 py-1 text-xs font-medium text-[var(--studio-ink)]">
              {t('Too close to {name}. Move the object or choose a larger size.', { name: state.blockedBy || t('Current piece') })}
            </div>
          )}
          {reflow && <ReflowPreview change={reflow} cancel={() => setReflow(null)} apply={() => {
            dispatch(reflow.action);
            setReflow(null);
          }} />}
          <ObjectBar state={state} dispatch={editorDispatch} />
          <EditorCanvas
            artworkSource={artworkInfo?.source ?? null}
            state={state}
            dispatch={editorDispatch}
            onNotify={notify}
            fitRequestId={fitRequestId}
            onManualViewChange={persistManualCanvasView}
          />
          {state.activeTool === 'text' && state.textTool.text.trim() === '' && !effectiveTemplate && !(isMobile && mobilePanel !== 'none') && (
            <EmptyCanvasPrompt onStart={tool => {
              setFullCanvas(false);
              if (!isMobile) setToolSettingsCollapsed(false);
              setMobilePanel('design');
              dispatch({ type: 'SET_ACTIVE_TOOL', tool });
              if (tool === 'text') requestAnimationFrame(() => {
                const input = Array.from(document.querySelectorAll<HTMLTextAreaElement>('[data-studio-text]')).find(el => el.closest('aside')?.getClientRects().length);
                const section = input?.closest('details');
                if (section) section.open = true;
                input?.focus();
              });
            }} />
          )}
        </main>

        <StudioContextPanel
          state={state}
          dispatch={editorDispatch}
          outlineFontStatus={outlineFontStatus}
          artworkInfo={artworkInfo}
          exportReadiness={exportReadiness}
          stones={effectiveTemplate?.stones}
          onQuickFix={handleQuickFix}
          canResize={canResize}
          overlapEnlargement={overlapEnlargement ? { scale: overlapEnlargement.scale, widthMm: overlapEnlargement.widthMm } : null}
          mobilePanel={mobilePanel}
        />
      </div>

      <EditorStatusBar
        template={effectiveTemplate}
        exportReady={exportReady}
        exportErrorCount={exportErrorCount}
        exportWarningCount={exportWarningCount}
        needsCalibration={needsCalibration}
        spacingAdjustmentNote={spacingAdjustmentNote}
        isEditable={state.editableTemplate.isEditable}
        autosaveUpdatedAt={autosaveEntry?.updatedAt ?? null}
        activeLibraryName={activeLibraryEntry?.name ?? null}
        onReportProblem={() => setReportOpen(true)}
        onShowVersions={activeLibraryTemplateId ? () => setVersionsOpen(true) : undefined}
      />
      <VersionHistoryDialog
        open={versionsOpen && activeLibraryTemplateId !== null}
        onClose={() => setVersionsOpen(false)}
        designName={activeLibraryEntry?.name ?? 'this design'}
        versions={versionsOpen && activeLibraryTemplateId ? readVersions(window.localStorage, activeLibraryTemplateId) : []}
        now={new Date()}
        onRename={(version, label) => {
          if (!activeLibraryTemplateId) return;
          writeVersions(window.localStorage, activeLibraryTemplateId, labelVersion(readVersions(window.localStorage, activeLibraryTemplateId), version.savedAt, label));
        }}
        onRestore={(version) => {
          if (!activeLibraryTemplateId) return;
          try {
            const project = parseRhinestoneProject(version.projectJson);
            // What is open now is kept as a version first, so going back is never a loss.
            const current = buildProjectFileFromEditorState(state);
            if (current) {
              recordVersion(window.localStorage, activeLibraryTemplateId, {
                savedAt: new Date().toISOString(),
                name: state.projectName,
                stoneCount: effectiveTemplate?.stones.length ?? 0,
                projectJson: JSON.stringify(current),
              });
            }
            applyProjectToEditor(project);
            setVersionsOpen(false);
            setToast({ message: 'Went back to that version. Save to keep it.', tone: 'success' });
          } catch {
            setToast({ message: 'That version could not be opened.', tone: 'error' });
          }
        }}
      />
      <ReportProblemDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        getDesignJson={() => {
          const project = buildProjectFileFromEditorState(state);
          return project ? JSON.stringify(project) : null;
        }}
      />

      <MobileStudioBar
        items={[
          {
            id: 'tools',
            label: t(EDITOR_TOOLS.find((tool) => tool.id === railToolFor(state.activeTool))?.label ?? 'Tools'),
            icon: EDITOR_TOOLS.find((tool) => tool.id === railToolFor(state.activeTool))?.icon ?? Wrench,
            active: mobilePanel === 'tools',
            onSelect: () => setMobilePanel((current) => (current === 'tools' ? 'none' : 'tools')),
          },
          {
            id: 'design',
            label: t('Design'),
            icon: SlidersHorizontal,
            active: mobilePanel === 'design',
            onSelect: () => setMobilePanel((current) => (current === 'design' ? 'none' : 'design')),
          },
          {
            id: 'inspect',
            label: t('Inspect'),
            icon: ScanSearch,
            active: mobilePanel === 'inspect',
            onSelect: () => setMobilePanel((current) => (current === 'inspect' ? 'none' : 'inspect')),
          },
          {
            id: 'export',
            label: t('Export'),
            icon: Download,
            primary: true,
            disabled: !effectiveTemplate,
            onSelect: handleExport,
          },
        ]}
      />
    </div>
  );
}
