'use client';

import { useState } from 'react';
import { AlignHorizontalJustifyCenter, AlignVerticalJustifyCenter, ChevronDown, ChevronUp, Copy, Eye, FlipHorizontal2, FlipVertical2, Link2, Link2Off, Lock, LockOpen, RotateCw, Trash2 } from 'lucide-react';
import type { EditorAction, EditorState } from './EditorState';
import { boundsOfStones, groupMemberIds, nextPartId, partsStones } from './designParts';
import { useT } from '../lib/i18n';

const button = 'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[var(--studio-ink-secondary)] hover:bg-[var(--studio-hover-overlay)] hover:text-[var(--studio-ink)] focus:outline-none focus:ring-2 focus:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40';

/** A number that is applied when Enter is pressed or the field is left, not on every key (typing 25 must not scale by 2, then by 25). */
function CommitField({ label, value, unit, disabled, onCommit }: { label: string; value: string; unit: string; disabled?: boolean; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const parsed = Number(draft?.replace(',', '.'));
    setDraft(null);
    if (draft !== null && Number.isFinite(parsed) && String(parsed) !== value) onCommit(parsed);
  };
  return (
    <label className="inline-flex shrink-0 items-center gap-1 text-xs text-[var(--studio-ink-muted)]">
      {label}
      <input
        type="text"
        inputMode="decimal"
        disabled={disabled}
        aria-label={label}
        value={draft ?? value}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') setDraft(null);
          event.stopPropagation();
        }}
        className="w-14 rounded border border-[var(--studio-border)] bg-[var(--studio-well)] px-1.5 py-0.5 text-xs text-[var(--studio-ink)] disabled:opacity-40"
      />
      {unit}
    </label>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px shrink-0 bg-[var(--studio-border)]" />;
}

/**
 * The bar for the picked object, as in Cricut: its name and size, then Align, Rotate, Flip, Arrange, Duplicate, Lock, Hide and
 * Delete. Shown only while an object is picked. A group is moved, ordered, locked, hidden and deleted as one; turning,
 * flipping and aligning work on a single part (a group would turn each member on its own middle).
 */
export default function ObjectBar({ state, dispatch }: { state: EditorState; dispatch: React.Dispatch<EditorAction> }) {
  const t = useT();
  const [lockRatio, setLockRatio] = useState(true);
  const id = state.selectedObjectId;
  if (!id) return null;

  const working = id === 'working';
  const part = working ? null : state.parts.find((candidate) => candidate.id === id) ?? null;
  if (!working && !part) return null;
  const members = part ? groupMemberIds(state.parts, part.id) : [];
  const grouped = members.length > 1;
  const locked = part ? state.parts.filter((candidate) => members.includes(candidate.id)).some((candidate) => candidate.locked) : false;
  const bounds = working
    ? boundsOfStones(state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [])
    : boundsOfStones(partsStones(state.parts.filter((candidate) => members.includes(candidate.id))));
  const name = working ? t('Current piece') : grouped ? part!.groupName ?? t('Group') : part!.name;
  const width = bounds ? bounds.maxX - bounds.minX : 0;
  const height = bounds ? bounds.maxY - bounds.minY : 0;
  // Stone sizes do not change when an object is scaled, only the distances between the centres: the part of the size that
  // does not scale is the bounds minus the span of the centres, so a typed size is turned into a factor for the span alone.
  const centres = part ? state.parts.filter((candidate) => members.includes(candidate.id)).flatMap((candidate) => candidate.stones.map((stone) => ({ x: stone.center.x + candidate.offsetX, y: stone.center.y + candidate.offsetY }))) : [];
  const spanX = centres.length ? Math.max(...centres.map((c) => c.x)) - Math.min(...centres.map((c) => c.x)) : 0;
  const spanY = centres.length ? Math.max(...centres.map((c) => c.y)) - Math.min(...centres.map((c) => c.y)) : 0;
  const factorFor = (target: number, total: number, span: number) => (span > 0 ? (target - (total - span)) / span : null);
  const size = bounds ? `${width.toFixed(1)} × ${height.toFixed(1)} mm` : '';
  const single = part !== null && !grouped && !locked;

  const remove = () => {
    if (part) {
      dispatch({ type: 'REMOVE_PART', id: part.id });
      return;
    }
    // The piece being made is kept as a part first and removed, so Undo brings it back (same as the Delete key).
    const stones = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
    if (stones.length === 0) return;
    const partId = nextPartId(state.parts);
    dispatch({ type: 'ADD_PART', part: { id: partId, name: 'Deleted', offsetX: 0, offsetY: 0, stones: stones.map((stone) => ({ ...stone, metadata: undefined })) as never } });
    dispatch({ type: 'REMOVE_PART', id: partId });
    if (state.editableTemplate.isEditable) dispatch({ type: 'DISCARD_EDITABLE_CHANGES' });
    dispatch({ type: 'SET_TEMPLATE', template: null });
    dispatch({ type: 'SET_SELECTED_OBJECT', id: null });
  };

  return (
    <div role="toolbar" aria-label={t('Selected object')} data-testid="object-bar" className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[var(--studio-border)] bg-[var(--studio-surface)] px-2 py-1">
      <span className="mr-1 max-w-[10rem] shrink-0 truncate text-xs font-semibold text-[var(--studio-ink)]" title={name}>{name}</span>
      {part && !locked && bounds ? (
        <>
          <CommitField label={t('W')} unit="mm" value={width.toFixed(1)} onCommit={(next) => { const factor = factorFor(next, width, spanX); if (factor !== null && factor > 0) dispatch({ type: 'TRANSFORM_OBJECT', id: part.id, ...(lockRatio ? { scale: factor } : { scaleX: factor }) }); }} />
          <button type="button" className={button} aria-pressed={lockRatio} title={lockRatio ? t('Width and height change together (click to change them one at a time)') : t('Width and height change one at a time (click to keep the proportions)')} aria-label={t('Keep proportions')} onClick={() => setLockRatio(!lockRatio)}>
            {lockRatio ? <Link2 className="h-4 w-4" aria-hidden="true" /> : <Link2Off className="h-4 w-4" aria-hidden="true" />}
          </button>
          <CommitField label={t('H')} unit="mm" value={height.toFixed(1)} onCommit={(next) => { const factor = factorFor(next, height, spanY); if (factor !== null && factor > 0) dispatch({ type: 'TRANSFORM_OBJECT', id: part.id, ...(lockRatio ? { scale: factor } : { scaleY: factor }) }); }} />
          <CommitField label={t('Rotate')} unit="°" value="0" onCommit={(next) => dispatch({ type: 'TRANSFORM_OBJECT', id: part.id, degrees: next })} />
          <span className="sr-only" data-testid="object-bar-size">{size}</span>
        </>
      ) : (
        <span className="mr-1 shrink-0 text-xs text-[var(--studio-ink-muted)]" data-testid="object-bar-size">{size}</span>
      )}
      <Divider />
      {working ? (
        <>
          <button type="button" className={button} title={t('Centre this piece')} aria-label={t('Centre this piece')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'center' })}>
            <AlignHorizontalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} title={t('Centre this piece vertically')} aria-label={t('Centre this piece vertically')} onClick={() => dispatch({ type: 'ALIGN_WORKING', align: 'middle' })}>
            <AlignVerticalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      ) : (
        <>
          <button type="button" className={button} disabled={!single} title={t('Centre horizontally')} aria-label={t('Centre horizontally')} onClick={() => dispatch({ type: 'ALIGN_PART', id: part!.id, align: 'center' })}>
            <AlignHorizontalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} disabled={!single} title={t('Centre vertically')} aria-label={t('Centre vertically')} onClick={() => dispatch({ type: 'ALIGN_PART', id: part!.id, align: 'middle' })}>
            <AlignVerticalJustifyCenter className="h-4 w-4" aria-hidden="true" />
          </button>
          <Divider />
          <button type="button" className={button} disabled={!single} title={t('Rotate a quarter turn')} aria-label={t('Rotate a quarter turn')} onClick={() => dispatch({ type: 'TRANSFORM_PART', id: part!.id, op: 'rotate-cw' })}>
            <RotateCw className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} disabled={!single} title={t('Flip left to right')} aria-label={t('Flip left to right')} onClick={() => dispatch({ type: 'TRANSFORM_PART', id: part!.id, op: 'flip-horizontal' })}>
            <FlipHorizontal2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} disabled={!single} title={t('Flip top to bottom')} aria-label={t('Flip top to bottom')} onClick={() => dispatch({ type: 'TRANSFORM_PART', id: part!.id, op: 'flip-vertical' })}>
            <FlipVertical2 className="h-4 w-4" aria-hidden="true" />
          </button>
          <Divider />
          <button type="button" className={button} title={t('Bring forward')} aria-label={t('Bring forward')} onClick={() => dispatch({ type: 'MOVE_LAYER', id: part!.id, direction: 'up' })}>
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} title={t('Send backward')} aria-label={t('Send backward')} onClick={() => dispatch({ type: 'MOVE_LAYER', id: part!.id, direction: 'down' })}>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
          <button type="button" className={button} title={t('Duplicate')} aria-label={t('Duplicate')} onClick={() => dispatch({ type: 'DUPLICATE_PART', id: part!.id })}>
            <Copy className="h-4 w-4" aria-hidden="true" />
          </button>
          {part!.source && (
            <button type="button" className={button} disabled={locked || state.editableTemplate.isEditable} title={state.editableTemplate.isEditable ? t('Finish or discard the stone edits first.') : (part!.source.tool === 'svg' ? t('Take this shape back to the Artwork tool to change the artwork.') : t('Take this shape back to the Text tool to change the text.'))} onClick={() => dispatch({ type: 'EDIT_PART_SOURCE', id: part!.id })}>
              {part!.source.tool === 'svg' ? t('Edit artwork') : t('Edit text')}
            </button>
          )}
          <Divider />
          <button type="button" className={button} aria-pressed={locked} title={locked ? t('Locked: it cannot be moved or changed. Click to unlock.') : t('Lock this layer so it cannot be moved or changed by mistake.')} aria-label={locked ? t('Unlock') : t('Lock')} onClick={() => dispatch({ type: 'UPDATE_PART', id: part!.id, updates: { locked: !locked } })}>
            {locked ? <Lock className="h-4 w-4" aria-hidden="true" /> : <LockOpen className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button type="button" className={button} title={t('Hide: leaves it out of the canvas and the export without deleting it.')} aria-label={t('Hide')} onClick={() => { dispatch({ type: 'UPDATE_PART', id: part!.id, updates: { hidden: true } }); dispatch({ type: 'SET_SELECTED_OBJECT', id: null }); }}>
            <Eye className="h-4 w-4" aria-hidden="true" />
          </button>
        </>
      )}
      <Divider />
      <button type="button" className={button} disabled={locked} title={t('Delete (Undo brings it back)')} aria-label={t('Delete')} onClick={remove}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
