import { describe, expect, it } from 'vitest';
import { DEFAULT_EDITOR_STATE, editorReducer, type EditorState } from '../app/editor/EditorState';

describe('the Pen in a design with no template', () => {
  it('starts an empty editable design, so the first stone is kept', () => {
    let state: EditorState = { ...structuredClone(DEFAULT_EDITOR_STATE), template: null };
    state = editorReducer(state, { type: 'CONVERT_TO_EDITABLE' });
    expect(state.editableTemplate.isEditable).toBe(true);
    state = editorReducer(state, {
      type: 'ADD_STONES',
      stones: [{ id: 's1', center: { x: 10, y: 10 }, holeDiameterMm: 3, stoneSize: 'SS10' }],
    });
    expect(state.editableTemplate.stones).toHaveLength(1);
  });
});
