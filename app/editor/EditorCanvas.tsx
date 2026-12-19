'use client';

import type { PlacedShape } from '@/src/lib/rhinestone-engine/index';
import { isNudgeKey, nudgeMoves, nudgeStep } from './nudge';
import { visibleStonesForView } from './visibleStones';
import { applyDesignColour, gemShades, stoneColourOf } from './stoneColours';
import { describeDesignForScreenReader } from './editorUi';
import { suggestName } from './DesignPartsPanel';
import { MAX_OBJECT_SCALE, MIN_OBJECT_SCALE, PART_SNAP_MM, boundsOfStones, groupMemberIds, minScaleFactor, partsStones, snapOffset, transformAbout } from './designParts';
import { getMinimumEdgeSpacingMm } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { useRef, useMemo, useState, useEffect, useCallback } from 'react';
import { getRecommendedCenterDistance, getStoneSizeProfile } from '@/src/lib/rhinestone-engine/index';
import { EditorAction, EditorState, EditableStone, ManualDrawMode } from './EditorState';
import { calculateCanvasWorkspaceBounds, calculateFitViewTransform, clampCanvasPan, calculateDisplayedCanvasViewBox, expandViewBoxToAspect, MAX_CANVAS_ZOOM, MIN_CANVAS_ZOOM, screenToMm, snapToGrid, isPointNearStone, interpolateLinePointsAtSpacing, CanvasTransform } from './canvasCoordinates';
import { findNearestValidStonePosition, wouldCollide } from './collisionDetection';
import { isIgnoredKeyboardTarget } from './editorDomGuards';
import { isActivatableControl, isModalOpen } from '../lib/studioShortcuts';
import { useTouchViewGestures } from '../lib/touchGestures';
import { findSnapCandidates, type SnapGuideLine } from './alignmentGuides';
import { MAX_CELL_STONES, freeSlotsNear, snapToFreeSlot, typicalPitch } from './stoneCells';
import { applyBoxSelection, BOX_SELECTION_DRAG_THRESHOLD_PX, createSelectionBoxMm, hasExceededBoxSelectionThreshold, shouldStartBoxSelection } from './selectionBox';
import { CanvasToolbar } from './canvas/CanvasToolbar';
import { CanvasRulers } from './canvas/CanvasRulers';
import { CanvasStatus } from './canvas/CanvasStatus';
import { formatSize, formatLength, useUnit } from '../lib/units';
import { useT } from '../lib/i18n';
import { FIT_TO_SCREEN_MARGIN, FIT_TO_SCREEN_PADDING_MM, GemGradient, RULER_BAND_PX, RULER_TARGET_LABEL_COUNT, SELECTION_MEASURE_OFFSET_MM, STONE_STROKE_MM, gemId, getStoneCanvasColor, pickNiceRulerStep, polylineToPathData } from './canvas/canvasHelpers';
import { PreviewFlockPicker } from './canvas/PreviewFlockPicker';
import { CRYSTAL_HEX, isLightColour, shadowPath, sparkPath } from './canvas/previewLayers';

interface EditorCanvasProps {
  state: EditorState;
  dispatch: React.Dispatch<EditorAction>;
  onNotify?: (message: string, tone: 'success' | 'warning' | 'error' | 'info') => void;
  /** The artwork as drawn, shown faintly behind the stones. */
  artworkSource?: PlacedShape[] | null;
  fitRequestId?: number;
  onManualViewChange?: (view: { zoom: number; panX: number; panY: number }) => void;
}

export default function EditorCanvas({
  state,
  dispatch: rawDispatch,
  onNotify,
  fitRequestId = 0,
  onManualViewChange: rawOnManualViewChange,
  artworkSource = null,
}: EditorCanvasProps) {
  const t = useT();
  const unit = useUnit();
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const suppressNextClickRef = useRef(false);
  const nextStoneIdRef = useRef(0);

  // Every way of moving the view (wheel, drag, pinch, zoom about the cursor) goes through these two
  // wrappers, which keep the design in reach: it can never be scrolled out of sight (clampCanvasPan).
  const clampContextRef = useRef<{
    workspace: { x: number; y: number; width: number; height: number };
    content: { x: number; y: number; width: number; height: number };
    aspect: number | null;
    zoom: number;
    panX: number;
    panY: number;
  } | null>(null);
  const clampView = useCallback((view: { zoom: number; panX: number; panY: number }) => {
    const ctx = clampContextRef.current;
    if (!ctx) return view;
    return { ...view, ...clampCanvasPan({ workspace: ctx.workspace, content: ctx.content, aspect: ctx.aspect, ...view }) };
  }, []);
  const dispatch = useCallback((action: EditorAction) => {
    const ctx = clampContextRef.current;
    if (ctx && action.type === 'UPDATE_CANVAS' && (action.updates.panX !== undefined || action.updates.panY !== undefined)) {
      const view = clampView({
        zoom: action.updates.zoom ?? ctx.zoom,
        panX: action.updates.panX ?? ctx.panX,
        panY: action.updates.panY ?? ctx.panY,
      });
      rawDispatch({ type: 'UPDATE_CANVAS', updates: { ...action.updates, panX: view.panX, panY: view.panY } });
      return;
    }
    rawDispatch({ ...action, feedback: true });
  }, [clampView, rawDispatch]);
  const onManualViewChange = useCallback(
    (view: { zoom: number; panX: number; panY: number }) => rawOnManualViewChange?.(clampView(view)),
    [clampView, rawOnManualViewChange],
  );

  // Hover state for manual tool
  const [hoverPosition, setHoverPosition] = useState<{ x: number; y: number } | null>(null);
  const [hoverSuggestedFrom, setHoverSuggestedFrom] = useState<{ x: number; y: number } | null>(null);
  const [hoverCollision, setHoverCollision] = useState<boolean>(false);
  const [recentPlacedStoneIds, setRecentPlacedStoneIds] = useState<Set<string>>(new Set());
  const [hoveredStoneId, setHoveredStoneId] = useState<string | null>(null);
  const [drawState, setDrawState] = useState<{
    pointerId: number;
    lastPlacedX: number;
    lastPlacedY: number;
    pendingStones: EditableStone[];
    mode: ManualDrawMode;
    originX: number;
    originY: number;
    lockedAxis: 'x' | 'y' | null;
  } | null>(null);
  const [eraseState, setEraseState] = useState<{
    pointerId: number;
    lastX: number;
    lastY: number;
    pendingStoneIds: Set<string>;
  } | null>(null);
  
  // Drag state for select tool
  const [dragState, setDragState] = useState<{
    isDragging: boolean;
    dragStartX: number;
    dragStartY: number;
    currentDx?: number;
    currentDy?: number;
    originalPositions: Map<string, { x: number; y: number }>;
  } | null>(null);
  
  // Pan state
  const [panState, setPanState] = useState<{
    isPanning: boolean;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  
  // Box selection state
  const [boxSelection, setBoxSelection] = useState<{
    pointerId: number;
    startScreenX: number;
    startScreenY: number;
    startMmX: number;
    startMmY: number;
    currentMmX: number;
    currentMmY: number;
    shiftKey: boolean;
    hasExceededThreshold: boolean;
  } | null>(null);

  // Alignment guides shown while dragging a single stone
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);

  // While a size or turn handle is dragged the object is drawn as it will be; the change is one step when the handle is let go.
  const [objectPreview, setObjectPreview] = useState<{ ids: ReadonlySet<string>; working?: boolean; centre: { x: number; y: number }; scale: number; scaleX?: number; scaleY?: number; degrees: number } | null>(null);

  // Determine which stones to render
  const stones = useMemo(() => {
    const working = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones || [];
    // Parts kept with "Add to design" are drawn with the rest; they are changed from the parts list, not on the canvas.
    let kept = state.parts.length > 0 ? partsStones(state.parts) : [];
    if (objectPreview) {
      const moving = kept.filter((stone) => objectPreview.ids.has(String(stone.metadata?.partId)));
      const moved = new Map(transformAbout(moving, objectPreview.centre, objectPreview).map((stone) => [stone.id, stone]));
      kept = kept.map((stone) => moved.get(stone.id) ?? stone);
    }
    const shownWorking = objectPreview?.working ? transformAbout(working, objectPreview.centre, objectPreview) : working;
    const all = state.parts.length > 0 ? [...shownWorking, ...kept] : shownWorking;
    return state.designStoneColour ? applyDesignColour(all, state.designStoneColour) : all;
  }, [state.template, state.editableTemplate, state.parts, state.designStoneColour, objectPreview]);
  // Once any stone has a colour the canvas shows the colours, so the design reads like the real thing.
  const showStoneColours = useMemo(() => stones.some((stone) => stoneColourOf(stone) !== null), [stones]);
  // The preview (plan 1.1) shows the finished pressing: shiny stones, no grid, on the colour of the flock.
  const [contrast, setContrast] = useState(false);
  const preview = state.canvas.preview && !contrast;
  const realistic = !contrast && (state.canvas.realisticStones || preview);
  const gridShown = state.canvas.showGrid && !preview;
  // The colours in use, each drawn with its own gradient so a stone looks like a stone that catches the light.
  // In the preview a stone with no colour of its own is a clear crystal, as it will be, not the purple of the working view.
  const canvasColourOf = (stone: (typeof stones)[number]) => (preview && !showStoneColours ? CRYSTAL_HEX : getStoneCanvasColor(stone, showStoneColours));
  const gemColours = useMemo(() => (realistic ? [...new Set(stones.map((stone) => (preview && !showStoneColours ? CRYSTAL_HEX : getStoneCanvasColor(stone, showStoneColours)).toLowerCase()))] : []), [realistic, preview, stones, showStoneColours]);

  // Cut shapes (e.g. letter-stencil card frames) — not stored on the
  // editable snapshot, so fall back to the pre-edit template when editable.
  const cutShapes = useMemo(() => {
    if (state.editableTemplate.isEditable) {
      return state.editableTemplate.originalTemplate?.cutShapes ?? [];
    }
    return state.template?.cutShapes ?? [];
  }, [state.template, state.editableTemplate]);

  // The box round the picked object (a kept part, or the piece being made).
  const selectionBox = useMemo(() => {
    const id = state.selectedObjectId;
    if (!id) return null;
    if (id === 'working') {
      const own = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      return boundsOfStones(objectPreview?.working ? transformAbout(own, objectPreview.centre, objectPreview) : own);
    }
    const part = state.parts.find((candidate) => candidate.id === id);
    if (!part) return null;
    // A grouped part is picked with its group: one box round all of them.
    const members = new Set(groupMemberIds(state.parts, part.id));
    const own = partsStones(state.parts.filter((candidate) => members.has(candidate.id)));
    return boundsOfStones(objectPreview ? transformAbout(own, objectPreview.centre, objectPreview) : own);
  }, [state.selectedObjectId, state.parts, state.template, state.editableTemplate, objectPreview]);

  // A dashed box round each layer marked together (drag box, or Shift-click in Layers).
  const markedBoxes = useMemo(() => state.markedLayers.map((key) => boundsOfStones(partsStones(state.parts.filter((part) => (part.groupId ?? part.id) === key)))).filter((bounds): bounds is NonNullable<typeof bounds> => bounds !== null), [state.markedLayers, state.parts]);

  const selectedStones = useMemo(
    () => stones.filter((stone) => state.selectedStoneIds.has(stone.id)),
    [stones, state.selectedStoneIds],
  );

  const createStoneId = () => {
    nextStoneIdRef.current += 1;
    return `stone-${nextStoneIdRef.current}`;
  };

  const manualDrawSpacingMm = useMemo(
    () => getRecommendedCenterDistance(state.manualTool.addStoneSize),
    [state.manualTool.addStoneSize],
  );
  const manualAssistBrushRadiusMm = Math.max(state.manualTool.assistBrushSizeMm / 2, 1);

  const resolveManualPlacement = (
    rawX: number,
    rawY: number,
    extraStones: readonly EditableStone[] = [],
    snapOverride?: boolean,
  ) => {
    let x = rawX;
    let y = rawY;

    if (snapOverride ?? state.manualTool.snapToGrid) {
      x = snapToGrid(x, state.manualTool.gridSnapSize);
      y = snapToGrid(y, state.manualTool.gridSnapSize);
    }

    const profile = getStoneSizeProfile(state.manualTool.addStoneSize);
    const radius = profile.recommendedHoleDiameterMm / 2;
    const collision = wouldCollide(x, y, radius, [...stones, ...extraStones]);

    return {
      x,
      y,
      radius,
      collides: collision.collides,
      desiredX: x,
      desiredY: y,
    };
  };

  const resolveSmartManualPlacement = (rawX: number, rawY: number, extraStones: readonly EditableStone[] = []) => {
    const candidate = resolveManualPlacement(rawX, rawY, extraStones);
    if (!candidate.collides) {
      return { ...candidate, nudged: false };
    }

    const corrected = findNearestValidStonePosition(candidate.x, candidate.y, candidate.radius, [...stones, ...extraStones], {
      snapToGrid: state.manualTool.snapToGrid,
      gridSizeMm: state.manualTool.gridSnapSize,
      searchStepMm: Math.max(candidate.radius, 1),
      maxRadiusMm: Math.max(manualDrawSpacingMm * 2, candidate.radius * 8),
    });

    if (!corrected) {
      return { ...candidate, nudged: false };
    }

    return {
      x: corrected.x,
      y: corrected.y,
      radius: candidate.radius,
      collides: false,
      nudged: corrected.x !== candidate.x || corrected.y !== candidate.y,
      desiredX: candidate.x,
      desiredY: candidate.y,
    };
  };

  // Row/column lock: once the drag has moved far enough from its origin,
  // the stroke commits to whichever axis has the larger displacement, and
  // every later point is pinned to that axis so the row/column comes out
  // straight even if the pointer path wobbles.
  const ROW_LOCK_THRESHOLD_MM = Math.max(manualDrawSpacingMm / 3, 0.75);

  const resolveDrawPoint = (
    rawX: number,
    rawY: number,
    extraStones: readonly EditableStone[],
    mode: ManualDrawMode,
    lockedAxis: 'x' | 'y' | null,
    originX: number,
    originY: number,
  ) => {
    let x = rawX;
    let y = rawY;

    if (mode === 'row' && lockedAxis === 'x') {
      y = originY;
    } else if (mode === 'row' && lockedAxis === 'y') {
      x = originX;
    }

    if (mode === 'grid') {
      // Hard grid snap: a stone that would collide is skipped rather than
      // nudged off-grid, so placement stays exactly predictable.
      return { ...resolveManualPlacement(x, y, extraStones, true), nudged: false };
    }

    if (mode === 'row') {
      return { ...resolveManualPlacement(x, y, extraStones), nudged: false };
    }

    return resolveSmartManualPlacement(x, y, extraStones);
  };

  // Alignment-guide snap for the pen tool: nudges a freehand-mode point onto
  // an existing stone's x/y center or the workspace centerline when close,
  // and reports the dashed guide line(s) to draw. Only meaningful in
  // freehand mode — grid mode already snaps to a fixed lattice, and row
  // mode already locks to a straight line, so neither needs this.
  const stoneCellPitch = useMemo(
    () => (state.canvas.showStoneCells && stones.length >= 2 ? typicalPitch(stones.map((stone) => stone.center)) : null),
    [state.canvas.showStoneCells, stones],
  );
  const getPenAlignmentSnap = (x: number, y: number) => {
    const workspaceCenter = {
      x: workspaceBounds.x + workspaceBounds.width / 2,
      y: workspaceBounds.y + workspaceBounds.height / 2,
    };
    // With the stone squares on, the pen first snaps to a free place next to a stone (one spacing away, along the lattice of its neighbours).
    if (state.canvas.showStoneCells && stoneCellPitch) {
      const slot = snapToFreeSlot(stones.map((stone) => stone.center), { x, y }, stoneCellPitch);
      if (slot) return { x: slot.x, y: slot.y, guides: [] as SnapGuideLine[] };
    }
    return findSnapCandidates(x, y, stones.map((stone) => stone.center), workspaceCenter);
  };

  const collectStoneIdsNearPoints = (points: readonly { x: number; y: number }[], existingIds: Set<string>, brushRadiusMm: number) => {
    const nextIds = new Set(existingIds);
    for (const point of points) {
      for (const stone of stones) {
        const distance = Math.hypot(point.x - stone.center.x, point.y - stone.center.y);
        if (distance <= brushRadiusMm + stone.holeDiameterMm / 2) {
          nextIds.add(stone.id);
        }
      }
    }
    return nextIds;
  };

  // Calculate canvas viewBox based on stones.
  // Not wrapped in useMemo: the React Compiler's own auto-memoization pass
  // could not preserve a manual memo boundary here (bailed out of
  // optimizing the whole component as a result) — calculateCanvasWorkspaceBounds
  // is a cheap O(stones) bounding-box scan, so a plain call is fine either way.
  const workspaceBounds = calculateCanvasWorkspaceBounds(stones);
  // The SVG's real on-screen size. The view box is grown to this shape (see expandViewBoxToAspect) so it
  // fills the canvas on any screen, a tall phone included, and pointer positions convert to mm exactly.
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number } | null>(null);
  const baseViewBox = useMemo(
    () => calculateDisplayedCanvasViewBox(workspaceBounds, state.canvas.zoom, state.canvas.panX, state.canvas.panY),
    [workspaceBounds, state.canvas.zoom, state.canvas.panX, state.canvas.panY],
  );
  const viewBox = useMemo(
    () => (viewportSize ? expandViewBoxToAspect(baseViewBox, viewportSize.width / viewportSize.height) : baseViewBox),
    [baseViewBox, viewportSize],
  );

  // Handle size in mm for about 12 px on screen, whatever the zoom.
  const handleMm = viewportSize && viewportSize.width > 0 ? (12 * viewBox.width) / viewportSize.width : 3;
  const pickedPart = state.selectedObjectId && state.selectedObjectId !== 'working' ? state.parts.find((part) => part.id === state.selectedObjectId) : undefined;
  const pickedWorking = state.selectedObjectId === 'working' && (state.editableTemplate.isEditable ? state.editableTemplate.stones.length : state.template?.stones.length ?? 0) > 0;
  const canHandle = pickedWorking || (pickedPart !== undefined && pickedPart.hidden !== true && !groupMemberIds(state.parts, pickedPart.id).some((id) => state.parts.find((part) => part.id === id)?.locked));

  // A big design is drawn only where it can be seen (plus a margin), so zooming in on a few thousand stones stays smooth.
  // Selected stones are always kept, and the stones themselves are all still there: this only decides what is drawn.
  const drawnStones = useMemo(
    () => visibleStonesForView(stones, viewBox, state.selectedStoneIds),
    [stones, viewBox, state.selectedStoneIds],
  );

  // Ruler tick/label spacing adapts to zoom so labels never crowd together when zoomed out.
  const rulerLabelStepMm = useMemo(
    () => pickNiceRulerStep(viewBox.width / RULER_TARGET_LABEL_COUNT),
    [viewBox.width],
  );
  const rulerTickStepMm = useMemo(
    () => pickNiceRulerStep(rulerLabelStepMm / 5),
    [rulerLabelStepMm],
  );

  const selectionBounds = useMemo(() => {
    if (selectedStones.length < 2) return null;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const stone of selectedStones) {
      const radius = stone.holeDiameterMm / 2;
      minX = Math.min(minX, stone.center.x - radius);
      minY = Math.min(minY, stone.center.y - radius);
      maxX = Math.max(maxX, stone.center.x + radius);
      maxY = Math.max(maxY, stone.center.y + radius);
    }
    return {
      minX,
      minY,
      maxX,
      maxY,
      width: maxX - minX,
      height: maxY - minY,
    };
  }, [selectedStones]);

  // Handle zoom controls
  const handleZoomIn = () => {
    const zoom = Math.min(state.canvas.zoom * 1.2, MAX_CANVAS_ZOOM);
    dispatch({ type: 'UPDATE_CANVAS', updates: { zoom } });
    onManualViewChange?.({ zoom, panX: state.canvas.panX, panY: state.canvas.panY });
  };

  const handleZoomOut = () => {
    const zoom = Math.max(state.canvas.zoom / 1.2, MIN_CANVAS_ZOOM);
    dispatch({ type: 'UPDATE_CANVAS', updates: { zoom } });
    onManualViewChange?.({ zoom, panX: state.canvas.panX, panY: state.canvas.panY });
  };

  const handleZoomReset = () => {
    dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: 1, panX: 0, panY: 0 } });
    onManualViewChange?.({ zoom: 1, panX: 0, panY: 0 });
  };

  // Fits the actual design (not the padded default workspace) snugly into the
  // real, current pixel size of the canvas — distinct from "reset to 100%".
  const fitToScreen = useCallback(() => {
    if (stones.length === 0) {
      dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: 1, panX: 0, panY: 0 } });
      return;
    }

    const contentBounds = calculateCanvasWorkspaceBounds(stones, {
      paddingMm: FIT_TO_SCREEN_PADDING_MM,
      minWidthMm: 0,
      minHeightMm: 0,
    });

    const rect = viewportRef.current?.getBoundingClientRect();
    const fit = calculateFitViewTransform(
      workspaceBounds,
      contentBounds,
      { widthPx: rect?.width ?? 1, heightPx: rect?.height ?? 1 },
      { margin: FIT_TO_SCREEN_MARGIN, minZoom: 0.1, maxZoom: 100 },
    );

    dispatch({
      type: 'UPDATE_CANVAS',
      updates: {
        zoom: fit.zoom,
        panX: fit.panX,
        panY: fit.panY,
      },
    });
  }, [dispatch, stones, workspaceBounds]);

  const handleFitToScreen = () => {
    fitToScreen();
  };

  const fitToScreenRef = useRef(fitToScreen);

  useEffect(() => {
    fitToScreenRef.current = fitToScreen;
  }, [fitToScreen]);

  useEffect(() => {
    if (fitRequestId <= 0) return;
    fitToScreenRef.current();
  }, [fitRequestId]);

  const toggleGrid = () => {
    dispatch({ type: 'UPDATE_CANVAS', updates: { showGrid: !state.canvas.showGrid } });
  };

  // Kept fresh after every commit so the wheel handler (bound once per zoom
  // change) can read current viewBox/workspace bounds without needing to rebind.
  const viewBoxRef = useRef(viewBox);
  const workspaceBoundsRef = useRef(workspaceBounds);
  useEffect(() => {
    viewBoxRef.current = viewBox;
    workspaceBoundsRef.current = workspaceBounds;

    // What the pan limit works from: the stones' bounds (or the workspace when empty) and the current view.
    let content = workspaceBounds;
    if (stones.length > 0) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const stone of stones) {
        const radius = stone.holeDiameterMm / 2;
        minX = Math.min(minX, stone.center.x - radius);
        minY = Math.min(minY, stone.center.y - radius);
        maxX = Math.max(maxX, stone.center.x + radius);
        maxY = Math.max(maxY, stone.center.y + radius);
      }
      content = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }
    clampContextRef.current = {
      workspace: workspaceBounds,
      content,
      aspect: viewportSize ? viewportSize.width / viewportSize.height : null,
      zoom: state.canvas.zoom,
      panX: state.canvas.panX,
      panY: state.canvas.panY,
    };
  }, [viewBox, workspaceBounds, stones, viewportSize, state.canvas.zoom, state.canvas.panX, state.canvas.panY]);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      setViewportSize((previous) =>
        previous && Math.abs(previous.width - rect.width) < 0.5 && Math.abs(previous.height - rect.height) < 0.5
          ? previous
          : { width: rect.width, height: rect.height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Drops whatever one finger / the mouse had started (drag, draw, pan, box select) without applying it.
  const cancelInteractions = () => {
    const svg = svgRef.current;
    const pointerIds = [drawState?.pointerId, boxSelection?.pointerId].filter((id): id is number => id !== undefined);
    for (const id of pointerIds) {
      if (svg?.hasPointerCapture(id)) svg.releasePointerCapture(id);
    }
    setDrawState(null);
    setDragState(null);
    setPanState(null);
    setBoxSelection(null);
    setSnapGuides([]);
    setHoverPosition(null);
  };

  // Two fingers pinch-zoom and pan the view; one finger keeps working as the active tool.
  useTouchViewGestures(svgRef, {
    minZoom: MIN_CANVAS_ZOOM,
    maxZoom: MAX_CANVAS_ZOOM,
    getView: () => ({ zoom: state.canvas.zoom, viewBox: viewBoxRef.current }),
    onGestureStart: cancelInteractions,
    applyView: ({ zoom, viewBox: next }) => {
      const bounds = workspaceBoundsRef.current;
      const view = {
        zoom,
        panX: bounds.x + bounds.width / 2 - (next.x + next.width / 2),
        panY: bounds.y + bounds.height / 2 - (next.y + next.height / 2),
      };
      dispatch({ type: 'UPDATE_CANVAS', updates: view });
      onManualViewChange?.(view);
    },
  });

  // Get canvas transform for coordinate conversion
  const getCanvasTransform = (): CanvasTransform | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    
    const rect = svg.getBoundingClientRect();
    return {
      viewBoxX: viewBox.x,
      viewBoxY: viewBox.y,
      viewBoxWidth: viewBox.width,
      viewBoxHeight: viewBox.height,
      canvasWidth: rect.width,
      canvasHeight: rect.height,
    };
  };

  // Handle canvas mouse move (hover preview for manual tool)
  const handleMouseMove = (e: React.PointerEvent<SVGSVGElement>) => {
    // Pan mode
    if (panState) {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const dx = e.clientX - panState.startX;
      const dy = e.clientY - panState.startY;
      const mmPerPxX = viewBox.width / Math.max(rect.width, 1);
      const mmPerPxY = viewBox.height / Math.max(rect.height, 1);
      dispatch({ 
        type: 'UPDATE_CANVAS', 
        updates: { 
          panX: panState.startPanX + dx * mmPerPxX, 
          panY: panState.startPanY + dy * mmPerPxY,
        } 
      });
      onManualViewChange?.({
        zoom: state.canvas.zoom,
        panX: panState.startPanX + dx * mmPerPxX,
        panY: panState.startPanY + dy * mmPerPxY,
      });
      return;
    }

    if (drawState) {
      const svg = svgRef.current;
      const transform = getCanvasTransform();
      if (!svg || !transform) return;

      const rawPos = screenToMm(e.clientX, e.clientY, svg, transform);

      // Row/column lock commits to an axis the first time the drag moves far
      // enough from its origin; every point from then on stays pinned to it.
      let lockedAxis = drawState.lockedAxis;
      if (drawState.mode === 'row' && lockedAxis === null) {
        const dx = rawPos.x - drawState.originX;
        const dy = rawPos.y - drawState.originY;
        if (Math.hypot(dx, dy) >= ROW_LOCK_THRESHOLD_MM) {
          lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        }
      }

      const alignmentSnap = drawState.mode === 'freehand' ? getPenAlignmentSnap(rawPos.x, rawPos.y) : null;
      setSnapGuides(alignmentSnap?.guides ?? []);
      const currentPos = { x: alignmentSnap?.x ?? rawPos.x, y: alignmentSnap?.y ?? rawPos.y };

      const resolvedCurrent = resolveDrawPoint(
        currentPos.x,
        currentPos.y,
        drawState.pendingStones,
        drawState.mode,
        lockedAxis,
        drawState.originX,
        drawState.originY,
      );
      setHoverPosition({ x: resolvedCurrent.x, y: resolvedCurrent.y });
      setHoverSuggestedFrom(resolvedCurrent.nudged ? { x: resolvedCurrent.desiredX, y: resolvedCurrent.desiredY } : null);
      setHoverCollision(resolvedCurrent.collides);

      const sampledPoints = interpolateLinePointsAtSpacing(
        drawState.lastPlacedX,
        drawState.lastPlacedY,
        resolvedCurrent.x,
        resolvedCurrent.y,
        manualDrawSpacingMm,
      );

      if (sampledPoints.length === 0) {
        setDrawState({ ...drawState, lockedAxis });
        return;
      }

      let lastPlacedX = drawState.lastPlacedX;
      let lastPlacedY = drawState.lastPlacedY;
      const pendingStones = [...drawState.pendingStones];
      for (const point of sampledPoints) {
        const candidate = resolveDrawPoint(point.x, point.y, pendingStones, drawState.mode, lockedAxis, drawState.originX, drawState.originY);
        const duplicate = pendingStones.some((stone) => stone.center.x === candidate.x && stone.center.y === candidate.y);
        if (candidate.collides || duplicate) {
          continue;
        }
        pendingStones.push({
          id: createStoneId(),
          center: { x: candidate.x, y: candidate.y },
          holeDiameterMm: candidate.radius * 2,
          stoneSize: state.manualTool.addStoneSize,
        });
        lastPlacedX = candidate.x;
        lastPlacedY = candidate.y;
      }

      setDrawState({
        ...drawState,
        lastPlacedX,
        lastPlacedY,
        pendingStones,
        lockedAxis,
      });
      return;
    }

    if (eraseState) {
      const svg = svgRef.current;
      const transform = getCanvasTransform();
      if (!svg || !transform) return;

      const currentPos = screenToMm(e.clientX, e.clientY, svg, transform);
      const resolvedCurrent = resolveManualPlacement(currentPos.x, currentPos.y);
      setHoverPosition({ x: resolvedCurrent.x, y: resolvedCurrent.y });
      setHoverSuggestedFrom(null);
      setHoverCollision(false);

      const sampledPoints = [
        { x: resolvedCurrent.x, y: resolvedCurrent.y },
        ...interpolateLinePointsAtSpacing(
          eraseState.lastX,
          eraseState.lastY,
          resolvedCurrent.x,
          resolvedCurrent.y,
          Math.max(manualDrawSpacingMm / 2, 1),
        ),
      ];

      setEraseState({
        pointerId: eraseState.pointerId,
        lastX: resolvedCurrent.x,
        lastY: resolvedCurrent.y,
        pendingStoneIds: collectStoneIdsNearPoints(sampledPoints, eraseState.pendingStoneIds, manualAssistBrushRadiusMm),
      });
      return;
    }

    if (boxSelection) {
      const svg = svgRef.current;
      const transform = getCanvasTransform();
      if (!svg || !transform) return;

      const currentPos = screenToMm(e.clientX, e.clientY, svg, transform);
      setBoxSelection({
        ...boxSelection,
        currentMmX: currentPos.x,
        currentMmY: currentPos.y,
        hasExceededThreshold:
          boxSelection.hasExceededThreshold ||
          hasExceededBoxSelectionThreshold(
            e.clientX - boxSelection.startScreenX,
            e.clientY - boxSelection.startScreenY,
            BOX_SELECTION_DRAG_THRESHOLD_PX,
          ),
      });
      return;
    }
    
    if (state.activeTool === 'manual') {
      const svg = svgRef.current;
      const transform = getCanvasTransform();
      if (!svg || !transform) return;

      const pos = screenToMm(e.clientX, e.clientY, svg, transform);
      const showAlignmentSnap = state.manualTool.interactionMode === 'place' && state.manualTool.drawMode === 'freehand';
      const alignmentSnap = showAlignmentSnap ? getPenAlignmentSnap(pos.x, pos.y) : null;
      setSnapGuides(alignmentSnap?.guides ?? []);
      const snappedX = alignmentSnap?.x ?? pos.x;
      const snappedY = alignmentSnap?.y ?? pos.y;
      const resolved = state.manualTool.interactionMode === 'place'
        ? resolveDrawPoint(snappedX, snappedY, [], state.manualTool.drawMode, null, snappedX, snappedY)
        : resolveManualPlacement(pos.x, pos.y);

      setHoverPosition({ x: resolved.x, y: resolved.y });
      setHoverSuggestedFrom(state.manualTool.interactionMode === 'place' && 'nudged' in resolved && resolved.nudged ? { x: resolved.desiredX, y: resolved.desiredY } : null);
      setHoverCollision(state.manualTool.interactionMode === 'place' ? resolved.collides : false);
    } else if (state.activeTool === 'select' && dragState?.isDragging) {
      // Handle dragging - update drag state but don't dispatch until mouseUp
      const svg = svgRef.current;
      const transform = getCanvasTransform();
      if (!svg || !transform) return;

      const currentPos = screenToMm(e.clientX, e.clientY, svg, transform);
      let dx = currentPos.x - dragState.dragStartX;
      let dy = currentPos.y - dragState.dragStartY;
      let guides: SnapGuideLine[] = [];

      // Snap-to-neighbors only makes sense for a single stone, and would
      // fight with explicit grid snapping, so the two are mutually exclusive.
      if (state.selectedStoneIds.size === 1 && !state.manualTool.snapToGrid) {
        const [singleId] = Array.from(state.selectedStoneIds);
        const original = dragState.originalPositions.get(singleId);
        if (original) {
          const otherStones = stones
            .filter((stone) => stone.id !== singleId)
            .map((stone) => ({ x: stone.center.x, y: stone.center.y }));
          const workspaceCenter = {
            x: workspaceBounds.x + workspaceBounds.width / 2,
            y: workspaceBounds.y + workspaceBounds.height / 2,
          };
          // With the stone squares on, a dragged stone first snaps to a free place next to another stone.
          const slot = state.canvas.showStoneCells && stoneCellPitch
            ? snapToFreeSlot(otherStones, { x: original.x + dx, y: original.y + dy }, stoneCellPitch)
            : null;
          const snapped = slot
            ? { x: slot.x, y: slot.y, guides: [] as SnapGuideLine[] }
            : findSnapCandidates(original.x + dx, original.y + dy, otherStones, workspaceCenter);
          dx = snapped.x - original.x;
          dy = snapped.y - original.y;
          guides = snapped.guides;
        }
      }

      // Update drag state with current delta
      setDragState({
        ...dragState,
        currentDx: dx,
        currentDy: dy,
      });
      setSnapGuides(guides);
    } else {
      setHoverPosition(null);
      setHoverCollision(false);
    }
  };

  const handleMouseLeave = () => {
    if (boxSelection || drawState || eraseState) return;
    setSnapGuides([]);
    setHoverPosition(null);
    setHoverSuggestedFrom(null);
    setHoverCollision(false);
  };

  useEffect(() => {
    if (recentPlacedStoneIds.size === 0) return;
    const timeoutId = window.setTimeout(() => setRecentPlacedStoneIds(new Set()), 1600);
    return () => window.clearTimeout(timeoutId);
  }, [recentPlacedStoneIds]);

  // Handle canvas click
  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }

    // Don't handle clicks during pan
    if (panState) return;
    
    const svg = svgRef.current;
    const transform = getCanvasTransform();
    if (!svg || !transform) return;

    const clickPos = screenToMm(e.clientX, e.clientY, svg, transform);

    if (state.activeTool === 'manual') {
      if (state.manualTool.interactionMode === 'place') {
        const candidate = resolveSmartManualPlacement(clickPos.x, clickPos.y);
        if (candidate.collides) {
          onNotify?.('Placement blocked by collision.', 'warning');
        } else if (candidate.nudged) {
          onNotify?.('Stone snapped to the nearest safe position.', 'info');
        }
      }
    } else if (state.activeTool === 'select') {
      // Find stone near click
      const clickedStone = stones.find(stone => {
        const stoneX = stone.center.x;
        const stoneY = stone.center.y;
        return isPointNearStone(clickPos.x, clickPos.y, stoneX, stoneY, stone.holeDiameterMm / 2);
      });

      if (clickedStone) {
        // Convert to editable if needed
        if (!state.editableTemplate.isEditable) {
          dispatch({ type: 'CONVERT_TO_EDITABLE' });
        }

        // Toggle selection (with shift for multi-select)
        const newSelection = new Set(state.selectedStoneIds);
        if (e.shiftKey) {
          if (newSelection.has(clickedStone.id)) {
            newSelection.delete(clickedStone.id);
          } else {
            newSelection.add(clickedStone.id);
          }
        } else {
          newSelection.clear();
          newSelection.add(clickedStone.id);
        }
        
        dispatch({ type: 'SET_SELECTED_STONES', ids: newSelection });
      } else if (!e.shiftKey) {
        // Clicked empty space, clear selection
        dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() });
      }
    }
  };

  // Handle mouse down on stone (for dragging)
  // Dragging a kept part: it moves by the pointer's travel, rounded to 0.1 mm; one drag is one undo step.
  // The piece being made is an object too: a drag moves all of it (by its offset), as a kept part is moved.
  const startWorkingDrag = (e: React.PointerEvent<SVGCircleElement>) => {
    if (panning || e.button === 1 || e.button === 2) return;
    const svg = svgRef.current;
    const transform = getCanvasTransform();
    const workingNow = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
    if (!svg || !transform || workingNow.length === 0) return;
    e.stopPropagation();
    dispatch({ type: 'SET_SELECTED_OBJECT', id: 'working' });
    dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() });
    dispatch({ type: 'END_PARTS_STEP' });
    const start = screenToMm(e.clientX, e.clientY, svg, transform);
    const { x: offsetX, y: offsetY } = state.workingOffset;
    const ownBounds = boundsOfStones(workingNow);
    const otherBounds = state.parts.map((candidate) => boundsOfStones(partsStones([candidate]))).filter((bounds): bounds is NonNullable<typeof bounds> => bounds !== null);
    const move = (event: PointerEvent) => {
      const current = getCanvasTransform();
      if (!current) return;
      const point = screenToMm(event.clientX, event.clientY, svg, current);
      let nextX = offsetX + point.x - start.x;
      let nextY = offsetY + point.y - start.y;
      if (!event.altKey && ownBounds) {
        const moved = { minX: ownBounds.minX + nextX - offsetX, maxX: ownBounds.maxX + nextX - offsetX, minY: ownBounds.minY + nextY - offsetY, maxY: ownBounds.maxY + nextY - offsetY };
        const snap = snapOffset(moved, otherBounds, PART_SNAP_MM);
        nextX += snap.x;
        nextY += snap.y;
      }
      dispatch({ type: 'MOVE_WORKING', x: Math.round(nextX * 10) / 10, y: Math.round(nextY * 10) / 10, key: 'move-working' });
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      dispatch({ type: 'END_PARTS_STEP' });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  /** Drag a corner to scale the picked object (about its middle) or the round handle to turn it; Alt turns freely instead of in 15° steps. */
  const startHandleDrag = (e: React.PointerEvent<SVGElement>, kind: 'scale' | 'rotate' | 'left' | 'right' | 'top' | 'bottom') => {
    if (e.button !== 0 || (!pickedPart && !pickedWorking)) return;
    const svg = svgRef.current;
    const transform = getCanvasTransform();
    if (!svg || !transform) return;
    e.stopPropagation();
    e.preventDefault();
    const ids = new Set(pickedPart ? groupMemberIds(state.parts, pickedPart.id) : []);
    const own = pickedPart ? partsStones(state.parts.filter((part) => ids.has(part.id))) : state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
    const bounds = boundsOfStones(own);
    if (!bounds) return;
    const centre = { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 };
    const start = screenToMm(e.clientX, e.clientY, svg, transform);
    const startDistance = Math.hypot(start.x - centre.x, start.y - centre.y) || 1;
    const startAngle = Math.atan2(start.y - centre.y, start.x - centre.x);
    const floor = minScaleFactor(own, getMinimumEdgeSpacingMm());
    // A side handle stretches that direction only, from the opposite side.
    const edge = kind === 'left' || kind === 'right' || kind === 'top' || kind === 'bottom' ? kind : null;
    const anchor = edge === 'right' ? { x: bounds.minX, y: centre.y } : edge === 'left' ? { x: bounds.maxX, y: centre.y } : edge === 'bottom' ? { x: centre.x, y: bounds.minY } : { x: centre.x, y: bounds.maxY };
    let latest: { scale: number; scaleX?: number; scaleY?: number; degrees: number } = { scale: 1, degrees: 0 };
    const move = (event: PointerEvent) => {
      const current = getCanvasTransform();
      if (!current) return;
      const point = screenToMm(event.clientX, event.clientY, svg, current);
      if (edge) {
        const horizontal = edge === 'left' || edge === 'right';
        const along = horizontal ? (point.x - anchor.x) / (start.x - anchor.x || 1) : (point.y - anchor.y) / (start.y - anchor.y || 1);
        const factor = Math.min(MAX_OBJECT_SCALE, Math.max(MIN_OBJECT_SCALE, along));
        latest = horizontal ? { scale: 1, scaleX: factor, degrees: 0 } : { scale: 1, scaleY: factor, degrees: 0 };
      } else if (kind === 'scale') {
        const factor = Math.hypot(point.x - centre.x, point.y - centre.y) / startDistance;
        latest = { scale: Math.min(MAX_OBJECT_SCALE, Math.max(floor, factor)), degrees: 0 };
      } else {
        let degrees = ((Math.atan2(point.y - centre.y, point.x - centre.x) - startAngle) * 180) / Math.PI;
        if (!event.altKey) degrees = Math.round(degrees / 15) * 15;
        latest = { scale: 1, degrees };
      }
      setObjectPreview({ ids, working: !pickedPart, centre: edge ? anchor : centre, ...latest });
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setObjectPreview(null);
      if (latest.scale === 1 && latest.scaleX === undefined && latest.scaleY === undefined && latest.degrees % 360 === 0) return;
      const about = edge ? anchor : undefined;
      // The piece being made is kept as a part first (the tool carries on below it), then it is resized or turned: one Undo step.
      if (!pickedPart) dispatch({ type: 'KEEP_WORKING', name: suggestName(state), ...latest, about });
      else dispatch({ type: 'TRANSFORM_OBJECT', id: pickedPart.id, ...latest, about });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const startPartDrag = (e: React.PointerEvent<SVGCircleElement>, partId: string) => {
    if (panning || e.button === 1 || e.button === 2) return;
    const svg = svgRef.current;
    const transform = getCanvasTransform();
    const part = state.parts.find((candidate) => candidate.id === partId);
    if (!svg || !transform || !part) return;
    e.stopPropagation();
    // Dragging one of several layers marked together moves them all by the same distance, as one Undo step.
    if (state.markedLayers.length > 1 && state.markedLayers.includes(part.groupId ?? part.id)) {
      const moving = state.parts.filter((candidate) => state.markedLayers.includes(candidate.groupId ?? candidate.id));
      const movingIds = moving.map((candidate) => candidate.id);
      const movingSet = new Set(movingIds);
      dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() });
      const origin = screenToMm(e.clientX, e.clientY, svg, transform);
      const ownBounds = boundsOfStones(partsStones(moving));
      const workingNow = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      const otherBounds = [
        boundsOfStones(workingNow),
        ...state.parts.filter((candidate) => !movingSet.has(candidate.id)).map((candidate) => boundsOfStones(partsStones([candidate]))),
      ].filter((bounds): bounds is NonNullable<typeof bounds> => bounds !== null);
      let applied = { x: 0, y: 0 };
      dispatch({ type: 'END_PARTS_STEP' });
      const moveSet = (event: PointerEvent) => {
        const current = getCanvasTransform();
        if (!current) return;
        const point = screenToMm(event.clientX, event.clientY, svg, current);
        let nextX = point.x - origin.x;
        let nextY = point.y - origin.y;
        if (!event.altKey && ownBounds) {
          const moved = { minX: ownBounds.minX + nextX, maxX: ownBounds.maxX + nextX, minY: ownBounds.minY + nextY, maxY: ownBounds.maxY + nextY };
          const snap = snapOffset(moved, otherBounds, PART_SNAP_MM);
          nextX += snap.x;
          nextY += snap.y;
        }
        nextX = Math.round(nextX * 10) / 10;
        nextY = Math.round(nextY * 10) / 10;
        dispatch({ type: 'MOVE_PARTS', ids: movingIds, dx: nextX - applied.x, dy: nextY - applied.y, key: 'move-marked' });
        applied = { x: nextX, y: nextY };
      };
      const endSet = () => {
        window.removeEventListener('pointermove', moveSet);
        window.removeEventListener('pointerup', endSet);
        window.removeEventListener('pointercancel', endSet);
        dispatch({ type: 'END_PARTS_STEP' });
      };
      window.addEventListener('pointermove', moveSet);
      window.addEventListener('pointerup', endSet);
      window.addEventListener('pointercancel', endSet);
      return;
    }
    dispatch({ type: 'SET_SELECTED_OBJECT', id: partId });
    dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() });
    const start = screenToMm(e.clientX, e.clientY, svg, transform);
    const { offsetX, offsetY } = part;
    // Where the part is now and where everything else is, to snap against while dragging.
    const ownBounds = boundsOfStones(partsStones([part]));
    const workingNow = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
    const otherBounds = [
      boundsOfStones(workingNow),
      ...state.parts.filter((candidate) => candidate.id !== partId).map((candidate) => boundsOfStones(partsStones([candidate]))),
    ].filter((bounds): bounds is NonNullable<typeof bounds> => bounds !== null);
    dispatch({ type: 'END_PARTS_STEP' });
    const move = (event: PointerEvent) => {
      const current = getCanvasTransform();
      if (!current) return;
      const point = screenToMm(event.clientX, event.clientY, svg, current);
      let nextX = offsetX + point.x - start.x;
      let nextY = offsetY + point.y - start.y;
      // The part clicks into line with the edges and middles of the other pieces when it comes within 2 mm; hold Alt to move freely.
      if (!event.altKey && ownBounds) {
        const moved = { minX: ownBounds.minX + nextX - offsetX, maxX: ownBounds.maxX + nextX - offsetX, minY: ownBounds.minY + nextY - offsetY, maxY: ownBounds.maxY + nextY - offsetY };
        const snap = snapOffset(moved, otherBounds, PART_SNAP_MM);
        nextX += snap.x;
        nextY += snap.y;
      }
      dispatch({
        type: 'UPDATE_PART',
        id: partId,
        updates: { offsetX: Math.round(nextX * 10) / 10, offsetY: Math.round(nextY * 10) / 10 },
      });
    };
    const end = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      dispatch({ type: 'END_PARTS_STEP' });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  };

  const handleStoneMouseDown = (e: React.PointerEvent<SVGCircleElement>, stoneId: string) => {
    // Don't handle if panning
    if (panning || e.button === 1) return;
    
    if (state.activeTool !== 'select') return;
    if (!state.editableTemplate.isEditable) {
      dispatch({ type: 'CONVERT_TO_EDITABLE' });
      return;
    }

    e.stopPropagation();

    // If clicking on an unselected stone, select it
    if (!state.selectedStoneIds.has(stoneId)) {
      const newSelection = e.shiftKey ? new Set(state.selectedStoneIds) : new Set<string>();
      newSelection.add(stoneId);
      dispatch({ type: 'SET_SELECTED_STONES', ids: newSelection });
    }

    // Start drag
    const svg = svgRef.current;
    const transform = getCanvasTransform();
    if (!svg || !transform) return;

    const startPos = screenToMm(e.clientX, e.clientY, svg, transform);
    
    const originalPositions = new Map<string, { x: number; y: number }>();
    for (const id of state.selectedStoneIds) {
      const stone = stones.find(s => s.id === id);
      if (stone) {
        originalPositions.set(id, { x: stone.center.x, y: stone.center.y });
      }
    }

    setDragState({
      isDragging: true,
      dragStartX: startPos.x,
      dragStartY: startPos.y,
      originalPositions,
    });
  };

  const handleMouseUp = () => {
    if (drawState) {
      if (svgRef.current?.hasPointerCapture(drawState.pointerId)) {
        svgRef.current.releasePointerCapture(drawState.pointerId);
      }
      if (drawState.pendingStones.length > 0) {
        if (!state.editableTemplate.isEditable) {
          dispatch({ type: 'CONVERT_TO_EDITABLE' });
        }
        dispatch({ type: 'ADD_STONES', stones: drawState.pendingStones });
        const newIds = new Set(drawState.pendingStones.map((stone) => stone.id));
        dispatch({ type: 'SET_SELECTED_STONES', ids: newIds });
        setRecentPlacedStoneIds(newIds);
        onNotify?.(
          drawState.pendingStones.length === 1
            ? 'Stone added.'
            : `${drawState.pendingStones.length} stones drawn.`,
          'success',
        );
      }
      suppressNextClickRef.current = true;
      setDrawState(null);
      setHoverPosition(null);
      setHoverSuggestedFrom(null);
      setHoverCollision(false);
      setSnapGuides([]);
      return;
    }

    if (eraseState) {
      if (svgRef.current?.hasPointerCapture(eraseState.pointerId)) {
        svgRef.current.releasePointerCapture(eraseState.pointerId);
      }
      const pendingStoneIds = [...eraseState.pendingStoneIds];
      if (pendingStoneIds.length > 0) {
        if (!state.editableTemplate.isEditable) {
          dispatch({ type: 'CONVERT_TO_EDITABLE' });
        }
        dispatch({ type: 'DELETE_STONES', stoneIds: pendingStoneIds });
        onNotify?.(
          pendingStoneIds.length === 1 ? 'Stone erased.' : `${pendingStoneIds.length} stones erased.`,
          'success',
        );
      }
      suppressNextClickRef.current = true;
      setEraseState(null);
      setHoverPosition(null);
      setHoverSuggestedFrom(null);
      setHoverCollision(false);
      return;
    }

    if (boxSelection) {
      if (boxSelection.hasExceededThreshold) {
        // Kept parts the box wholly encloses are marked as objects (Shift adds to or takes from the marked ones); stones of the piece being made are picked as before.
        const box = createSelectionBoxMm({ x: boxSelection.startMmX, y: boxSelection.startMmY }, { x: boxSelection.currentMmX, y: boxSelection.currentMmY });
        const enclosed = new Set<string>();
        for (const part of state.parts) {
          if (part.hidden === true) continue;
          const bounds = boundsOfStones(partsStones([part]));
          if (bounds && bounds.minX >= box.left && bounds.maxX <= box.right && bounds.minY >= box.top && bounds.maxY <= box.bottom) enclosed.add(part.groupId ?? part.id);
        }
        // A group counts only when the box takes in all of it.
        const wholeKeys = [...enclosed].filter((key) => state.parts.filter((part) => (part.groupId ?? part.id) === key && part.hidden !== true).every((part) => {
          const bounds = boundsOfStones(partsStones([part]));
          return bounds !== null && bounds.minX >= box.left && bounds.maxX <= box.right && bounds.minY >= box.top && bounds.maxY <= box.bottom;
        }));
        const pickedKey = state.parts.find((part) => part.id === state.selectedObjectId);
        const before = new Set(state.markedLayers);
        if (pickedKey) before.add(pickedKey.groupId ?? pickedKey.id);
        let keys = wholeKeys;
        if (boxSelection.shiftKey) {
          const toggled = new Set(before);
          for (const key of wholeKeys) { if (toggled.has(key)) toggled.delete(key); else toggled.add(key); }
          keys = [...toggled];
        }
        if (keys.length === 1) {
          dispatch({ type: 'SET_SELECTED_OBJECT', id: state.parts.find((part) => (part.groupId ?? part.id) === keys[0])!.id });
        } else {
          dispatch({ type: 'SET_SELECTED_OBJECT', id: null });
          dispatch({ type: 'SET_MARKED_LAYERS', keys });
        }
        dispatch({
          type: 'SET_SELECTED_STONES',
          ids: applyBoxSelection(
            stones.filter((stone) => stone.metadata?.partId === undefined),
            { x: boxSelection.startMmX, y: boxSelection.startMmY },
            { x: boxSelection.currentMmX, y: boxSelection.currentMmY },
            state.selectedStoneIds,
            boxSelection.shiftKey,
          ),
        });
        suppressNextClickRef.current = true;
      }

      if (svgRef.current?.hasPointerCapture(boxSelection.pointerId)) {
        svgRef.current.releasePointerCapture(boxSelection.pointerId);
      }
      setBoxSelection(null);
      return;
    }

    // If we were dragging, dispatch final move
    if (dragState?.isDragging && dragState.currentDx !== undefined && dragState.currentDy !== undefined) {
      const dx = dragState.currentDx;
      const dy = dragState.currentDy;
      
      const moves = Array.from(state.selectedStoneIds).map(id => {
        const original = dragState.originalPositions.get(id);
        if (!original) return null;
        
        let newX = original.x + dx;
        let newY = original.y + dy;
        
        // Apply snapping if enabled
        if (state.manualTool.snapToGrid) {
          newX = snapToGrid(newX, state.manualTool.gridSnapSize);
          newY = snapToGrid(newY, state.manualTool.gridSnapSize);
        }
        
        return { id, toX: newX, toY: newY };
      }).filter((m): m is { id: string; toX: number; toY: number } => m !== null);

      if (moves.length > 0) {
        dispatch({ type: 'MOVE_STONES', moves });
      }
    }
    
    setDragState(null);
    setPanState(null);
    setSnapGuides([]);
  };

  // Handle mouse down on SVG (for pan)
  const handleSvgMouseDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Space + left click or middle mouse button = pan
    if (panning || e.button === 1) {
      e.preventDefault();
      setPanState({
        isPanning: true,
        startX: e.clientX,
        startY: e.clientY,
        startPanX: state.canvas.panX,
        startPanY: state.canvas.panY,
      });
      return;
    }

    const svg = svgRef.current;
    const transform = getCanvasTransform();
    if (!svg || !transform) return;

    const startPos = screenToMm(e.clientX, e.clientY, svg, transform);

    if (state.activeTool === 'manual' && e.button === 0) {
      const drawMode = state.manualTool.drawMode;
      const candidate = state.manualTool.interactionMode === 'erase'
        ? resolveManualPlacement(startPos.x, startPos.y)
        : resolveDrawPoint(startPos.x, startPos.y, [], drawMode, null, startPos.x, startPos.y);
      svg.setPointerCapture(e.pointerId);

      if (state.manualTool.interactionMode === 'erase') {
        setEraseState({
          pointerId: e.pointerId,
          lastX: candidate.x,
          lastY: candidate.y,
          pendingStoneIds: collectStoneIdsNearPoints([{ x: candidate.x, y: candidate.y }], new Set<string>(), manualAssistBrushRadiusMm),
        });
        setHoverPosition({ x: candidate.x, y: candidate.y });
        setHoverCollision(false);
      } else {
        const pendingStones: EditableStone[] = candidate.collides
          ? []
          : [{
              id: createStoneId(),
              center: { x: candidate.x, y: candidate.y },
              holeDiameterMm: candidate.radius * 2,
              stoneSize: state.manualTool.addStoneSize,
            }];

        setDrawState({
          pointerId: e.pointerId,
          lastPlacedX: candidate.x,
          lastPlacedY: candidate.y,
          pendingStones,
          mode: drawMode,
          originX: candidate.x,
          originY: candidate.y,
          lockedAxis: null,
        });
        setHoverPosition({ x: candidate.x, y: candidate.y });
        setHoverCollision(candidate.collides);
      }
      suppressNextClickRef.current = true;
      return;
    }

    const clickedStone = stones.find((stone) =>
      isPointNearStone(startPos.x, startPos.y, stone.center.x, stone.center.y, stone.holeDiameterMm / 2),
    );
    if (!clickedStone && e.button === 0 && !panning && state.selectedObjectId !== null) dispatch({ type: 'SET_SELECTED_OBJECT', id: null });

    if (!shouldStartBoxSelection({
      activeTool: state.activeTool,
      button: e.button,
      spacePressed: panning,
      clickedStone: Boolean(clickedStone),
      draggingStone: Boolean(dragState?.isDragging),
    })) {
      return;
    }

    svg.setPointerCapture(e.pointerId);
    setBoxSelection({
      pointerId: e.pointerId,
      startScreenX: e.clientX,
      startScreenY: e.clientY,
      startMmX: startPos.x,
      startMmY: startPos.y,
      currentMmX: startPos.x,
      currentMmY: startPos.y,
      shiftKey: e.shiftKey,
      hasExceededThreshold: false,
    });
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || isModalOpen() || isIgnoredKeyboardTarget(e.target)) return;
      
      // Arrow keys: nudge the selected stones (Shift = 5 mm, Alt = 0.1 mm). A move into another stone is refused, as a drag is.
      if (isNudgeKey(e.key) && state.selectedStoneIds.size > 0 && state.editableTemplate.isEditable && !e.metaKey && !e.ctrlKey) {
        const moves = nudgeMoves(state.editableTemplate.stones, state.selectedStoneIds, e.key, { shift: e.shiftKey, alt: e.altKey });
        if (moves) {
          e.preventDefault();
          dispatch({ type: 'MOVE_STONES', moves });
          return;
        }
      }

      // The layers marked together, with the picked one (which counts as marked).
      const markedKeySet = new Set(state.markedLayers);
      const pickedForMarks = state.parts.find((part) => part.id === state.selectedObjectId);
      if (pickedForMarks) markedKeySet.add(pickedForMarks.groupId ?? pickedForMarks.id);
      const markedPartIds = state.markedLayers.length > 0 ? state.parts.filter((part) => markedKeySet.has(part.groupId ?? part.id)).map((part) => part.id) : [];

      // Arrow keys with layers marked together: they all move by the same step (one Undo step each press); a locked one keeps the lot still.
      if (isNudgeKey(e.key) && state.selectedStoneIds.size === 0 && markedPartIds.length > 0 && !e.metaKey && !e.ctrlKey) {
        const step = nudgeStep({ shift: e.shiftKey, alt: e.altKey });
        e.preventDefault();
        // A tap is a step of its own; holding the key down (repeats) is one step, however far it goes.
        if (!e.repeat) dispatch({ type: 'END_PARTS_STEP' });
        dispatch({ type: 'MOVE_PARTS', ids: markedPartIds, dx: e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, dy: e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0, key: 'nudge' });
        return;
      }

      // Arrow keys with no stones picked: nudge the picked object (a group moves together), the same steps. A locked one stays.
      if (isNudgeKey(e.key) && state.selectedStoneIds.size === 0 && state.selectedObjectId !== null && !e.metaKey && !e.ctrlKey) {
        const step = nudgeStep({ shift: e.shiftKey, alt: e.altKey });
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const round = (value: number) => Math.round(value * 1e4) / 1e4;
        if (state.selectedObjectId === 'working') {
          e.preventDefault();
          if (!e.repeat) dispatch({ type: 'END_PARTS_STEP' });
          dispatch({ type: 'MOVE_WORKING', x: round(state.workingOffset.x + dx), y: round(state.workingOffset.y + dy), key: 'nudge' });
        } else {
          const picked = state.parts.find((part) => part.id === state.selectedObjectId);
          if (picked) {
            e.preventDefault();
            const moving = picked.groupId ? state.parts.filter((part) => part.groupId === picked.groupId) : [picked];
            if (!moving.some((part) => part.locked)) {
              if (!e.repeat) dispatch({ type: 'END_PARTS_STEP' });
              dispatch({ type: 'MOVE_PARTS', ids: [picked.id], dx, dy, key: 'nudge' });
            }
          }
        }
        return;
      }

      // Delete/Backspace: delete selected stones
      if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedStoneIds.size > 0) {
        e.preventDefault();
        dispatch({ type: 'DELETE_STONES', stoneIds: Array.from(state.selectedStoneIds) });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && markedPartIds.length > 0) {
        // Delete takes away every layer marked together, as one Undo step.
        e.preventDefault();
        dispatch({ type: 'REMOVE_PARTS', ids: markedPartIds });
        dispatch({ type: 'SET_SELECTED_OBJECT', id: null });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedObjectId !== null) {
        e.preventDefault();
        const id = state.selectedObjectId;
        dispatch(id === 'working' ? { type: 'DELETE_WORKING' } : { type: 'REMOVE_PART', id });
      }

      // Escape: cancel box selection before clearing selection
      if (e.key === 'Escape' && boxSelection) {
        e.preventDefault();
        if (svgRef.current?.hasPointerCapture(boxSelection.pointerId)) {
          svgRef.current.releasePointerCapture(boxSelection.pointerId);
        }
        setBoxSelection(null);
        return;
      }

      // Escape: clear selection
      if (e.key === 'Escape' && state.selectedStoneIds.size > 0) {
        e.preventDefault();
        dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() });
      }
      
      // Escape with layers marked: let go of them.
      if (e.key === 'Escape' && state.selectedStoneIds.size === 0 && state.markedLayers.length > 0) {
        e.preventDefault();
        dispatch({ type: 'SET_MARKED_LAYERS', keys: [] });
      }

      // Escape with no stones picked: let go of the picked object.
      if (e.key === 'Escape' && state.selectedStoneIds.size === 0 && state.selectedObjectId !== null) {
        e.preventDefault();
        dispatch({ type: 'SET_SELECTED_OBJECT', id: null });
      }

      // Cmd/Ctrl+D: duplicate
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && state.selectedStoneIds.size > 0) {
        e.preventDefault();
        dispatch({ type: 'DUPLICATE_STONES', stoneIds: Array.from(state.selectedStoneIds) });
      }
      
      // Cmd/Ctrl+C: copy
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'c' && state.selectedStoneIds.size > 0) {
        e.preventDefault();
        dispatch({ type: 'COPY_STONES', stoneIds: Array.from(state.selectedStoneIds) });
      }

      // Cmd/Ctrl+A: select all editable stones. Always suppress the browser's
      // native "select all page text" here, even when there's nothing
      // editable to select yet.
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        if (state.editableTemplate.isEditable) {
          dispatch({ type: 'SET_SELECTED_STONES', ids: new Set(state.editableTemplate.stones.map((stone) => stone.id)) });
        }
      }
      
      // Cmd/Ctrl+V: paste
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        dispatch({ type: 'PASTE_STONES' });
      }
      
      // Cmd/Ctrl+Z: undo
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        dispatch({ type: 'UNDO_ANY' });
      }
      
      // Cmd/Ctrl+Shift+Z or Cmd/Ctrl+Y: redo
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && e.shiftKey) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        dispatch({ type: 'REDO_ANY' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [boxSelection, state.selectedStoneIds, state.selectedObjectId, state.markedLayers, state.parts, state.workingOffset.x, state.workingOffset.y, state.template, state.editableTemplate.isEditable, state.editableTemplate.stones, dispatch]);

  // Mouse wheel zoom
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();

      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const currentViewBox = viewBoxRef.current;
      const bounds = workspaceBoundsRef.current;

      // Trackpad pinch (or Ctrl/Cmd + wheel) zooms, keeping the mm point under
      // the cursor fixed. A plain two-finger scroll pans instead — matching
      // standard design-tool behavior (Figma, Google Maps, etc).
      if (e.ctrlKey || e.metaKey) {
        const delta = e.deltaY > 0 ? 0.9 : 1.1; // zoom in/out
        const newZoom = Math.min(Math.max(state.canvas.zoom * delta, MIN_CANVAS_ZOOM), MAX_CANVAS_ZOOM);
        if (newZoom === state.canvas.zoom) return;

        const fractionX = (e.clientX - rect.left) / rect.width;
        const fractionY = (e.clientY - rect.top) / rect.height;
        const cursorMmX = currentViewBox.x + fractionX * currentViewBox.width;
        const cursorMmY = currentViewBox.y + fractionY * currentViewBox.height;

        // The shown box scales with 1/zoom (it is the workspace grown to the canvas shape).
        const nextWidth = currentViewBox.width * (state.canvas.zoom / newZoom);
        const nextHeight = currentViewBox.height * (state.canvas.zoom / newZoom);
        const nextCenterX = cursorMmX - fractionX * nextWidth + nextWidth / 2;
        const nextCenterY = cursorMmY - fractionY * nextHeight + nextHeight / 2;

        dispatch({
          type: 'UPDATE_CANVAS',
          updates: {
            zoom: newZoom,
            panX: bounds.x + bounds.width / 2 - nextCenterX,
            panY: bounds.y + bounds.height / 2 - nextCenterY,
          },
        });
        onManualViewChange?.({
          zoom: newZoom,
          panX: bounds.x + bounds.width / 2 - nextCenterX,
          panY: bounds.y + bounds.height / 2 - nextCenterY,
        });
        return;
      }

      const mmPerPxX = currentViewBox.width / rect.width;
      const mmPerPxY = currentViewBox.height / rect.height;
      const currentCenterX = currentViewBox.x + currentViewBox.width / 2;
      const currentCenterY = currentViewBox.y + currentViewBox.height / 2;
      const currentPanX = bounds.x + bounds.width / 2 - currentCenterX;
      const currentPanY = bounds.y + bounds.height / 2 - currentCenterY;

      dispatch({
        type: 'UPDATE_CANVAS',
        updates: {
          panX: currentPanX - e.deltaX * mmPerPxX,
          panY: currentPanY - e.deltaY * mmPerPxY,
        },
      });
      onManualViewChange?.({
        zoom: state.canvas.zoom,
        panX: currentPanX - e.deltaX * mmPerPxX,
        panY: currentPanY - e.deltaY * mmPerPxY,
      });
    };

    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [state.canvas.zoom, dispatch, onManualViewChange]);

  // Space key pan state
  const [spacePressed, setSpacePressed] = useState(false);
  // The hand button: one finger (or the mouse) pans, for touch screens where Space and the middle button do not exist.
  const [panMode, setPanMode] = useState(false);
  const panning = spacePressed || panMode;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' && !spacePressed) {
        // Space also activates a focused button/link/summary; never swallow it there.
        if (!isIgnoredKeyboardTarget(e.target) && !isActivatableControl(e.target)) {
          e.preventDefault();
          setSpacePressed(true);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') {
        setSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [spacePressed]);

  const hasCanvasContent = stones.length > 0 || cutShapes.length > 0;

  return (
    <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden bg-[var(--studio-surface)]">
      {state.activeTool !== 'manual' && !state.selectedStoneIds.size && <div className="pointer-events-none absolute bottom-2 left-2 z-10 max-w-[min(360px,calc(100%-2rem))] rounded-md max-lg:hidden border border-[var(--studio-border)] bg-[var(--studio-well)]/90 px-3 py-2 shadow-md backdrop-blur-sm">
        <div className="text-xs font-medium uppercase tracking-[0.18em] text-[var(--studio-ink-subtle)]">{t('Canvas')}</div>
        <div className="mt-1 text-xs text-[var(--studio-ink-muted)]">
          {hasCanvasContent ? `${t('{n} stones', { n: stones.length })} · ${state.canvas.showGrid ? t('grid on') : t('grid off')}` : t('Pick a source or draw directly to start')}
        </div>
      </div>}

      <CanvasToolbar
        contrast={contrast}
        onContrast={() => setContrast(value => !value)}
        onActualSize={ratio => {
          const rect = viewportRef.current?.getBoundingClientRect();
          if (!rect) return;
          const base = Math.min(rect.width / workspaceBounds.width, rect.height / workspaceBounds.height);
          const zoom = Math.min(MAX_CANVAS_ZOOM, Math.max(MIN_CANVAS_ZOOM, ratio / base));
          const view = { zoom, panX: state.canvas.panX, panY: state.canvas.panY };
          dispatch({ type: 'UPDATE_CANVAS', updates: view });
          onManualViewChange(view);
        }}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onZoomReset={handleZoomReset}
        onFitToScreen={handleFitToScreen}
        panMode={panMode}
        onTogglePanMode={() => setPanMode((on) => !on)}
        realisticStones={state.canvas.realisticStones}
        onToggleRealisticStones={() => dispatch({ type: 'UPDATE_CANVAS', updates: { realisticStones: !state.canvas.realisticStones } })}
        showGrid={state.canvas.showGrid}
        onToggleGrid={toggleGrid}
        showRulers={state.canvas.showRulers}
        onToggleRulers={() => dispatch({ type: 'UPDATE_CANVAS', updates: { showRulers: !state.canvas.showRulers } })}
        showStoneCells={state.canvas.showStoneCells}
        onToggleStoneCells={() => dispatch({ type: 'UPDATE_CANVAS', updates: { showStoneCells: !state.canvas.showStoneCells } })}
        preview={preview}
        onTogglePreview={() => { setContrast(false); dispatch({ type: 'UPDATE_CANVAS', updates: { preview: !preview } }); }}
      />
      {preview && <PreviewFlockPicker value={state.canvas.flockColour} onChange={(flockColour) => dispatch({ type: 'UPDATE_CANVAS', updates: { flockColour } })} />}

      {/* SVG Canvas */}
      <div className="h-full w-full p-1 max-lg:pt-14 lg:pr-14">
        <div
          className="grid h-full w-full overflow-hidden rounded-lg border border-[var(--studio-border-strong)] bg-[var(--studio-bg)] shadow-2xl shadow-black/30"
          style={{
            gridTemplateColumns: state.canvas.showRulers ? `${RULER_BAND_PX}px 1fr` : '1fr',
            gridTemplateRows: state.canvas.showRulers ? `${RULER_BAND_PX}px 1fr` : '1fr',
          }}
        >
          {state.canvas.showRulers && <CanvasRulers viewBox={viewBox} tickStepMm={rulerTickStepMm} labelStepMm={rulerLabelStepMm} />}

          <div
            ref={viewportRef}
            className="relative h-full w-full"
            style={{ gridColumn: state.canvas.showRulers ? 2 : 1, gridRow: state.canvas.showRulers ? 2 : 1 }}
          >
            <svg
              ref={svgRef}
              data-design-canvas=""
              role="img"
              aria-label={describeDesignForScreenReader(stones, state.selectedStoneIds.size)}
              viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
              preserveAspectRatio="xMidYMid meet"
              className="absolute inset-0 h-full w-full touch-none bg-[var(--studio-bg)]"
              style={{
                width: '100%',
                height: '100%',
                backgroundColor: contrast ? '#101217' : undefined,
                cursor: panning || panState ? 'grab' :
                        state.activeTool === 'manual' ? (hoverCollision ? 'not-allowed' : 'crosshair') :
                        state.activeTool === 'select' ? 'default' :
                        'default',
              }}
              onClick={handleSvgClick}
              onPointerDown={handleSvgMouseDown}
              onPointerMove={handleMouseMove}
              onPointerLeave={handleMouseLeave}
              onPointerUp={handleMouseUp}
              onPointerCancel={cancelInteractions}
              onContextMenu={(e) => e.preventDefault()}
            >
          {/* The gradients the shiny stones are filled with (also when the grid is off) */}
          {realistic && <defs>{gemColours.map((hex) => <GemGradient key={hex} hex={hex} />)}</defs>}
          {/* Grid */}
          {gridShown && (
            <defs>
              <pattern
                id="grid-minor"
                width={state.canvas.gridSizeMm}
                height={state.canvas.gridSizeMm}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${state.canvas.gridSizeMm} 0 L 0 0 0 ${state.canvas.gridSizeMm}`}
                  fill="none"
                  stroke="#2f2f36"
                  strokeWidth="0.35"
                />
              </pattern>
              <pattern
                id="grid-major"
                width={state.canvas.gridSizeMm * 5}
                height={state.canvas.gridSizeMm * 5}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${state.canvas.gridSizeMm * 5} 0 L 0 0 0 ${state.canvas.gridSizeMm * 5}`}
                  fill="none"
                  stroke="#45454e"
                  strokeWidth="0.65"
                />
              </pattern>
            </defs>
          )}
          {gridShown && (
            <>
              {/* Covers the whole visible area, wherever the view is, so panning never leaves the grid. */}
              <rect x={viewBox.x} y={viewBox.y} width={viewBox.width} height={viewBox.height} fill="url(#grid-minor)" />
              <rect x={viewBox.x} y={viewBox.y} width={viewBox.width} height={viewBox.height} fill="url(#grid-major)" opacity="0.95" />
            </>
          )}
          {/* The preview: the flock under the stones, and a shadow under each */}
          {preview && (
            <>
              <rect x={viewBox.x} y={viewBox.y} width={viewBox.width} height={viewBox.height} fill={state.canvas.flockColour} pointerEvents="none" data-testid="preview-flock" />
              <path d={shadowPath(drawnStones)} fill={isLightColour(state.canvas.flockColour) ? 'rgba(40,30,20,0.28)' : 'rgba(0,0,0,0.6)'} pointerEvents="none" data-testid="preview-shadows" />
            </>
          )}

          {/* Cut shapes (e.g. letter-stencil card frames) */}
          {cutShapes.map((shape) => (
            <rect
              key={shape.id ?? `${shape.x}-${shape.y}`}
              x={shape.x}
              y={shape.y}
              width={shape.widthMm}
              height={shape.heightMm}
              rx={shape.cornerRadiusMm ?? 0}
              ry={shape.cornerRadiusMm ?? 0}
              fill="none"
              stroke="#7c4dff"
              strokeWidth="0.3"
              strokeDasharray="1.4 1"
              opacity="0.8"
            />
          ))}

          {/* The artwork as drawn, behind the stones, so the stones can be judged against the real shape. */}
          {artworkSource && state.activeTool === 'svg' && state.svgTool.showSourceBehind && (
            <g aria-hidden="true" pointerEvents="none" data-testid="artwork-source">
              {artworkSource.map((shape, index) => (
                <path
                  key={index}
                  d={shape.polylines.map(polylineToPathData).join(' ')}
                  fill={shape.fill ?? 'none'}
                  fillOpacity={0.28 * shape.fillOpacity}
                  fillRule={shape.fillRule}
                  stroke={shape.stroke ?? 'none'}
                  strokeOpacity={0.28 * shape.strokeOpacity}
                  strokeWidth={shape.strokeWidthMm}
                  strokeLinejoin="round"
                />
              ))}
            </g>
          )}

          {/* Stones */}
          {drawnStones.map((stone) => {
            const isSelected = state.selectedStoneIds.has(stone.id);
            const isPendingErase = eraseState?.pendingStoneIds.has(stone.id) ?? false;
            const isRecentlyPlaced = recentPlacedStoneIds.has(stone.id);
            
            // Calculate display position (apply drag offset if dragging)
            let displayX = stone.center.x;
            let displayY = stone.center.y;
            
            if (dragState?.isDragging && isSelected && dragState.currentDx !== undefined && dragState.currentDy !== undefined) {
              displayX += dragState.currentDx;
              displayY += dragState.currentDy;
              
              // Apply snapping if enabled
              if (state.manualTool.snapToGrid) {
                displayX = snapToGrid(displayX, state.manualTool.gridSnapSize);
                displayY = snapToGrid(displayY, state.manualTool.gridSnapSize);
              }
            }
            
            const r = stone.holeDiameterMm / 2;
            const baseColor = contrast ? '#ffffff' : canvasColourOf(stone);
            
            const isHovered = hoveredStoneId === stone.id;
            // A stone of a kept part is dragged as a whole (see startPartDrag); it is not edited stone by stone.
            const isPartStone = typeof stone.metadata?.partId === 'string';

            return (
              <g key={stone.id}>
                {/* Hover ring (select tool only) */}
                {isHovered && !isSelected && state.activeTool === 'select' && (
                  <circle cx={displayX} cy={displayY} r={r + 0.7} fill="none" stroke="#b7a0ff" strokeWidth="0.7" />
                )}
                {/* Selection ring */}
                {isSelected && (
                  <circle
                    cx={displayX}
                    cy={displayY}
                    r={r + 0.9}
                    fill="none"
                    stroke="#7c4dff"
                    strokeWidth="0.8"
                    strokeDasharray="1 1"
                  />
                )}
                {isRecentlyPlaced && !isSelected && (
                  <circle
                    cx={displayX}
                    cy={displayY}
                    r={r + 1.4}
                    fill="none"
                    stroke="#e8960b"
                    strokeWidth="0.9"
                    strokeDasharray="1.5 1.5"
                    opacity="0.95"
                  />
                )}

                {/* Stone hole: drawn to scale. The outer edge of the stroke is the hole, so the gap between two
                    stones on the canvas is the real gap (a thicker stroke made a cuttable layout look overlapped). */}
                <circle
                  cx={displayX}
                  cy={displayY}
                  r={r - STONE_STROKE_MM / 2}
                  fill={isPendingErase ? 'rgba(228,69,59,0.18)' : realistic ? `url(#${gemId(baseColor)})` : baseColor}
                  fillOpacity={isPendingErase ? 0.18 : realistic || contrast ? 1 : showStoneColours ? 0.95 : isSelected ? 0.6 : isRecentlyPlaced ? 0.6 : 0.5}
                  stroke={
                    isPendingErase
                      ? '#e4453b'
                      : realistic ? gemShades(baseColor).rim : showStoneColours ? 'rgba(255,255,255,0.55)' : baseColor
                  }
                  strokeWidth={isPendingErase ? '0.5' : STONE_STROKE_MM}
                  strokeDasharray={isPendingErase ? '1.2 1.2' : undefined}
                  pointerEvents={isPartStone && state.activeTool === 'manual' ? 'none' : undefined}
                  className={isPartStone ? 'cursor-move' : state.activeTool === 'select' ? 'cursor-pointer transition' : ''}
                  onPointerDown={(e) => (isPartStone
                    ? startPartDrag(e, stone.metadata!.partId as string)
                    : state.activeTool !== 'manual' && (state.activeTool !== 'select' || !state.editableTemplate.isEditable)
                      ? startWorkingDrag(e)
                      : handleStoneMouseDown(e, stone.id))}
                  onDoubleClick={() => { if (!isPartStone && !state.editableTemplate.isEditable && state.activeTool !== 'manual') dispatch({ type: 'CONVERT_TO_EDITABLE' }); }}
                  onPointerEnter={() => state.activeTool === 'select' && setHoveredStoneId(stone.id)}
                  onPointerLeave={() => setHoveredStoneId((current) => (current === stone.id ? null : current))}
                />
              </g>
            );
          })}

          {!preview && markedBoxes.map((box, index) => (
            <rect key={index} data-testid="marked-box" pointerEvents="none" x={box.minX - 1.5} y={box.minY - 1.5} width={box.maxX - box.minX + 3} height={box.maxY - box.minY + 3} fill="rgba(124,77,255,0.06)" stroke="#7c4dff" strokeWidth="0.3" strokeDasharray="1.2 0.8" />
          ))}

          {selectionBox && !preview && (
            <g pointerEvents="none" data-testid="object-selection">
              <rect x={selectionBox.minX - 1.5} y={selectionBox.minY - 1.5} width={selectionBox.maxX - selectionBox.minX + 3} height={selectionBox.maxY - selectionBox.minY + 3} fill="none" stroke="#7c4dff" strokeWidth="0.3" strokeDasharray="1.2 0.8" />
              <text x={selectionBox.minX - 1.5} y={selectionBox.maxY + 5} fontSize="3" fill="#7c4dff">{formatSize(selectionBox.maxX - selectionBox.minX, selectionBox.maxY - selectionBox.minY, unit)}</text>
            </g>
          )}

          {selectionBox && !preview && canHandle && (
            <g data-testid="object-handles">
              {([[selectionBox.minX - 1.5, selectionBox.minY - 1.5], [selectionBox.maxX + 1.5, selectionBox.minY - 1.5], [selectionBox.minX - 1.5, selectionBox.maxY + 1.5], [selectionBox.maxX + 1.5, selectionBox.maxY + 1.5]] as const).map(([x, y], index) => (
                <rect key={index} data-testid="scale-handle" x={x - handleMm / 2} y={y - handleMm / 2} width={handleMm} height={handleMm} fill="#ffffff" stroke="#7c4dff" strokeWidth={handleMm / 10} style={{ cursor: index === 0 || index === 3 ? 'nwse-resize' : 'nesw-resize', touchAction: 'none' }} onPointerDown={(event) => startHandleDrag(event, 'scale')}>
                  <title>{t('Drag to change the size')}</title>
                </rect>
              ))}
              {([['top', (selectionBox.minX + selectionBox.maxX) / 2, selectionBox.minY - 1.5, 'ns-resize'], ['left', selectionBox.minX - 1.5, (selectionBox.minY + selectionBox.maxY) / 2, 'ew-resize'], ['right', selectionBox.maxX + 1.5, (selectionBox.minY + selectionBox.maxY) / 2, 'ew-resize'], ['bottom', (selectionBox.minX + selectionBox.maxX) / 2, selectionBox.maxY + 1.5, 'ns-resize']] as const).map(([side, x, y, cursor]) => (
                <rect key={side} data-testid={`edge-handle-${side}`} x={x - handleMm / 2} y={y - handleMm / 2} width={handleMm} height={handleMm} fill="#ffffff" stroke="#7c4dff" strokeWidth={handleMm / 10} style={{ cursor, touchAction: 'none' }} onPointerDown={(event) => startHandleDrag(event, side)}>
                  <title>{side === 'bottom' || side === 'top' ? t('Drag to change the height') : t('Drag to change the width')}</title>
                </rect>
              ))}
              <line x1={(selectionBox.minX + selectionBox.maxX) / 2} y1={selectionBox.minY - 1.5} x2={(selectionBox.minX + selectionBox.maxX) / 2} y2={selectionBox.minY - 1.5 - handleMm * 1.6} stroke="#7c4dff" strokeWidth={handleMm / 10} pointerEvents="none" />
              <circle data-testid="rotate-handle" cx={(selectionBox.minX + selectionBox.maxX) / 2} cy={selectionBox.minY - 1.5 - handleMm * 1.6} r={handleMm / 2} fill="#ffffff" stroke="#7c4dff" strokeWidth={handleMm / 10} style={{ cursor: 'grab', touchAction: 'none' }} onPointerDown={(event) => startHandleDrag(event, 'rotate')}>
                <title>{t('Drag to turn (15° steps, hold Alt to turn freely)')}</title>
              </circle>
            </g>
          )}

          {preview && <path d={sparkPath(drawnStones)} fill="rgba(255,255,255,0.8)" pointerEvents="none" data-testid="preview-sparks" />}

          {state.canvas.showStoneCells && stoneCellPitch && !preview && stones.length <= MAX_CELL_STONES && (
            <g pointerEvents="none" data-testid="stone-cells" fill="none" stroke="#7c4dff" strokeWidth="0.12" opacity="0.55">
              {stones.map((stone) => (
                <rect key={`cell-${stone.id}`} x={stone.center.x - stoneCellPitch / 2} y={stone.center.y - stoneCellPitch / 2} width={stoneCellPitch} height={stoneCellPitch} />
              ))}
            </g>
          )}

          {state.canvas.showStoneCells && stoneCellPitch && !preview && hoverPosition && state.activeTool === 'manual' && state.manualTool.interactionMode === 'place' && (
            <g pointerEvents="none" data-testid="free-slots" fill="none" stroke="#22a06b" strokeWidth="0.2" strokeDasharray="0.8 0.8">
              {freeSlotsNear(stones.map((stone) => stone.center), hoverPosition, stoneCellPitch).map((slot) => (
                <circle key={`slot-${slot.x}-${slot.y}`} cx={slot.x} cy={slot.y} r={stoneCellPitch * 0.32} />
              ))}
            </g>
          )}

          {snapGuides.map((guide) => (
            <line
              key={`snap-${guide.axis}-${guide.value}`}
              x1={guide.axis === 'x' ? guide.value : viewBox.x}
              y1={guide.axis === 'x' ? viewBox.y : guide.value}
              x2={guide.axis === 'x' ? guide.value : viewBox.x + viewBox.width}
              y2={guide.axis === 'x' ? viewBox.y + viewBox.height : guide.value}
              stroke="#7c4dff"
              strokeWidth="0.2"
              strokeDasharray="1.5 1.5"
              opacity="0.8"
              pointerEvents="none"
            />
          ))}

          {selectionBounds && (
            <g pointerEvents="none">
              <rect
                x={selectionBounds.minX}
                y={selectionBounds.minY}
                width={selectionBounds.width}
                height={selectionBounds.height}
                fill="none"
                stroke="#7c4dff"
                strokeWidth="0.25"
                strokeDasharray="2 2"
                opacity="0.7"
              />

              <line
                x1={selectionBounds.minX}
                y1={selectionBounds.minY - SELECTION_MEASURE_OFFSET_MM}
                x2={selectionBounds.maxX}
                y2={selectionBounds.minY - SELECTION_MEASURE_OFFSET_MM}
                stroke="#7c4dff"
                strokeWidth="0.25"
              />
              <line
                x1={selectionBounds.minX}
                y1={selectionBounds.minY - SELECTION_MEASURE_OFFSET_MM + 3}
                x2={selectionBounds.minX}
                y2={selectionBounds.minY}
                stroke="#7c4dff"
                strokeWidth="0.25"
              />
              <line
                x1={selectionBounds.maxX}
                y1={selectionBounds.minY - SELECTION_MEASURE_OFFSET_MM + 3}
                x2={selectionBounds.maxX}
                y2={selectionBounds.minY}
                stroke="#7c4dff"
                strokeWidth="0.25"
              />
              <text
                x={(selectionBounds.minX + selectionBounds.maxX) / 2}
                y={selectionBounds.minY - SELECTION_MEASURE_OFFSET_MM - 2}
                textAnchor="middle"
                fontSize="6"
                fill="#5024be"
              >
                {formatLength(selectionBounds.width, unit)}
              </text>

              <line
                x1={selectionBounds.minX - SELECTION_MEASURE_OFFSET_MM}
                y1={selectionBounds.minY}
                x2={selectionBounds.minX - SELECTION_MEASURE_OFFSET_MM}
                y2={selectionBounds.maxY}
                stroke="#7c4dff"
                strokeWidth="0.25"
              />
              <line
                x1={selectionBounds.minX - SELECTION_MEASURE_OFFSET_MM + 3}
                y1={selectionBounds.minY}
                x2={selectionBounds.minX}
                y2={selectionBounds.minY}
                stroke="#7c4dff"
                strokeWidth="0.25"
              />
              <line
                x1={selectionBounds.minX - SELECTION_MEASURE_OFFSET_MM + 3}
                y1={selectionBounds.maxY}
                x2={selectionBounds.minX}
                y2={selectionBounds.maxY}
                stroke="#7c4dff"
                strokeWidth="0.25"
              />
              <text
                x={selectionBounds.minX - SELECTION_MEASURE_OFFSET_MM - 2}
                y={(selectionBounds.minY + selectionBounds.maxY) / 2}
                textAnchor="middle"
                fontSize="6"
                fill="#5024be"
                transform={`rotate(-90 ${selectionBounds.minX - SELECTION_MEASURE_OFFSET_MM - 2} ${(selectionBounds.minY + selectionBounds.maxY) / 2})`}
              >
                {formatLength(selectionBounds.height, unit)}
              </text>
            </g>
          )}

          {drawState?.pendingStones.map((stone) => (
            <circle
              key={stone.id}
              cx={stone.center.x}
              cy={stone.center.y}
              r={stone.holeDiameterMm / 2}
              fill="#ff9466"
              fillOpacity="0.2"
              stroke="#e24e22"
              strokeWidth="0.6"
              strokeDasharray="1.2 1.2"
              opacity="0.95"
            />
          ))}

          {boxSelection && (
            (() => {
              const box = createSelectionBoxMm(
                { x: boxSelection.startMmX, y: boxSelection.startMmY },
                { x: boxSelection.currentMmX, y: boxSelection.currentMmY },
              );
              return (
                <rect
                  x={box.left}
                  y={box.top}
                  width={box.right - box.left}
                  height={box.bottom - box.top}
                  fill="#7c4dff1a"
                  stroke="#7c4dff"
                  strokeWidth="0.4"
                  strokeDasharray="2 2"
                  pointerEvents="none"
                />
              );
            })()
          )}

          {/* Hover preview for manual tool */}
          {hoverPosition && state.activeTool === 'manual' && (
            <g pointerEvents="none">
                {hoverSuggestedFrom && state.manualTool.interactionMode === 'place' && (
                  <>
                    <line x1={hoverSuggestedFrom.x} y1={hoverSuggestedFrom.y} x2={hoverPosition.x} y2={hoverPosition.y} stroke="#e8960b" strokeWidth="0.25" strokeDasharray="1.5 1.5" opacity="0.7" />
                    <circle
                      cx={hoverSuggestedFrom.x}
                      cy={hoverSuggestedFrom.y}
                      r={getStoneSizeProfile(state.manualTool.addStoneSize).recommendedHoleDiameterMm / 2}
                      fill="none"
                      stroke="#e4453b"
                      strokeWidth="0.25"
                      strokeDasharray="1 1"
                      opacity="0.7"
                    />
                  </>
                )}
              <line x1={viewBox.x} y1={hoverPosition.y} x2={viewBox.x + viewBox.width} y2={hoverPosition.y} stroke={state.manualTool.interactionMode === 'erase' ? '#e4453b' : '#9b7cff'} strokeWidth="0.15" strokeDasharray="1.5 1.5" opacity="0.45" />
              <line x1={hoverPosition.x} y1={viewBox.y} x2={hoverPosition.x} y2={viewBox.y + viewBox.height} stroke={state.manualTool.interactionMode === 'erase' ? '#e4453b' : '#9b7cff'} strokeWidth="0.15" strokeDasharray="1.5 1.5" opacity="0.45" />
              <circle
                cx={hoverPosition.x}
                cy={hoverPosition.y}
                  r={state.manualTool.interactionMode === 'erase' ? manualAssistBrushRadiusMm : getStoneSizeProfile(state.manualTool.addStoneSize).recommendedHoleDiameterMm / 2}
                fill={state.manualTool.interactionMode === 'erase' ? '#e4453b' : '#7c4dff'}
                fillOpacity={state.manualTool.interactionMode === 'erase' ? 0.08 : 0.12}
                stroke={state.manualTool.interactionMode === 'erase' ? '#e4453b' : hoverCollision ? '#e4453b' : '#6633e6'}
                strokeWidth="0.45"
                strokeDasharray="2 2"
                opacity="0.65"
              />
            </g>
          )}

        </svg>
          </div>
        </div>
      </div>

      <CanvasStatus state={state} stoneCount={stones.length} hoverPosition={hoverPosition} hoverSuggestedFrom={hoverSuggestedFrom} />
    </div>
  );
}
