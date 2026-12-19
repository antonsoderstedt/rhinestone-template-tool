'use client';

import { useState } from 'react';
import { Combine, ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, Group, Lock, LockOpen, Ungroup } from 'lucide-react';
import type { EditorAction, EditorState } from './EditorState';
import type { DesignPart } from './designParts';
import { BASIC_SHAPES, COMBINE_OPERATIONS, type BasicShape, type CombineOperation } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';
import type { StoneSizeId } from '@/src/lib/rhinestone-engine/index';
import { useT } from '../lib/i18n';
import type { ArtworkInfo } from './artworkCore';
import { createOutlineTextOutlinesAsync } from '@/src/lib/rhinestone-engine/index';
import { clampCustomSpacing } from '@/src/lib/rhinestone-engine/index';
import { outlineBounds, outlineOfShapes, outlineOfStones } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';
import { suggestName } from './DesignPartsPanel';

/** What one row of the list stands for: a single part, or a group of parts that move together. */
interface Layer {
  key: string;
  groupId: string | null;
  members: DesignPart[];
}

/** The parts as layers, top of the list = drawn last. Members of one group sit together (grouping keeps them next to each other). */
export function layersOf(parts: readonly DesignPart[]): Layer[] {
  const layers: Layer[] = [];
  for (const part of parts) {
    const last = layers[layers.length - 1];
    if (part.groupId && last?.groupId === part.groupId) last.members.push(part);
    else layers.push({ key: part.groupId ?? part.id, groupId: part.groupId ?? null, members: [part] });
  }
  return layers.reverse();
}

const SHAPE_LABELS: Record<BasicShape, string> = { rectangle: 'Square', circle: 'Circle', triangle: 'Triangle', hexagon: 'Hexagon', star: 'Star', heart: 'Heart' };
/** Weld and Unite give the same result here, so only Weld is offered (as in Cricut); the engine still knows both. */
const OPERATION_LABELS: Record<CombineOperation, string> = { weld: 'Weld', unite: 'Unite', subtract: 'Subtract', intersect: 'Intersect', exclude: 'Exclude' };

const iconButton = 'rounded-md p-1 text-[var(--studio-ink-muted)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40';

/** A name that is shown as text and turns into a field on double click (Enter or leaving it keeps the name). */
function LayerName({ name, label, onRename, muted }: { name: string; label: string; onRename: (name: string) => void; muted?: boolean }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <input
        autoFocus
        type="text"
        defaultValue={name}
        aria-label={label}
        onFocus={(event) => event.currentTarget.select()}
        onBlur={(event) => {
          const next = event.currentTarget.value.trim();
          if (next && next !== name) onRename(next);
          setEditing(false);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') setEditing(false);
          event.stopPropagation();
        }}
        className="min-w-0 flex-1 rounded border border-violet-400/60 bg-[var(--studio-well)] px-1.5 py-0.5 text-sm text-[var(--studio-ink)]"
      />
    );
  }
  return (
    <button type="button" onDoubleClick={() => setEditing(true)} onKeyDown={event => {
      if (event.key === 'F2') {
        event.preventDefault();
        event.stopPropagation();
        setEditing(true);
      }
    }} className={`min-w-0 flex-1 truncate text-left text-sm ${muted ? 'text-[var(--studio-ink-muted)] line-through' : 'text-[var(--studio-ink)]'}`}>
      {name}
    </button>
  );
}

/**
 * The layers of the design, as in Cricut: one row per part or group, with its name (double click to rename), an eye, a lock and
 * Up/Down. Click a row to pick it on the canvas (and the other way round); Shift or Cmd/Ctrl-click marks several rows to
 * group them. A hidden layer is left out of the canvas and the export; a locked one cannot be moved or removed.
 */
export default function LayersPanel({ state, dispatch, artworkInfo = null }: { state: EditorState; dispatch: React.Dispatch<EditorAction>; artworkInfo?: ArtworkInfo | null }) {
  const t = useT();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [shape, setShape] = useState<BasicShape>('circle');
  const [stoneSize, setStoneSize] = useState<StoneSizeId>('SS10');
  const [operation, setOperation] = useState<CombineOperation>('weld');
  const [bridgeNote, setBridgeNote] = useState<string | null>(null);
  // Dragging a row: which layer is held, and which one it is over (a line shows where it will land).
  const [dragging, setDragging] = useState<string | null>(null);
  const [dropOn, setDropOn] = useState<string | null>(null);
  const layers = layersOf(state.parts);
  const marked: ReadonlySet<string> = new Set(state.markedLayers);
  const setMarked = (keys: ReadonlySet<string>) => dispatch({ type: 'SET_MARKED_LAYERS', keys: [...keys] });
  const workingHas = (state.editableTemplate.isEditable ? state.editableTemplate.stones.length : state.template?.stones.length ?? 0) > 0;
  const pickedPart = state.parts.find((part) => part.id === state.selectedObjectId);
  const isPicked = (layer: Layer) => layer.members.some((part) => part.id === state.selectedObjectId);
  // The rows marked for grouping: the ones with Shift/Cmd held, plus the one picked on the canvas.
  const markedKeys = new Set(marked);
  if (pickedPart) markedKeys.add(pickedPart.groupId ?? pickedPart.id);
  const markedIds = layers.filter((layer) => markedKeys.has(layer.key)).flatMap((layer) => layer.members.map((part) => part.id));
  const markedLayers = layers.filter((layer) => markedKeys.has(layer.key));
  const canGroup = markedLayers.length >= 2 && markedLayers.every((layer) => layer.members.every((part) => part.locked !== true));
  const canCombine = markedLayers.length >= 2 && markedLayers.every((layer) => layer.members.every((part) => part.outline !== undefined && part.locked !== true));
  const groupToUndo = markedLayers.length === 1 && markedLayers[0]!.groupId !== null ? markedLayers[0]! : null;

  const pick = (layer: Layer, event: React.MouseEvent) => {
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      // Marking only adds to or takes from the marked rows (the picked one counts as marked); the pick stays where it was.
      const next = new Set(markedKeys);
      if (next.has(layer.key) && layer.key !== (pickedPart?.groupId ?? pickedPart?.id)) next.delete(layer.key);
      else next.add(layer.key);
      setMarked(next);
      return;
    }
    setMarked(new Set());
    dispatch({ type: 'SET_SELECTED_OBJECT', id: layer.members[0]!.id });
    dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() });
  };

  const renderControls = (layer: Layer, label: string) => {
    const first = layer.members[0]!;
    const hidden = layer.members.every((part) => part.hidden === true);
    const locked = layer.members.some((part) => part.locked === true);
    return (
      <>
        <button type="button" className={iconButton} aria-pressed={hidden} aria-label={hidden ? `${t('Show')} ${label}` : `${t('Hide')} ${label}`} title={hidden ? t('Hidden: not drawn and not exported. Click to show.') : t('Hide: leaves it out of the canvas and the export without deleting it.')} onClick={() => dispatch({ type: 'UPDATE_PART', id: first.id, updates: { hidden: !hidden } })}>
          {hidden ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button type="button" className={iconButton} aria-pressed={locked} aria-label={locked ? `${t('Unlock')} ${label}` : `${t('Lock')} ${label}`} title={locked ? t('Locked: it cannot be moved or changed. Click to unlock.') : t('Lock this layer so it cannot be moved or changed by mistake.')} onClick={() => dispatch({ type: 'UPDATE_PART', id: first.id, updates: { locked: !locked } })}>
          {locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}
        </button>
        <button type="button" className={iconButton} aria-label={`${t('Move up')} ${label}`} title={t('Move up in the list')} disabled={layers[0] === layer} onClick={() => dispatch({ type: 'MOVE_LAYER', id: first.id, direction: 'up' })}>
          <ChevronUp className="h-4 w-4" aria-hidden="true" />
        </button>
        <button type="button" className={iconButton} aria-label={`${t('Move down')} ${label}`} title={t('Move down in the list')} disabled={layers[layers.length - 1] === layer} onClick={() => dispatch({ type: 'MOVE_LAYER', id: first.id, direction: 'down' })}>
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </button>
      </>
    );
  };

  const dragProps = (layer: Layer) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      setDragging(layer.members[0]!.id);
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', layer.members[0]!.id);
    },
    onDragOver: (event: React.DragEvent) => {
      if (dragging === null) return;
      event.preventDefault();
      setDropOn(layer.key);
    },
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      if (dragging !== null) dispatch({ type: 'MOVE_LAYER_TO', id: dragging, targetId: layer.members[0]!.id });
      setDragging(null);
      setDropOn(null);
    },
    onDragEnd: () => {
      setDragging(null);
      setDropOn(null);
    },
  });

  const rowClass = (active: boolean, marked: boolean, over = false) => `flex items-center gap-1 rounded-md border px-1.5 py-1 ${over ? 'ring-2 ring-violet-400' : ''} ${active ? 'border-violet-400/70 bg-violet-500/15' : marked ? 'border-violet-400/40 bg-violet-500/10' : 'border-transparent hover:bg-[var(--studio-hover-overlay)]'}`;

  return (
    <section aria-label={t('Layers')} data-testid="layers-panel" className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-surface)] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--studio-ink-muted)]">{t('Layers')}</h3>
        {(layers.length >= 2 || groupToUndo) && <div className="flex flex-wrap gap-1">
          {layers.length >= 2 && <button type="button" className={`${iconButton} inline-flex items-center gap-1 px-2 text-xs`} disabled={!canGroup} onClick={() => { dispatch({ type: 'GROUP_PARTS', ids: markedIds, name: t('Group') }); setMarked(new Set()); }} title={t('Group the marked layers so they move together. Mark more with Shift or Cmd/Ctrl-click.')}>
            <Group className="h-4 w-4" aria-hidden="true" />
            {t('Group')}
          </button>}
          {groupToUndo && <button type="button" className={`${iconButton} inline-flex items-center gap-1 px-2 text-xs`} disabled={!groupToUndo} onClick={() => groupToUndo && dispatch({ type: 'UNGROUP_PARTS', id: groupToUndo.members[0]!.id })} title={t('Split the picked group into separate layers.')}>
            <Ungroup className="h-4 w-4" aria-hidden="true" />
            {t('Ungroup')}
          </button>}
        </div>}
      </div>
      <div className="mb-2 grid grid-cols-2 items-center gap-1.5" data-testid="shape-tools">
        <select aria-label={t('Shape')} value={shape} onChange={(event) => setShape(event.target.value as BasicShape)} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-1.5 py-1 text-xs text-[var(--studio-ink)]">
          {BASIC_SHAPES.map((value) => (
            <option key={value} value={value}>{SHAPE_LABELS[value] ? t(SHAPE_LABELS[value]) : value}</option>
          ))}
        </select>
        <select aria-label={t('Stone size')} value={stoneSize} onChange={(event) => setStoneSize(event.target.value as StoneSizeId)} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-1.5 py-1 text-xs text-[var(--studio-ink)]">
          {(['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'] as const).map((value) => (
            <option key={value} value={value}>{value}</option>
          ))}
        </select>
        <button type="button" className={`${iconButton} col-span-2 border border-violet-400/40 px-2 py-1.5 text-xs`} onClick={() => dispatch({ type: 'ADD_SHAPE', shape, widthMm: 40, heightMm: 40, stoneSize, name: t(SHAPE_LABELS[shape]) })}>
          {t('Add shape')}
        </button>
      </div>
      {layers.filter(layer => layer.members.every(member => member.outline !== undefined)).length >= 2 && (
        <div className="mb-2 flex flex-wrap items-center gap-1.5" data-testid="combine-tools">
          <select aria-label={t('Combine')} value={operation} onChange={(event) => setOperation(event.target.value as CombineOperation)} className="rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-1.5 py-1 text-xs text-[var(--studio-ink)]">
            {COMBINE_OPERATIONS.filter((value) => value !== 'unite').map((value) => (
              <option key={value} value={value}>{t(OPERATION_LABELS[value])}</option>
            ))}
          </select>
          <button type="button" className={`${iconButton} inline-flex items-center gap-1 border border-[var(--studio-border)] px-2 text-xs`} disabled={!canCombine} title={t('Combine the marked shapes into one. Mark two or more shapes with Shift or Cmd/Ctrl-click. Subtract cuts the shapes above out of the lowest one.')} onClick={() => { dispatch({ type: 'COMBINE_PARTS', ids: markedIds, operation, name: t('Combined') }); setMarked(new Set()); }}>
            <Combine className="h-4 w-4" aria-hidden="true" />
            {t('Combine')}
          </button>
        </div>
      )}
      <details className="my-2 text-xs text-[var(--studio-ink-secondary)]">
        <summary className="cursor-pointer rounded py-1 hover:text-[var(--studio-ink)]">{t('Convert to shape')}</summary>
        <div className="my-2 flex flex-wrap items-center gap-1.5" data-testid="outline-sources">
          <button type="button" className={`${iconButton} border border-[var(--studio-border)] px-2 text-xs`} disabled={state.textTool.text.trim() === ''} title={t('Make the text of the Text tool into a shape that can be combined with other shapes.')} onClick={async () => {
            const tool = state.textTool;
            setBridgeNote(null);
            try {
              const outline = await createOutlineTextOutlinesAsync({
                id: 'text-shape',
                name: 'Text',
                text: tool.text,
                stoneSize: tool.stoneSize,
                fontId: tool.fontId,
                fontSizeMm: typeof tool.fontSizeMm === 'number' ? tool.fontSizeMm : 25,
                align: tool.align,
                letterSpacingMm: typeof tool.letterSpacingMm === 'number' ? tool.letterSpacingMm : 0,
                lineSpacingMm: typeof tool.lineSpacingMm === 'number' ? tool.lineSpacingMm : 10,
                curveAmount: tool.curveAmount,
                targetWidthMm: typeof tool.targetWidthMm === 'number' ? tool.targetWidthMm : undefined,
                targetHeightMm: typeof tool.targetHeightMm === 'number' ? tool.targetHeightMm : undefined,
                preserveAspectRatio: tool.preserveAspectRatio,
              });
              if (outline.length === 0) setBridgeNote(t('This font has no letter shapes to combine. Choose a font with filled letters.'));
              else dispatch({ type: 'ADD_OUTLINE', outline, name: tool.text.split('\n')[0]!.trim().slice(0, 24) || t('Text'), stoneSize: tool.stoneSize, spacingMm: clampCustomSpacing(tool.stoneSize, typeof tool.customSpacingMm === 'number' ? tool.customSpacingMm : undefined), source: { tool: 'text', settings: JSON.parse(JSON.stringify(tool)) as Record<string, unknown>, origin: { x: outlineBounds(outline)?.minX ?? 0, y: outlineBounds(outline)?.minY ?? 0 } } });
            } catch {
              setBridgeNote(t('The text could not be made into a shape.'));
            }
          }}>
            {t('Text as shape')}
          </button>
          <button type="button" className={`${iconButton} border border-[var(--studio-border)] px-2 text-xs`} disabled={!artworkInfo || artworkInfo.source.length === 0} title={t('Make the artwork of the Artwork tool into a shape that can be combined with other shapes.')} onClick={() => {
            const outline = outlineOfShapes(artworkInfo?.source ?? []);
            if (outline.length === 0) setBridgeNote(t('This artwork has no closed shapes to combine.'));
            else {
              setBridgeNote(null);
              dispatch({ type: 'ADD_OUTLINE', outline, name: (state.svgTool.assetKind === 'image' ? state.svgTool.imageFileName : state.svgTool.svgFileName)?.replace(/\.[a-z0-9]+$/i, '') || t('Artwork'), stoneSize: state.svgTool.stoneSize, spacingMm: clampCustomSpacing(state.svgTool.stoneSize, typeof state.svgTool.customSpacingMm === 'number' ? state.svgTool.customSpacingMm : undefined), ...((state.svgTool.assetKind === 'svg' && state.svgTool.uploadedSvgText) || (state.svgTool.assetKind === 'image' && state.svgTool.uploadedImageDataUrl) ? { source: { tool: 'svg' as const, settings: JSON.parse(JSON.stringify(state.svgTool.assetKind === 'image' ? { ...state.svgTool, uploadedSvgText: null, svgFileName: null } : { ...state.svgTool, uploadedImageDataUrl: null, imageFileName: null })) as Record<string, unknown>, origin: { x: outlineBounds(outline)?.minX ?? 0, y: outlineBounds(outline)?.minY ?? 0 } } } : {}) });
            }
          }}>
            {t('Artwork as shape')}
          </button>
          <button type="button" className={`${iconButton} border border-[var(--studio-border)] px-2 text-xs`} disabled={!workingHas} title={t('Make the piece you are working on (an imported template, a grid, dots) into a shape that can be combined with other shapes. It is filled again with stones, so they will not sit exactly as now.')} onClick={() => {
            const stones = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
            const outline = outlineOfStones(stones);
            if (outline.length === 0) setBridgeNote(t('This piece has no stones to make a shape of.'));
            else {
              setBridgeNote(null);
              dispatch({ type: 'ADD_OUTLINE', outline, name: suggestName(state), stoneSize: stones[0]!.stoneSize });
            }
          }}>
            {t('Piece as shape')}
          </button>
        </div>
        {bridgeNote && <p className="mb-2 text-xs text-amber-300" role="status">{bridgeNote}</p>}
      </details>
      {layers.length === 0 && !workingHas && <p className="text-xs text-[var(--studio-ink-muted)]">{t('Add a shape to start, then add another and combine them.')}</p>}
      <ul className="flex flex-col gap-0.5">
        {workingHas && (
          <li>
            <div className={rowClass(state.selectedObjectId === 'working', false)} data-testid="layer-working">
              <button type="button" className="min-w-0 flex-1 truncate text-left text-sm text-[var(--studio-ink)]" onClick={() => { dispatch({ type: 'SET_SELECTED_OBJECT', id: 'working' }); dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() }); }}>
                {t('Current piece')}
              </button>
            </div>
          </li>
        )}
        {layers.map((layer) => {
          const active = isPicked(layer);
          const marksThis = markedKeys.has(layer.key);
          if (!layer.groupId) {
            const part = layer.members[0]!;
            return (
              <li key={layer.key}>
                <div className={rowClass(active, marksThis, dropOn === layer.key && dragging !== part.id)} data-testid="layer-row" data-layer-id={part.id} onClick={(event) => pick(layer, event)} {...dragProps(layer)}>
                  <LayerName name={part.name} label={`${t('Name of')} ${part.name}`} muted={part.hidden === true} onRename={(name) => dispatch({ type: 'UPDATE_PART', id: part.id, updates: { name } })} />
                  {renderControls(layer, part.name)}
                </div>
              </li>
            );
          }
          const name = layer.members[0]!.groupName ?? t('Group');
          const open = !collapsed.has(layer.key);
          return (
            <li key={layer.key}>
              <div className={rowClass(active, marksThis, dropOn === layer.key && dragging !== layer.members[0]!.id)} data-testid="layer-group" data-layer-id={layer.members[0]!.id} onClick={(event) => pick(layer, event)} {...dragProps(layer)}>
                <button type="button" className={iconButton} aria-label={open ? `${t('Collapse')} ${name}` : `${t('Expand')} ${name}`} aria-expanded={open} onClick={(event) => { event.stopPropagation(); setCollapsed((current) => { const next = new Set(current); if (next.has(layer.key)) next.delete(layer.key); else next.add(layer.key); return next; }); }}>
                  {open ? <ChevronDown className="h-4 w-4" aria-hidden="true" /> : <ChevronRight className="h-4 w-4" aria-hidden="true" />}
                </button>
                <LayerName name={name} label={`${t('Name of')} ${name}`} muted={layer.members.every((part) => part.hidden === true)} onRename={(next) => dispatch({ type: 'UPDATE_PART', id: layer.members[0]!.id, updates: { groupName: next } })} />
                {renderControls(layer, name)}
              </div>
              {open && (
                <ul className="ml-5 mt-0.5 flex flex-col gap-0.5 border-l border-[var(--studio-border)] pl-2">
                  {[...layer.members].reverse().map((part) => (
                    <li key={part.id}>
                      <div className={rowClass(state.selectedObjectId === part.id, false)} data-testid="layer-row" data-layer-id={part.id} onClick={(event) => { event.stopPropagation(); dispatch({ type: 'SET_SELECTED_OBJECT', id: part.id }); dispatch({ type: 'SET_SELECTED_STONES', ids: new Set() }); setMarked(new Set()); }}>
                        <LayerName name={part.name} label={`${t('Name of')} ${part.name}`} muted={part.hidden === true} onRename={(next) => dispatch({ type: 'UPDATE_PART', id: part.id, updates: { name: next } })} />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      {layers.length > 0 && (
        <details className="mt-2 text-xs text-[var(--studio-ink-muted)]">
          <summary className="cursor-pointer rounded py-1">{t('Layer shortcuts')}</summary>
          <p>{t('Select a layer to move it. Double-click its name or press F2 to rename. Shift-click several layers to group them. Drag to reorder.')}</p>
        </details>
      )}
    </section>
  );
}
