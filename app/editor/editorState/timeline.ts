import type { EditorState, EditorAction } from './types';

const LIMIT = 50;
type Target = 'parts' | 'stones';
function capture(state: EditorState) {
  const {
    parts, workingOffset, template, workingIdle, editableTemplate, selectedStoneIds, selectedObjectId, markedLayers,
    activeTool, textTool, svgTool, templateImportTool, gridTool, svgAlphabetTool, letterStencilTool, rhinestoneFontTool,
  } = state;
  return {
    parts, workingOffset, template, workingIdle, editableTemplate, selectedStoneIds, selectedObjectId, markedLayers,
    activeTool, textTool, svgTool, templateImportTool, gridTool, svgAlphabetTool, letterStencilTool, rhinestoneFontTool,
  };
}
interface Frame { target: Target; value: ReturnType<typeof capture> }
export interface Timeline { past: Frame[]; future: Frame[] }

// The old counters are views of one ordered log. Snapshots share immutable geometry and never retain the log itself.
function project(state: EditorState, timeline: Timeline, key: string | null): EditorState {
  const parts = (frames: Frame[]) => frames.filter(f => f.target === 'parts').map(f => f.value);
  const stones = (frames: Frame[]) => frames.filter(f => f.target === 'stones').map(({value}) => ({
    stones: value.editableTemplate.stones, selectedIds: value.selectedStoneIds,
  }));
  const past = parts(timeline.past), future = parts(timeline.future);
  return {
    ...state, timeline, lastUndoTarget: timeline.past.at(-1)?.target ?? 'parts',
    partsHistory: {
      lastKey: key, past: past.map(f => f.parts), workingPast: past.map(f => f.workingOffset),
      future: future.map(f => f.parts), workingFuture: future.map(f => f.workingOffset),
    },
    history: { past: stones(timeline.past), future: stones(timeline.future) },
  };
}

export function travel(state: EditorState, undo: boolean): EditorState {
  const {past, future} = state.timeline ?? {past: [], future: []};
  const frame = undo ? past.at(-1) : future[0];
  if (!frame) return state;
  const current = { target: frame.target, value: capture(state) };
  return project({ ...state, ...frame.value }, undo
    ? { past: past.slice(0,-1), future: [current, ...future] }
    : { past: [...past, current], future: future.slice(1) }, null);
}

export function record(previous: EditorState, next: EditorState, action: EditorAction): EditorState {
  if (action.type === 'SET_PARTS' || action.type === 'RESTORE_EDITABLE' || action.type === 'RESET_EDITOR') {
    return project(next, { past: [], future: [] }, null);
  }
  const timeline = previous.timeline ?? { past: [], future: [] };
  if (action.type === 'DISCARD_EDITABLE_CHANGES') {
    return project(next, { past: timeline.past.filter(s => s.target === 'parts'), future: [] }, null);
  }
  const parts = previous.partsHistory.past !== next.partsHistory.past;
  const stones = next.history.past.length > previous.history.past.length;
  if (!parts && !stones) return next;
  const target: Target = parts ? 'parts' : 'stones';
  // The first automatic repair starts a manual editing session. Undo must reveal
  // its unrepaired generated stones, just as a repair on an existing session does.
  const value = capture(previous);
  if (action.type === 'REPLACE_STONES' && !previous.editableTemplate.isEditable && previous.template) {
    value.editableTemplate = { ...next.editableTemplate, stones: previous.template.stones };
  }
  const past = [...timeline.past, { target, value }].slice(-LIMIT);
  return project(next, { past, future: [] }, parts ? next.partsHistory.lastKey : null);
}
