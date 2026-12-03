'use client';

import { useState } from 'react';
import { Redo2, Undo2 } from 'lucide-react';
import { useT } from '../lib/i18n';
import type { useModelEdit } from './useModelEdit';

type Edit = ReturnType<typeof useModelEdit>;

const button = 'rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-2 py-1.5 font-medium hover:bg-[var(--studio-surface-hover)] disabled:cursor-not-allowed disabled:opacity-40';
const field = 'w-16 rounded-md border border-[var(--studio-border)] bg-[var(--studio-well)] px-1.5 py-1 text-xs text-[var(--studio-ink)]';

/** The tools under the Edit view: step back, symmetric work, exact moves by a number of millimetres, split and join, and pulling a face out. */
export default function EditBar({ edit, busy }: { edit: Edit; busy: boolean }) {
  const t = useT();
  const [step, setStep] = useState(1);
  const [pull, setPull] = useState(10);
  const [scalePct, setScalePct] = useState(100);
  const [resizePct, setResizePct] = useState(110);
  const [turn, setTurn] = useState(15);
  const corners = edit.selection.vertices.length;
  const nothing = corners === 0 || busy;
  const status = edit.selection.face !== null ? t('A face with {n} corners is selected.', { n: corners }) : corners === 0 ? t('Click a corner or a face to select it.') : corners === 1 ? t('1 corner selected.') : t('{n} corners selected.', { n: corners });
  const number = (value: string, fallback: number) => (Number.isFinite(Number(value)) && value.trim() !== '' ? Number(value) : fallback);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-[var(--studio-border)] bg-[var(--studio-surface)] px-4 py-2 text-xs text-[var(--studio-ink-secondary)]">
      <span className="min-w-[10rem]" role="status" data-testid="edit-status">{status}</span>

      <span className="inline-flex gap-1">
        <button type="button" onClick={edit.undo} disabled={!edit.canUndo || busy} className={button} aria-label={t('Undo')} title={t('Undo the last change (Ctrl+Z).')}><Undo2 className="h-4 w-4" aria-hidden="true" /></button>
        <button type="button" onClick={edit.redo} disabled={!edit.canRedo || busy} className={button} aria-label={t('Redo')} title={t('Do the undone change again (Ctrl+Shift+Z).')}><Redo2 className="h-4 w-4" aria-hidden="true" /></button>
      </span>

      <label className="inline-flex items-center gap-1.5" title={t('Drag a rectangle on the picture to select every corner inside it, also those at the back (hold Shift to add). The view does not turn while this is on.')}>
        <input type="checkbox" checked={edit.boxMode} onChange={(event) => edit.setBoxMode(event.target.checked)} />
        {t('Box select')}
      </label>

      <label className="inline-flex items-center gap-1.5" title={t('Moves, splits and pull-outs are mirrored left to right across the middle of the model.')}>
        <input type="checkbox" checked={edit.symmetric} onChange={(event) => edit.setSymmetric(event.target.checked)} />
        {t('Symmetric')}
      </label>

      <span className="inline-flex items-center gap-1">
        <label className="inline-flex items-center gap-1.5">
          {t('Move by')}
          <input type="number" min={0.1} step={0.5} value={step} onChange={(event) => setStep(Math.max(0.1, number(event.target.value, 1)))} className={field} aria-label={t('Millimetres to move by')} />
          {t('mm')}
        </label>
        {(['x', 'y', 'z'] as const).map((axis) => (
          <span key={axis} className="inline-flex">
            <button type="button" disabled={nothing} onClick={() => edit.nudge(axis, -step)} className={`${button} rounded-r-none`} aria-label={`${axis.toUpperCase()} −`}>{axis.toUpperCase()}−</button>
            <button type="button" disabled={nothing} onClick={() => edit.nudge(axis, step)} className={`${button} -ml-px rounded-l-none`} aria-label={`${axis.toUpperCase()} +`}>{axis.toUpperCase()}+</button>
          </span>
        ))}
      </span>

      <span className="inline-flex items-center gap-1.5">
        <label className="inline-flex items-center gap-1.5">
          {t('Scale selection')}
          <input type="number" min={5} max={2000} step={5} value={resizePct} onChange={(event) => setResizePct(Math.min(2000, Math.max(5, number(event.target.value, 100))))} className={field} aria-label={t('Size of the selected corners compared with now, in percent')} />
          %
        </label>
        <button type="button" disabled={!edit.canScale || busy || resizePct === 100} onClick={() => edit.scale(resizePct / 100)} className={button} title={t('Select two or more corners, then make them bigger or smaller around their middle (100 % changes nothing).')}>{t('Scale')}</button>
      </span>

      <span className="inline-flex items-center gap-1">
        <label className="inline-flex items-center gap-1.5" title={t('Select two or more corners, then turn them around their middle. Not available in symmetric mode.')}>
          {t('Turn by')}
          <input type="number" min={1} max={180} step={5} value={turn} onChange={(event) => setTurn(Math.min(180, Math.max(1, number(event.target.value, 15))))} className={field} aria-label={t('Degrees to turn by')} />
          °
        </label>
        {(['x', 'y', 'z'] as const).map((axis) => (
          <span key={axis} className="inline-flex">
            <button type="button" disabled={!edit.canRotate || busy} onClick={() => edit.rotate(axis, -turn)} className={`${button} rounded-r-none`} aria-label={`${t('Turn')} ${axis.toUpperCase()} −`}>↻{axis.toUpperCase()}−</button>
            <button type="button" disabled={!edit.canRotate || busy} onClick={() => edit.rotate(axis, turn)} className={`${button} -ml-px rounded-l-none`} aria-label={`${t('Turn')} ${axis.toUpperCase()} +`}>↻{axis.toUpperCase()}+</button>
          </span>
        ))}
      </span>

      <button type="button" disabled={!edit.canSplit || busy} onClick={edit.split} className={button} title={t('Select the two corners of an edge, then split it: a new corner appears in the middle, ready to be moved.')}>{t('Split edge')}</button>
      <button type="button" disabled={!edit.canJoin || busy} onClick={edit.join} className={button} title={t('Select the two corners of an edge, then join them into one corner. This takes detail away.')}>{t('Join corners')}</button>

      <button type="button" disabled={busy} onClick={edit.mirrorToWhole} className={button} title={t('For a half model: adds a mirrored copy across its flat side (left to right), so the model becomes whole.')}>{t('Mirror half into whole')}</button>
      <button type="button" disabled={!edit.canMakeFace || busy} onClick={edit.makeFace} className={button} title={t('Select three or more corners, then make a face between them, for example to close an opening.')}>{t('Add face')}</button>
      <button type="button" disabled={!edit.canRemoveCorners || busy} onClick={edit.removeCorners} className={button} title={t('Delete the selected corners and every face that uses them: the model gets an opening there.')}>{t('Delete corners')}</button>
      <button type="button" disabled={!edit.canRemoveFace || busy} onClick={edit.removeFace} className={button} title={t('Select a face, then delete it: the model gets an opening where the face was.')}>{t('Delete face')}</button>

      <span className="inline-flex items-center gap-1.5">
        <label className="inline-flex items-center gap-1.5">
          {t('Pull out')}
          <input type="number" step={1} value={pull} onChange={(event) => setPull(number(event.target.value, 10))} className={field} aria-label={t('Millimetres to pull the face out by (negative pushes it in)')} />
          {t('mm')}
        </label>
        <label className="inline-flex items-center gap-1.5">
          {t('top size')}
          <input type="number" min={5} max={400} step={5} value={scalePct} onChange={(event) => setScalePct(Math.min(400, Math.max(5, number(event.target.value, 100))))} className={field} aria-label={t('Size of the top compared with the face, in percent')} />
          %
        </label>
        <button type="button" disabled={!edit.canPullOut || busy || pull === 0} onClick={() => edit.pullOut(pull, scalePct / 100)} className={button} title={t('Select a face, then pull it out from the model (a negative number pushes it in). The top can be smaller or bigger than the face.')}>{t('Pull out face')}</button>
        <button type="button" disabled={!edit.canPeak || busy || pull === 0} onClick={() => edit.peak(pull)} className={button} title={t('Select a face, then split it into triangles around a new corner in the middle, pulled out by the Pull out number (negative pushes it in). The new corner is selected, ready to be moved.')}>{t('Raise a peak')}</button>
      </span>
    </div>
  );
}
