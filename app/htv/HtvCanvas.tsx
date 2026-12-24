'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Expand, Minus, Plus, Scan } from 'lucide-react';
import { expandSelectionToGroups, type HtvAction, type HtvLayer, type HtvState } from './HtvState';
import HtvLayerShape from './HtvLayerShape';
import { pickArtboard } from './artboard';
import { getHtvColor } from './htvMaterialCatalog';
import { fitRect, useTouchViewGestures } from '../lib/touchGestures';
import { approximateLayerBounds, computeDesignBounds, HTV_WORKSPACE_SIZE_MM, transformedLayerBounds } from './htvGeometry';

import { getPlacementZoneSizeMm } from './htvPlacementZones';
import { useLanguage, useT } from '../lib/i18n';
interface HtvCanvasProps {
  state: HtvState;
  dispatch: React.Dispatch<HtvAction>;
  /** Real sizes of text layers (their measured outlines). Text layers without one fall back to an estimate. */
  measuredSizes?: ReadonlyMap<string, { width: number; height: number }>;
}

const WORKSPACE_SIZE_MM = HTV_WORKSPACE_SIZE_MM;
const FIT_MARGIN = 0.78;

/** setPointerCapture can throw NotFoundError in edge cases (fast clicks, some stylus/trackpad drivers) — capture is a nice-to-have for drags that leave the handle, not a precondition for starting one. */
function trySetPointerCapture(target: EventTarget | null, pointerId: number) {
  try {
    (target as Element)?.setPointerCapture?.(pointerId);
  } catch {
    // ignore — the drag still works via document-level pointermove/up
  }
}

type Adjustment = { id: string; updates: Partial<Pick<HtvLayer, 'x' | 'y' | 'scale' | 'rotationDeg'>> };
type Interaction = { pending?: Adjustment[]; snapX?: boolean; snapY?: boolean } & (
  | { kind: 'move'; pointerId: number; startClientX: number; startClientY: number; originalPositions: Map<string, { x: number; y: number }>; moved: boolean }
  | { kind: 'scale'; pointerId: number; layerId: string; centerX: number; centerY: number; initialDistance: number; initialScale: number }
  | { kind: 'rotate'; pointerId: number; layerId: string; centerX: number; centerY: number }
  | { kind: 'marquee'; pointerId: number; startMmX: number; startMmY: number; curMmX: number; curMmY: number; moved: boolean });

export default function HtvCanvas({ state, dispatch, measuredSizes }: HtvCanvasProps) {
  const t = useT();
  const sv = useLanguage() === 'sv';
  const zone = getPlacementZoneSizeMm(state.garment.type, state.garment.placementZone, state.garment.size);
  const svgRef = useRef<SVGSVGElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [interaction, setInteraction] = useState<Interaction | null>(null);
  const placementLayers = useMemo(
    () => state.layers.filter((layer) => layer.placementId === state.garment.placementZone),
    [state.garment.placementZone, state.layers],
  );

  const previewLayers = useMemo(() => {
    if (!interaction?.pending) return placementLayers;
    const changes = new Map(interaction.pending.map(({ id, updates }) => [id, updates]));
    return placementLayers.map((layer) => changes.has(layer.id) ? { ...layer, ...changes.get(layer.id) } : layer);
  }, [interaction, placementLayers]);
  const selectedSize = computeDesignBounds(previewLayers.filter((layer) => state.selectedLayerIds.has(layer.id)), measuredSizes);

  useEffect(() => {
    const cancel = (event: KeyboardEvent) => { if (event.key === 'Escape') setInteraction(null); };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);

  const viewBoxSize = WORKSPACE_SIZE_MM / state.canvas.zoom;
  const viewBoxX = -viewBoxSize / 2 + state.canvas.panX;
  const viewBoxY = -viewBoxSize / 2 + state.canvas.panY;

  // The square view box is letterboxed inside a non-square canvas (a tall phone screen especially), so
  // screen ↔ mm conversion must follow the drawn area, not the element's full width/height.
  const mmPerClientPx = () => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 1, y: 1 };
    const perPx = viewBoxSize / Math.min(rect.width, rect.height);
    return { x: perPx, y: perPx };
  };

  const clientToMm = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    const drawn = fitRect(rect, { width: viewBoxSize, height: viewBoxSize });
    const perPx = viewBoxSize / drawn.width;
    return { x: viewBoxX + (clientX - drawn.left) * perPx, y: viewBoxY + (clientY - drawn.top) * perPx };
  };

  const handleLayerPointerDown = (event: React.PointerEvent<SVGGElement>, layer: HtvLayer) => {
    event.stopPropagation();
    if (layer.locked) return;

    const alreadySelected = state.selectedLayerIds.has(layer.id);
    let nextSelection: string[];
    if (event.shiftKey) {
      nextSelection = alreadySelected
        ? [...state.selectedLayerIds].filter((id) => id !== layer.id)
        : expandSelectionToGroups(placementLayers, [...state.selectedLayerIds, layer.id]);
    } else {
      nextSelection = alreadySelected ? [...state.selectedLayerIds] : expandSelectionToGroups(placementLayers, [layer.id]);
    }
    dispatch({ type: 'SET_SELECTED_LAYERS', ids: nextSelection });

    const originalPositions = new Map<string, { x: number; y: number }>();
    for (const l of placementLayers) {
      if (nextSelection.includes(l.id) && l.visible && !l.locked) originalPositions.set(l.id, { x: l.x, y: l.y });
    }

    trySetPointerCapture(event.target, event.pointerId);
    setInteraction({
      kind: 'move',
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      originalPositions,
      moved: false,
    });
  };

  const handleScaleHandlePointerDown = (event: React.PointerEvent<SVGRectElement>, layer: HtvLayer, corner: { x: number; y: number }) => {
    event.stopPropagation();
    const initialDistance = Math.max(Math.hypot(corner.x - layer.x, corner.y - layer.y), 0.001);
    trySetPointerCapture(event.target, event.pointerId);
    setInteraction({ kind: 'scale', pointerId: event.pointerId, layerId: layer.id, centerX: layer.x, centerY: layer.y, initialDistance, initialScale: layer.scale });
  };

  const handleRotateHandlePointerDown = (event: React.PointerEvent<SVGCircleElement>, layer: HtvLayer) => {
    event.stopPropagation();
    trySetPointerCapture(event.target, event.pointerId);
    setInteraction({ kind: 'rotate', pointerId: event.pointerId, layerId: layer.id, centerX: layer.x, centerY: layer.y });
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!interaction || event.pointerId !== interaction.pointerId) return;

    if (interaction.kind === 'move') {
      const scale = mmPerClientPx();
      const dx = (event.clientX - interaction.startClientX) * scale.x;
      const dy = (event.clientY - interaction.startClientY) * scale.y;
      if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05 && !interaction.moved) return;
      const bounds = computeDesignBounds(placementLayers.filter((l) => interaction.originalPositions.has(l.id)), measuredSizes);
      if (!bounds) return;
      const cx = (bounds.minX + bounds.maxX) / 2;
      const cy = (bounds.minY + bounds.maxY) / 2;
      const snapX = !event.altKey && Math.abs(cx + dx) < 5 * scale.x;
      const snapY = !event.altKey && Math.abs(cy + dy) < 5 * scale.y;
      const pending = Array.from(interaction.originalPositions, ([id, original]) => ({
        id, updates: { x: original.x + (snapX ? -cx : dx), y: original.y + (snapY ? -cy : dy) },
      }));
      setInteraction({ ...interaction, moved: true, pending, snapX, snapY });
      return;
    }

    if (interaction.kind === 'scale') {
      const mm = clientToMm(event.clientX, event.clientY);
      const distance = Math.hypot(mm.x - interaction.centerX, mm.y - interaction.centerY);
      const nextScale = Math.min(Math.max((distance / interaction.initialDistance) * interaction.initialScale, 0.05), 30);
      setInteraction({ ...interaction, pending: [{ id: interaction.layerId, updates: { scale: nextScale } }] });
      return;
    }

    if (interaction.kind === 'rotate') {
      const mm = clientToMm(event.clientX, event.clientY);
      const angleDeg = (Math.atan2(mm.y - interaction.centerY, mm.x - interaction.centerX) * 180) / Math.PI;
      const rotationDeg = event.shiftKey ? Math.round((angleDeg + 90) / 15) * 15 : angleDeg + 90;
      setInteraction({ ...interaction, pending: [{ id: interaction.layerId, updates: { rotationDeg } }] });
      return;
    }

    if (interaction.kind === 'marquee') {
      const mm = clientToMm(event.clientX, event.clientY);
      const moved = interaction.moved || Math.abs(mm.x - interaction.startMmX) > 0.5 || Math.abs(mm.y - interaction.startMmY) > 0.5;
      setInteraction({ ...interaction, curMmX: mm.x, curMmY: mm.y, moved });
    }
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!interaction || interaction.pointerId !== event.pointerId) return;
    if (interaction.pending) dispatch({ type: 'BATCH_UPDATE_LAYERS', updates: interaction.pending });
    if (interaction?.kind === 'marquee') {
      if (interaction.moved) {
        const minX = Math.min(interaction.startMmX, interaction.curMmX);
        const maxX = Math.max(interaction.startMmX, interaction.curMmX);
        const minY = Math.min(interaction.startMmY, interaction.curMmY);
        const maxY = Math.max(interaction.startMmY, interaction.curMmY);
        const hits = placementLayers
          .filter((l) => l.visible && !l.locked)
          .filter((l) => {
            const b = transformedLayerBounds(l, measuredSizes?.get(l.id));
            return b.minX <= maxX && b.maxX >= minX && b.minY <= maxY && b.maxY >= minY;
          })
          .map((l) => l.id);
        dispatch({ type: 'SET_SELECTED_LAYERS', ids: expandSelectionToGroups(placementLayers, hits) });
      } else if (state.selectedLayerIds.size > 0) {
        dispatch({ type: 'SET_SELECTED_LAYERS', ids: [] });
      }
    }
    setInteraction(null);
  };

  const handleBackgroundPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    const mm = clientToMm(event.clientX, event.clientY);
    trySetPointerCapture(event.target, event.pointerId);
    setInteraction({ kind: 'marquee', pointerId: event.pointerId, startMmX: mm.x, startMmY: mm.y, curMmX: mm.x, curMmY: mm.y, moved: false });
  };

  const zoomIn = () => dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: Math.min(state.canvas.zoom * 1.2, 5) } });
  const zoomOut = () => dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: Math.max(state.canvas.zoom / 1.2, 0.2) } });
  const resetView = () => dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: 1, panX: 0, panY: 0 } });
  const fitToView = useCallback(() => {
    const bounds = computeDesignBounds(placementLayers, measuredSizes);
    if (!bounds || bounds.width <= 0 || bounds.height <= 0) {
      dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: 1, panX: 0, panY: 0 } });
      return;
    }

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;

    // The square view box is drawn at the size of the viewport's shorter side, so whatever its aspect
    // (a wide desktop canvas or a tall phone), the box must be as large as the design's longer side.
    const nextViewBoxSize = Math.max(bounds.width, bounds.height) / FIT_MARGIN;
    const nextZoom = Math.min(Math.max(WORKSPACE_SIZE_MM / nextViewBoxSize, 0.2), 5);
    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    dispatch({
      type: 'UPDATE_CANVAS',
      updates: {
        zoom: nextZoom,
        panX: centerX,
        panY: centerY,
      },
    });
  }, [dispatch, measuredSizes, placementLayers]);

  const fitToViewRef = useRef(fitToView);
  useEffect(() => {
    fitToViewRef.current = fitToView;
  }, [fitToView]);
  // Fit new or remeasured shapes, never turn a drag, nudge, scale or rotation into an unexpected pan.
  const geometryKey = JSON.stringify(placementLayers.map((layer) => [layer.id, layer.visible,
    layer.type === 'text' ? [measuredSizes?.get(layer.id)?.width, measuredSizes?.get(layer.id)?.height] : [layer.naturalWidthMm, layer.naturalHeightMm]]));
  useEffect(() => {
    fitToViewRef.current();
  }, [geometryKey, state.garment.placementZone]);

  // Two fingers pinch-zoom and pan; one finger keeps working as select/move/scale/rotate.
  useTouchViewGestures(svgRef, {
    minZoom: 0.2,
    maxZoom: 5,
    getView: () => ({ zoom: state.canvas.zoom, viewBox: { x: viewBoxX, y: viewBoxY, width: viewBoxSize, height: viewBoxSize } }),
    onGestureStart: () => setInteraction(null),
    applyView: ({ zoom, viewBox }) => {
      dispatch({
        type: 'UPDATE_CANVAS',
        updates: { zoom, panX: viewBox.x + viewBox.width / 2, panY: viewBox.y + viewBox.height / 2 },
      });
    },
  });

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      if (event.ctrlKey || event.metaKey) {
        const delta = event.deltaY > 0 ? 0.9 : 1.1;
        const nextZoom = Math.min(Math.max(state.canvas.zoom * delta, 0.2), 5);
        if (nextZoom === state.canvas.zoom) return;

        const currentSize = WORKSPACE_SIZE_MM / state.canvas.zoom;
        const drawn = fitRect(rect, { width: currentSize, height: currentSize });
        const fractionX = (event.clientX - drawn.left) / drawn.width;
        const fractionY = (event.clientY - drawn.top) / drawn.height;
        const cursorX = -currentSize / 2 + state.canvas.panX + fractionX * currentSize;
        const cursorY = -currentSize / 2 + state.canvas.panY + fractionY * currentSize;
        const nextSize = WORKSPACE_SIZE_MM / nextZoom;
        const nextPanX = cursorX - fractionX * nextSize + nextSize / 2;
        const nextPanY = cursorY - fractionY * nextSize + nextSize / 2;
        dispatch({ type: 'UPDATE_CANVAS', updates: { zoom: nextZoom, panX: nextPanX, panY: nextPanY } });
        return;
      }

      const mmPerPx = viewBoxSize / Math.max(Math.min(rect.width, rect.height), 1);
      dispatch({
        type: 'UPDATE_CANVAS',
        updates: {
          panX: state.canvas.panX - event.deltaX * mmPerPx,
          panY: state.canvas.panY - event.deltaY * mmPerPx,
        },
      });
    };

    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [dispatch, state.canvas.panX, state.canvas.panY, state.canvas.zoom, viewBoxSize]);

  // The sheet the design is drawn on follows the vinyl colour, so black (or white) vinyl is never invisible.
  const artboard = useMemo(
    () => pickArtboard(placementLayers.filter((layer) => layer.visible).map((layer) => getHtvColor(layer.colorId).hex)),
    [placementLayers],
  );

  const singleSelectedLayer =
    state.selectedLayerIds.size === 1 ? previewLayers.find((l) => state.selectedLayerIds.has(l.id) && l.visible && !l.locked) ?? null : null;

  return (
    <div ref={containerRef} className="relative h-full min-h-0 flex-1 overflow-hidden bg-[var(--studio-surface)]">
      <div className="pointer-events-none absolute left-3 top-3 max-lg:hidden z-10 max-w-[calc(100%-1.5rem)] rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)]/90 px-3 py-2 shadow-sm backdrop-blur-sm">
        <div className="text-xs font-medium tabular-nums text-[var(--studio-ink)]" data-testid="htv-selection-size">
          {selectedSize
            ? `${selectedSize.width.toFixed(1)} × ${selectedSize.height.toFixed(1)} mm${singleSelectedLayer ? ` · ${Math.round(singleSelectedLayer.rotationDeg)}°` : ''}`
            : `${t('HTV canvas')} · ${zone.widthMm} × ${zone.heightMm} mm`}
        </div>
        <div className="mt-1 text-xs text-[var(--studio-ink-muted)]">
          {interaction?.kind === 'move' ? (sv ? 'Alt för fri förflyttning' : 'Alt to bypass snapping')
            : interaction?.kind === 'rotate' ? (sv ? 'Skift för steg om 15°' : 'Shift to snap by 15°')
            : selectedSize ? `${sv ? 'Tryckyta' : 'Print area'} · ${zone.widthMm} × ${zone.heightMm} mm`
            : (sv ? 'Dra en ruta för att markera' : 'Drag a box to select')}
        </div>
      </div>
      <svg
        ref={svgRef}
        viewBox={`${viewBoxX} ${viewBoxY} ${viewBoxSize} ${viewBoxSize}`}
        preserveAspectRatio="xMidYMid meet"
        className="absolute inset-0 h-full w-full touch-none"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setInteraction(null)}
        onPointerDown={handleBackgroundPointerDown}
      >
        <rect x={viewBoxX - 1000} y={viewBoxY - 1000} width={viewBoxSize + 2000} height={viewBoxSize + 2000} style={{ fill: 'var(--studio-surface)' }} />
        <rect x={-WORKSPACE_SIZE_MM / 2} y={-WORKSPACE_SIZE_MM / 2} width={WORKSPACE_SIZE_MM} height={WORKSPACE_SIZE_MM} fill={artboard.fill} stroke={artboard.stroke} />

        <rect x={-zone.widthMm / 2} y={-zone.heightMm / 2} width={zone.widthMm} height={zone.heightMm}
          fill="none" stroke="#887ac7" strokeWidth={0.75 / state.canvas.zoom} strokeDasharray="4 3" pointerEvents="none" />
        {previewLayers.map((layer) => {
          if (!layer.visible) return null;
          const selected = state.selectedLayerIds.has(layer.id);
          return (
            <g
              key={layer.id}
              data-htv-layer={layer.id}
              transform={`translate(${layer.x} ${layer.y}) rotate(${layer.rotationDeg}) scale(${layer.scale * (layer.flipX ? -1 : 1)} ${layer.scale * (layer.flipY ? -1 : 1)})`}
              onPointerDown={(e) => handleLayerPointerDown(e, layer)}
              style={{ cursor: layer.locked ? 'not-allowed' : 'move' }}
            >
              <HtvLayerShape layer={layer} />
              {selected && <SelectionOutline layer={layer} measured={measuredSizes?.get(layer.id)} />}
            </g>
          );
        })}

        {interaction?.snapX && <line y1={-500} y2={500} stroke="#d12ba9" strokeWidth={0.7 / state.canvas.zoom} pointerEvents="none" />}
        {interaction?.snapY && <line x1={-500} x2={500} stroke="#d12ba9" strokeWidth={0.7 / state.canvas.zoom} pointerEvents="none" />}
        {singleSelectedLayer && (
          <TransformHandles
            layer={singleSelectedLayer}
            measured={measuredSizes?.get(singleSelectedLayer.id)}
            zoom={state.canvas.zoom}
            onScaleHandlePointerDown={handleScaleHandlePointerDown}
            onRotateHandlePointerDown={handleRotateHandlePointerDown}
          />
        )}

        {interaction?.kind === 'marquee' && interaction.moved && (
          <rect
            x={Math.min(interaction.startMmX, interaction.curMmX)}
            y={Math.min(interaction.startMmY, interaction.curMmY)}
            width={Math.abs(interaction.curMmX - interaction.startMmX)}
            height={Math.abs(interaction.curMmY - interaction.startMmY)}
            fill="rgba(139,92,246,0.16)"
            stroke="#8b5cf6"
            strokeWidth={1 / state.canvas.zoom}
            pointerEvents="none"
          />
        )}

        {placementLayers.length === 0 && (
          <g pointerEvents="none">
            <text x={0} y={-8} textAnchor="middle" fill="#55535c" style={{ fontSize: '12px', fontWeight: 700 }}>
              {t('Empty HTV workspace')}
            </text>
            <text x={0} y={10} textAnchor="middle" fill="#64616f" style={{ fontSize: '9px' }}>
              {t('Add text, import artwork, or start from a shape')}
            </text>
          </g>
        )}
      </svg>

      <div className="absolute bottom-3 right-3 flex gap-1 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)]/90 p-1 shadow-sm backdrop-blur-sm lg:bottom-4 lg:right-4 lg:flex-col">
        <button onClick={zoomIn} className="rounded-md p-2 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]" title={t('Zoom in')}>
          <Plus className="h-4 w-4" />
        </button>
        <button onClick={zoomOut} className="rounded-md p-2 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]" title={t('Zoom out')}>
          <Minus className="h-4 w-4" />
        </button>
        <button onClick={resetView} className="rounded-md p-2 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]" title={t('Reset view')}>
          <Scan className="h-4 w-4" />
        </button>
        <button onClick={fitToView} className="rounded-md p-2 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)]" title={t('Fit design to view')}>
          <Expand className="h-4 w-4" />
        </button>
      </div>
      <div className="absolute bottom-3 left-3 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)]/90 px-2 py-1 text-xs text-[var(--studio-ink-muted)] shadow-sm backdrop-blur-sm lg:bottom-4 lg:left-4">
        {Math.round(state.canvas.zoom * 100)}%
      </div>
    </div>
  );
}

function SelectionOutline({ layer, measured }: { layer: HtvLayer; measured?: { width: number; height: number } }) {
  const { width, height } = measured ?? approximateLayerBounds(layer);
  const padding = Math.max(width, height) * 0.06 + 1.5;
  return (
    <rect
      x={-width / 2 - padding}
      y={-height / 2 - padding}
      width={width + padding * 2}
      height={height + padding * 2}
      fill="none"
      stroke="#7c4dff"
      strokeWidth={1.2 / (layer.scale || 1)}
      strokeDasharray="4 3"
      pointerEvents="none"
    />
  );
}

function rotatePoint(x: number, y: number, thetaRad: number): { x: number; y: number } {
  return {
    x: x * Math.cos(thetaRad) - y * Math.sin(thetaRad),
    y: x * Math.sin(thetaRad) + y * Math.cos(thetaRad),
  };
}

function TransformHandles({
  layer,
  measured,
  zoom,
  onScaleHandlePointerDown,
  onRotateHandlePointerDown,
}: {
  layer: HtvLayer;
  measured?: { width: number; height: number };
  zoom: number;
  onScaleHandlePointerDown: (event: React.PointerEvent<SVGRectElement>, layer: HtvLayer, corner: { x: number; y: number }) => void;
  onRotateHandlePointerDown: (event: React.PointerEvent<SVGCircleElement>, layer: HtvLayer) => void;
}) {
  const { width, height } = measured ?? approximateLayerBounds(layer);
  const padding = Math.max(width, height) * 0.06 + 1.5;
  const hw = (width / 2 + padding) * layer.scale;
  const hh = (height / 2 + padding) * layer.scale;
  const theta = (layer.rotationDeg * Math.PI) / 180;
  const handleSize = 7 / zoom;
  const rotateOffset = 18 / zoom;

  const corners = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh },
  ].map((p) => {
    const r = rotatePoint(p.x, p.y, theta);
    return { x: layer.x + r.x, y: layer.y + r.y };
  });

  const rotateHandleLocal = rotatePoint(0, -hh - rotateOffset, theta);
  const rotateHandle = { x: layer.x + rotateHandleLocal.x, y: layer.y + rotateHandleLocal.y };
  const topCenterLocal = rotatePoint(0, -hh, theta);
  const topCenter = { x: layer.x + topCenterLocal.x, y: layer.y + topCenterLocal.y };

  return (
    <g pointerEvents="none">
      <line x1={topCenter.x} y1={topCenter.y} x2={rotateHandle.x} y2={rotateHandle.y} stroke="#7c4dff" strokeWidth={1 / zoom} />
      {corners.map((corner, i) => (
        <rect
          key={i}
          x={corner.x - handleSize / 2}
          y={corner.y - handleSize / 2}
          width={handleSize}
          height={handleSize}
          fill="#ffffff"
          stroke="#7c4dff"
          strokeWidth={1.2 / zoom}
          pointerEvents="all"
          style={{ cursor: i % 2 === 0 ? 'nwse-resize' : 'nesw-resize' }}
          onPointerDown={(e) => onScaleHandlePointerDown(e, layer, corner)}
        />
      ))}
      <circle
        cx={rotateHandle.x}
        cy={rotateHandle.y}
        r={handleSize / 1.6}
        fill="#ffffff"
        stroke="#7c4dff"
        strokeWidth={1.2 / zoom}
        pointerEvents="all"
        style={{ cursor: 'grab' }}
        onPointerDown={(e) => onRotateHandlePointerDown(e, layer)}
      />
    </g>
  );
}
