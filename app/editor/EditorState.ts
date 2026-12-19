import { applyHoleValues, fitGenerated } from '@/src/lib/rhinestone-engine/profiles/productionCalibration';
import { record, travel } from './editorState/timeline';
import { withStoneColour } from './stoneColours';
import { getMinimumEdgeSpacingMm } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { basicShapeOutline, outlineAtOrigin, combineOutlines, translateOutline, transformOutline } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';
import { fillOutline } from '@/src/lib/rhinestone-engine/combine/fillOutline';
import { wouldCollide, wouldMoveCauseCollision } from './collisionDetection';
import { applyWorkspaceDefaults } from './newProjectDefaults';
import { alignDelta, alignDeltaY, isVerticalAlign, worstNeighbour, boundsOfStones, offsetBelow, partsStones, groupMemberIds, nextGroupId, transformAbout, minScaleFactor, MAX_OBJECT_SCALE, MIN_OBJECT_SCALE, tightestGap, translateStones, translateTemplate, nextPartId, type DesignPart } from './designParts';
import { EditorAction, EditorState, HistoryEntry } from './editorState/types';
import { DEFAULT_EDITOR_STATE } from './editorState/defaults';
import { inferEditableSourceGenerator, normalizeRhinestoneFontToolUpdate, normalizeSvgToolUpdate, normalizeTextToolUpdate } from './editorState/normalize';
export * from './editorState/types';
export * from './editorState/defaults';
export * from './editorState/normalize';

const PARTS_HISTORY_LIMIT = 50;

/** New parts with the old ones kept for undo. The same `key` twice in a row (typing a position) is one step. */
/** A locked part is left exactly as it is by every action that would change its stones or place. */
const isLockedPart = (state: EditorState, id: string) => state.parts.some((part) => part.id === id && part.locked === true);
/** The same for a part's whole group: one locked member keeps the others where they are. */
const isLockedGroup = (state: EditorState, id: string) => groupMemberIds(state.parts, id).some((member) => isLockedPart(state, member));

/** The part with its outline changed (in the part's own coordinates) and its stones filled again to match. */
function refilled(part: DesignPart, outline: NonNullable<DesignPart['outline']>): DesignPart {
  const stones = fillOutline(outline, { stoneSize: part.fill?.stoneSize ?? part.stones[0]?.stoneSize ?? 'SS10', spacingMm: part.fill?.spacingMm });
  // A resized or turned shape no longer matches what its tool would make.
  return { ...part, outline, stones, source: undefined, originalSource: part.source ?? part.originalSource };
}

function withPartsHistory(state: EditorState, parts: DesignPart[], key: string | null): EditorState {
  const { past, lastKey } = state.partsHistory;
  const merge = key !== null && key === lastKey;
  const workingPast = state.partsHistory.workingPast;
  return {
    ...state,
    parts,
    partsHistory: {
      past: merge ? past : [...past, state.parts].slice(-PARTS_HISTORY_LIMIT),
      // Where the piece being made stood at each step, so Undo puts it back too.
      workingPast: merge ? workingPast : [...workingPast, state.workingOffset].slice(-PARTS_HISTORY_LIMIT),
      future: [],
      workingFuture: [],
      lastKey: key,
    },
  };
}

/** The piece being made moved to an offset, wherever its stones are (generated or already editable). */
function withWorkingAt(state: EditorState, x: number, y: number): EditorState {
  const dx = x - state.workingOffset.x;
  const dy = y - state.workingOffset.y;
  if (dx === 0 && dy === 0) return state;
  const editable = state.editableTemplate;
  return {
    ...state,
    workingOffset: { x, y },
    template: state.template ? translateTemplate(state.template, dx, dy) : null,
    editableTemplate: editable.isEditable
      ? {
          ...editable,
          stones: translateStones(editable.stones, dx, dy),
          originalTemplate: editable.originalTemplate ? translateTemplate(editable.originalTemplate, dx, dy) : null,
        }
      : editable,
  };
}

/** "YOUR NAME design": the words of the first line, so a design is never "Untitled Project" once it has text. */
export function projectNameFromText(text: string): string {
  const firstLine = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim()).find((line) => line.length > 0);
  if (!firstLine) return 'Untitled Project';
  const words = firstLine.length > 28 ? `${firstLine.slice(0, 27).trimEnd()}…` : firstLine;
  return `${words} design`;
}

function withAutoName(state: EditorState, text: string): EditorState {
  if (!state.projectNameIsAuto) return state;
  const name = projectNameFromText(text);
  return name === state.projectName ? state : { ...state, projectName: name };
}

function reject(state: EditorState, action: EditorAction, neighbour?: string | number | boolean) {
  if (!action.feedback) return state;
  return { ...state, blockedBy: state.parts.find(part => part.id === neighbour)?.name ?? '' };
}

/** Moving two vector outlines over one another is required for Combine. Keep their draft overlap visible to export QA. */
function blockedMove(state: EditorState, next: EditorState, action: EditorAction) {
  const working = action.type === 'MOVE_WORKING' || action.type === 'ALIGN_WORKING' ||
    action.type === 'MOVE_STONES' || action.type === 'UPDATE_STONE' || action.type === 'ADD_STONES' ||
    action.type === 'ALIGN_STONES' || action.type === 'DUPLICATE_STONES' || action.type === 'PASTE_STONES';
  if (!working && action.type !== 'MOVE_PARTS' && action.type !== 'ALIGN_PART' &&
      !(action.type === 'UPDATE_PART' && (action.updates.offsetX !== undefined || action.updates.offsetY !== undefined))) return;
  const live = (s: EditorState) => s.editableTemplate.isEditable ? s.editableTemplate.stones : s.template?.stones ?? [];
  const changed = state.parts.filter((part, i) => part !== next.parts[i]);
  const ids = new Set(changed.map(part => part.id));
  const combining = changed.length && changed.every(part => !!part.outline);
  const others = partsStones(state.parts.filter(part => !ids.has(part.id) && !(combining && part.outline)));
  if (!working) others.push(...live(state));
  const own = (s: EditorState) => working ? live(s) : partsStones(s.parts.filter(part => ids.has(part.id)));
  const gap = getMinimumEdgeSpacingMm();
  const after = worstNeighbour(own(next), others, gap);
  if (after.neighbour && after.gap < gap - 1e-9 && after.gap < worstNeighbour(own(state), others, gap).gap - 1e-9) {
    return reject(state, action, after.neighbour.metadata?.partId);
  }
}

const geometryActions = new Set<EditorAction['type']>([
  'KEEP_WORKING', 'EDIT_PART', 'MOVE_PARTS', 'UPDATE_PART', 'MOVE_WORKING', 'ALIGN_PART', 'ALIGN_WORKING',
  'TRANSFORM_PART', 'TRANSFORM_OBJECT', 'TURN_PART_BY', 'SPREAD_PART', 'DUPLICATE_PART',
  'CONVERT_TO_EDITABLE', 'MOVE_STONES', 'UPDATE_STONE', 'ADD_STONES', 'REPLACE_STONES',
  'PASTE_STONES', 'ALIGN_STONES', 'DUPLICATE_STONES',
]);

// Use the very geometry the operator sees. Never use a previous render's entire state
// as an action payload: pointer and keyboard events can be batched together.
function geometryForCommand(raw: EditorState, action: EditorAction) {
  const values = action.measured;
  if (!values?.size || !geometryActions.has(action.type)) return raw;
  const { template, editableTemplate } = raw;
  const shown = template && applyHoleValues(template.stones, values);
  return {
    ...raw,
    template: template && shown && shown !== template.stones ? fitGenerated({ ...template, stones: shown }) : template,
    editableTemplate: { ...editableTemplate, stones: applyHoleValues(editableTemplate.stones, values) },
    parts: raw.parts.map(p => ({ ...p, stones: applyHoleValues(p.stones, values) })),
  };
}

export function editorReducer(raw: EditorState, action: EditorAction): EditorState {
  if (action.type === 'UNDO' || action.type === 'UNDO_ANY' || action.type === 'UNDO_PARTS') return travel(raw, true);
  if (action.type === 'REDO' || action.type === 'REDO_ANY' || action.type === 'REDO_PARTS') return travel(raw, false);
  const state = geometryForCommand(raw, action);
  let next = reduceEditor(state, action);
  if (next === state) return raw;
  if (next.blockedBy !== undefined && next.parts === state.parts && next.blockedBy !== state.blockedBy) {
    return { ...raw, blockedBy: next.blockedBy };
  }
  const blocked = blockedMove(state, next, action);
  if (blocked) return blocked === state ? raw : { ...raw, blockedBy: blocked.blockedBy };
  if (next.blockedBy !== undefined && (next.parts !== state.parts || next.workingOffset !== state.workingOffset || next.editableTemplate !== state.editableTemplate || action.type === 'SET_SELECTED_OBJECT')) {
    next = { ...next, blockedBy: undefined };
  }
  const picked = next.selectedObjectId;
  const selectedObjectId = picked !== null && picked !== 'working' && !next.parts.some((part) => part.id === picked) ? null : picked;
  const alive = next.markedLayers.filter((key) => next.parts.some((part) => (part.groupId ?? part.id) === key));
  const markedLayers = alive.length === next.markedLayers.length ? next.markedLayers : alive;
  const cleaned = selectedObjectId === next.selectedObjectId && markedLayers === next.markedLayers ? next : { ...next, selectedObjectId, markedLayers };
  if (state === raw) return record(raw, cleaned, action);
  // Retain original geometry on untouched layers. The edited object alone adopts
  // its displayed centres. Undo always starts with the original document.
  const originals = new Map(state.parts.map((part, i) => [part, raw.parts[i]!]));
  return record(raw, {
    ...cleaned,
    template: cleaned.template === state.template ? raw.template : cleaned.template,
    editableTemplate: cleaned.editableTemplate === state.editableTemplate ? raw.editableTemplate : cleaned.editableTemplate,
    parts: cleaned.parts === state.parts ? raw.parts : cleaned.parts.map(part => originals.get(part) ?? part),
  }, action);
}

function reduceEditor(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'SET_SELECTED_OBJECT':
      // Picking one object lets go of any marked set.
      return state.selectedObjectId === action.id && state.markedLayers.length === 0 ? state : { ...state, selectedObjectId: action.id, markedLayers: [] };

    case 'SET_MARKED_LAYERS':
      return action.keys.length === state.markedLayers.length && action.keys.every((key, index) => key === state.markedLayers[index]) ? state : { ...state, markedLayers: action.keys };

    case 'MOVE_PARTS': {
      // Every layer in the set moves by the same distance (a group with its members); none moves if one is locked.
      const ids = new Set(action.ids.flatMap((id) => groupMemberIds(state.parts, id)));
      if (ids.size === 0 || [...ids].some((id) => isLockedPart(state, id))) return state;
      const round = (value: number) => Math.round(value * 1e4) / 1e4;
      return withPartsHistory(state, state.parts.map((part) => (ids.has(part.id) ? { ...part, offsetX: round(part.offsetX + action.dx), offsetY: round(part.offsetY + action.dy) } : part)), action.key ?? null);
    }

    case 'REMOVE_PARTS': {
      const gone = new Set(action.ids.flatMap((id) => groupMemberIds(state.parts, id)));
      if (gone.size === 0 || [...gone].some((id) => isLockedPart(state, id))) return state;
      return { ...withPartsHistory(state, state.parts.filter((part) => !gone.has(part.id)), null), markedLayers: [] };
    }

    case 'APPLY_PATTERN': {
      // Preserve a layer being edited. Replacing the draft is a single undo step.
      const base = state.editableTemplate.editingPart
        ? reduceEditor(state, { type: 'KEEP_WORKING', name: state.editableTemplate.editingPart.name })
        : withPartsHistory(state, state.parts, null);
      return {
        ...base, activeTool: 'grid', workingIdle: false, gridTool: { ...base.gridTool, ...action.updates },
        template: translateTemplate(action.template, base.workingOffset.x, base.workingOffset.y),
        selectedObjectId: null, markedLayers: [], selectedStoneIds: new Set(),
        editableTemplate: DEFAULT_EDITOR_STATE.editableTemplate,
      };
    }

    case 'SET_ACTIVE_TOOL':
      return { ...state, activeTool: action.tool, workingIdle: action.tool === 'select' && state.workingIdle };
    
    case 'SET_DESIGN_STONE_COLOUR':
      return { ...state, designStoneColour: action.colour };

    case 'SET_STONES_COLOUR': {
      if (!state.editableTemplate.isEditable || action.ids.length === 0) return state;
      const ids = new Set(action.ids);
      const historyEntry: HistoryEntry = { stones: state.editableTemplate.stones, selectedIds: new Set(state.selectedStoneIds) };
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: state.editableTemplate.stones.map((stone) => (ids.has(stone.id) ? withStoneColour(stone, action.colour) : stone)),
        },
        history: { past: [...state.history.past, historyEntry], future: [] },
      };
    }

    case 'SET_PROJECT_NAME':
      return { ...state, projectName: action.name, projectNameIsAuto: action.auto === true };
    
    case 'UPDATE_TEXT_TOOL':
      return withAutoName(
        { ...state, textTool: normalizeTextToolUpdate(state.textTool, action.updates) },
        action.updates.text ?? state.textTool.text,
      );
    
    case 'UPDATE_SVG_TOOL':
      return { ...state, svgTool: normalizeSvgToolUpdate(state.svgTool, action.updates) };
    
    case 'UPDATE_GRID_TOOL':
      return { ...state, gridTool: { ...state.gridTool, ...action.updates } };
    
    case 'UPDATE_MANUAL_TOOL':
      return { ...state, manualTool: { ...state.manualTool, ...action.updates } };
    
    case 'UPDATE_RHINESTONE_FONT_TOOL':
      return withAutoName(
        {
          ...state,
          rhinestoneFontTool: normalizeRhinestoneFontToolUpdate(state.rhinestoneFontTool, action.updates),
        },
        action.updates.text ?? state.rhinestoneFontTool.text,
      );
    
    case 'UPDATE_SVG_ALPHABET_TOOL':
      return { ...state, svgAlphabetTool: { ...state.svgAlphabetTool, ...action.updates } };
    
    case 'UPDATE_LETTER_STENCIL_TOOL':
      return { ...state, letterStencilTool: { ...state.letterStencilTool, ...action.updates } };
    
    case 'UPDATE_TEMPLATE_IMPORT_TOOL':
      return { ...state, templateImportTool: { ...state.templateImportTool, ...action.updates } };
    
    case 'APPLY_AUTO': {
      const template = translateTemplate(action.template, state.workingOffset.x, state.workingOffset.y);
      return {
        ...state, workingIdle:false, template, svgTool:normalizeSvgToolUpdate(state.svgTool,action.updates),
        editableTemplate:{isEditable:true, stones:template.stones, originalTemplate:template, sourceGenerator:inferEditableSourceGenerator(state)},
        selectedStoneIds:new Set(),
        history:{past:[...state.history.past,{stones:state.editableTemplate.stones, selectedIds:state.selectedStoneIds}],future:[]},
      };
    }
    case 'SET_TEMPLATE': {
      // Generation sets `null` again for every settings change on an empty design; no new state, no render.
      if (state.workingIdle || state.template === action.template) return state;
      // The generator always draws at its own origin; the piece's place in the design is applied here.
      const placed = action.template ? translateTemplate(action.template, state.workingOffset.x, state.workingOffset.y) : null;
      return { ...state, template: placed };
    }

    case 'DELETE_WORKING':
    case 'KEEP_WORKING': {
      const stones = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      if (stones.length === 0) return state;
      const editing = state.editableTemplate.editingPart;
      const source = editing ? editing.source : state.activeTool === 'svg' || state.template?.id === 'svg-preview' || state.template?.id === 'image-preview'
        ? { tool: 'svg' as const, settings: { ...state.svgTool }, origin: { x: -state.workingOffset.x, y: -state.workingOffset.y } }
        : state.activeTool === 'text' || state.template?.id?.includes('text')
          ? { tool: 'text' as const, settings: { ...state.textTool }, origin: { x: -state.workingOffset.x, y: -state.workingOffset.y } }
          : undefined;
      // Atomically consume the live design. A late generator result cannot create a second copy.
      const empty: EditorState = {
        ...state, activeTool: 'select', workingIdle: true, template: null,
        editableTemplate: { isEditable: false, stones: [], originalTemplate: null, sourceGenerator: null },
        textTool: { ...state.textTool, text: '' },
        svgTool: { ...state.svgTool, uploadedSvgText: null, uploadedImageDataUrl: null, svgFileName: null, imageFileName: null },
        templateImportTool: { ...DEFAULT_EDITOR_STATE.templateImportTool },
        rhinestoneFontTool: { ...state.rhinestoneFontTool, text: '' },
        svgAlphabetTool: { ...state.svgAlphabetTool, text: '' },
        letterStencilTool: { ...state.letterStencilTool, text: '' },
        selectedObjectId: null, selectedStoneIds: new Set(), markedLayers: [],
      };
      if (action.type === 'DELETE_WORKING') return withPartsHistory(empty, state.parts, null);
      const part: DesignPart = {
        id: editing && !state.parts.some(p => p.id === editing.id) ? editing.id : nextPartId(state.parts),
        name: editing?.name ?? action.name, offsetX: editing?.offsetX ?? 0, offsetY: editing?.offsetY ?? 0,
        stones: stones.map(stone => ({ ...stone, center: {
          x: stone.center.x - (editing?.offsetX ?? 0),
          y: stone.center.y - (editing?.offsetY ?? 0),
        } })), source,
      };
      const added = { ...empty, parts: [...state.parts, part] };
      const transform = action.scale !== undefined || action.scaleX !== undefined || action.scaleY !== undefined || action.degrees !== undefined || action.flip !== undefined;
      const result = transform ? reduceEditor(added, { ...action, type: 'TRANSFORM_OBJECT', id: part.id }) : added;
      if (transform && result.parts === added.parts) {
        return result.blockedBy === undefined ? state : { ...state, blockedBy: result.blockedBy };
      }
      const placed = partsStones(result.parts);
      const next = offsetBelow(placed, 0, 0);
      return { ...withPartsHistory(empty, result.parts, null), workingOffset: next, selectedObjectId: part.id };
    }

    case 'ADD_PART':
      return withPartsHistory(state, [...state.parts, action.part], null);

    case 'REMOVE_PART': {
      // A group is removed whole, and not at all while any member is locked.
      if (isLockedGroup(state, action.id)) return state;
      const gone = new Set(groupMemberIds(state.parts, action.id));
      return withPartsHistory(state, state.parts.filter((part) => !gone.has(part.id)), null);
    }

    case 'UPDATE_PART': {
      const moving = action.updates.offsetX !== undefined || action.updates.offsetY !== undefined;
      if (moving && isLockedGroup(state, action.id)) return state;
      // Locking, hiding and unlocking are one undo step of their own, and go for the whole group.
      if (action.updates.locked !== undefined || action.updates.hidden !== undefined) {
        const members = new Set(groupMemberIds(state.parts, action.id));
        return withPartsHistory(state, state.parts.map((part) => (members.has(part.id) ? { ...part, ...action.updates } : part)), null);
      }
      if (action.updates.groupName !== undefined) {
        const members = new Set(groupMemberIds(state.parts, action.id));
        return { ...state, parts: state.parts.map((part) => (members.has(part.id) ? { ...part, groupName: action.updates.groupName } : part)) };
      }
      if (moving) {
        // Moving one member of a group moves the others by the same distance.
        const target = state.parts.find((part) => part.id === action.id);
        if (!target) return state;
        const dx = (action.updates.offsetX ?? target.offsetX) - target.offsetX;
        const dy = (action.updates.offsetY ?? target.offsetY) - target.offsetY;
        const members = new Set(groupMemberIds(state.parts, action.id));
        const parts = state.parts.map((part) => {
          if (part.id === action.id) return { ...part, ...action.updates };
          return members.has(part.id) ? { ...part, offsetX: Math.round((part.offsetX + dx) * 1e4) / 1e4, offsetY: Math.round((part.offsetY + dy) * 1e4) / 1e4 } : part;
        });
        return withPartsHistory(state, parts, `move:${action.id}`);
      }
      // Renaming is not worth an undo step.
      return { ...state, parts: state.parts.map((part) => (part.id === action.id ? { ...part, ...action.updates } : part)) };
    }

    case 'TRANSFORM_OBJECT': {
      if (isLockedGroup(state, action.id)) return state;
      const memberIds = new Set(groupMemberIds(state.parts, action.id));
      const members = state.parts.filter((part) => memberIds.has(part.id));
      const inWorld = members.flatMap((part) => part.stones.map((stone) => ({ ...stone, center: { x: stone.center.x + part.offsetX, y: stone.center.y + part.offsetY } })));
      const bounds = boundsOfStones(inWorld);
      if (!bounds) return state;
      const centre = action.about && Number.isFinite(action.about.x) && Number.isFinite(action.about.y) ? action.about : { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2 };
      const requested = Number.isFinite(action.scale) ? action.scale! : 1;
      // Never so small that two holes end up closer than the material allows, and never absurdly large.
      const floor = members.some((part) => !part.outline) && requested < 1 ? minScaleFactor(inWorld, getMinimumEdgeSpacingMm()) : MIN_OBJECT_SCALE;
      const scale = Math.min(MAX_OBJECT_SCALE, Math.max(floor, requested));
      const clampAxis = (value: number | undefined) => (value !== undefined && Number.isFinite(value) ? Math.min(MAX_OBJECT_SCALE, Math.max(MIN_OBJECT_SCALE, value)) : 1);
      const scaleX = clampAxis(action.scaleX);
      const scaleY = clampAxis(action.scaleY);
      const degrees = Number.isFinite(action.degrees) ? action.degrees! : 0;
      if (scale === 1 && scaleX === 1 && scaleY === 1 && degrees % 360 === 0 && !action.flip) return state;
      const change = { scale, scaleX, scaleY, degrees, flip: action.flip };
      // The moved object must not end up closer to the rest of the design (the piece being made, other parts) than the material allows.
      const minGap = getMinimumEdgeSpacingMm();
      const others = [
        ...(state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? []),
        ...partsStones(state.parts.filter((part) => !memberIds.has(part.id))),
      ];
      // The tightest edge-to-edge gap between the moved stones and `others`. A transform may not leave it below the material's
      // minimum unless it was already that tight and is not made tighter (an existing violation may be improved, never worsened).
      const makesWorse = (before: number, afterGap: number) => afterGap < minGap - 1e-9 && afterGap < before - 1e-9;
      const parts = state.parts.map((part) => {
        if (!memberIds.has(part.id)) return part;
        if (part.outline) {
          // A shape is resized or turned as an outline and filled again, so it keeps its stone spacing.
          const world = translateOutline(part.outline, part.offsetX, part.offsetY);
          const shape = refilled(part, translateOutline(transformOutline(world, centre, change), -part.offsetX, -part.offsetY));
          if (!action.measured?.size) return shape;
          const shown = applyHoleValues(shape.stones, action.measured);
          return { ...shape, stones: fitGenerated({id:shape.id, unit:'mm', name:shape.name, stones:shown}).stones };
        }
        const moved = transformAbout(part.stones.map((stone) => ({ ...stone, center: { x: stone.center.x + part.offsetX, y: stone.center.y + part.offsetY } })), centre, change);
        return { ...part, stones: part.stones.map((stone, i) => ({ ...stone, center: { x: Math.round((moved[i]!.center.x - part.offsetX) * 1e4) / 1e4, y: Math.round((moved[i]!.center.y - part.offsetY) * 1e4) / 1e4 } })) };
      });
      const after = parts.filter((part) => memberIds.has(part.id)).flatMap((part) => part.stones.map((stone) => ({ ...stone, center: { x: stone.center.x + part.offsetX, y: stone.center.y + part.offsetY } })));
      if (parts.some((part, index) => memberIds.has(part.id) && part.outline &&
          makesWorse(tightestGap(state.parts[index]!.stones), tightestGap(part.stones)))) return reject(state, action, action.id);
      if (parts.some(part => memberIds.has(part.id) && !part.stones.length)) return reject(state, action, action.id);
      const contact = worstNeighbour(after, others, minGap);
      if (contact.neighbour && makesWorse(worstNeighbour(inWorld, others, minGap).gap, contact.gap)) {
        return reject(state, action, contact.neighbour.metadata?.partId);
      }
      // Squeezing one direction may bring a part's own stones too close: allowed only if it was already that tight and is not made tighter.
      if (scaleX < 1 || scaleY < 1) {
        const plain = members.filter((part) => !part.outline);
        const place = (list: readonly DesignPart[]) => list.flatMap((part) => part.stones.map((stone) => ({ ...stone, center: { x: stone.center.x + part.offsetX, y: stone.center.y + part.offsetY } })));
        if (plain.length > 0 && makesWorse(tightestGap(place(plain)), tightestGap(place(parts.filter((part) => memberIds.has(part.id) && !part.outline))))) return reject(state, action, action.id);
      }
      // Members of a group are scaled or turned one by one (shapes are refilled), so two members must not end up closer to each
      // other than the material allows either.
      if (members.length > 1) {
        const worldOf = (list: readonly DesignPart[]) => list.map((part) => part.stones.map((stone) => ({ ...stone, center: { x: stone.center.x + part.offsetX, y: stone.center.y + part.offsetY } })));
        const betweenMembers = (groups: ReturnType<typeof worldOf>) => {
          let worst = Infinity;
          for (let i = 0; i < groups.length; i++) {
            for (let j = i + 1; j < groups.length; j++) worst = Math.min(worst, worstNeighbour(groups[i]!, groups[j]!, minGap).gap);
          }
          return worst;
        };
        if (makesWorse(betweenMembers(worldOf(members)), betweenMembers(worldOf(parts.filter((part) => memberIds.has(part.id)))))) return reject(state, action, action.id);
      }
      return withPartsHistory(state, parts, null);
    }

    case 'ADD_SHAPE': {
      const width = Math.max(1, Math.min(500, action.widthMm));
      const height = Math.max(1, Math.min(500, action.heightMm));
      const outline = basicShapeOutline(action.shape, width, height, 0, 0);
      const stones = fillOutline(outline, { stoneSize: action.stoneSize });
      if (stones.length === 0) return state;
      const working = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      const below = offsetBelow([...working, ...partsStones(state.parts)], 0, 0);
      const part: DesignPart = { id: nextPartId(state.parts), name: action.name, offsetX: below.x, offsetY: below.y, outline, fill: { stoneSize: action.stoneSize }, stones };
      return { ...withPartsHistory(state, [...state.parts, part], null), selectedObjectId: part.id };
    }

    case 'ADD_OUTLINE': {
      const outline = outlineAtOrigin(action.outline);
      const stones = fillOutline(outline, { stoneSize: action.stoneSize, spacingMm: action.spacingMm });
      if (outline.length === 0 || stones.length === 0) return state;
      const working = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      const below = offsetBelow([...working, ...partsStones(state.parts)], 0, 0);
      const part: DesignPart = { id: nextPartId(state.parts), name: action.name, offsetX: below.x, offsetY: below.y, outline, fill: { stoneSize: action.stoneSize, ...(action.spacingMm !== undefined ? { spacingMm: action.spacingMm } : {}) }, ...(action.source ? { source: action.source } : {}), stones };
      return { ...withPartsHistory(state, [...state.parts, part], null), selectedObjectId: part.id };
    }

    case 'EDIT_PART_SOURCE': {
      const part = state.parts.find((candidate) => candidate.id === action.id);
      const source = part?.source ?? (action.confirmed ? part?.originalSource : undefined);
      if (!source || !part || part.locked || state.editableTemplate.isEditable || state.template?.stones.length) return state;
      const next = withPartsHistory(state, state.parts.filter((candidate) => candidate.id !== part.id), null);
      const toolState = source.tool === 'svg'
        ? { activeTool: 'svg' as const, svgTool: { ...state.svgTool, artworkPlacement: 'classic' as const, autoRows: 'area' as const, autoPolicy: 'auto' as const, autoPair: 'SS6+SS10' as const, layerRoles: {}, layerStoneColours: {}, ...(source.settings as Partial<EditorState['svgTool']>) } }
        : { activeTool: 'text' as const, textTool: { ...state.textTool, ...(source.settings as Partial<EditorState['textTool']>) } };
      return {
        ...next,
        ...toolState, workingIdle: false,
        // The tool draws its piece at its own origin; this puts it where the shape was.
        workingOffset: { x: Math.round((part.offsetX - source.origin.x) * 1e4) / 1e4, y: Math.round((part.offsetY - source.origin.y) * 1e4) / 1e4 },
        selectedObjectId: 'working',
      };
    }

    case 'COMBINE_PARTS': {
      const wanted = new Set(action.ids.flatMap((id) => groupMemberIds(state.parts, id)));
      const members = state.parts.filter((part) => wanted.has(part.id));
      // Only shapes (parts with an outline) can be combined, and nothing locked.
      if (members.length < 2 || members.some((part) => !part.outline || part.locked)) return state;
      const outline = combineOutlines(action.operation, members.map((part) => translateOutline(part.outline!, part.offsetX, part.offsetY)));
      const fill = members[0]!.fill ?? { stoneSize: members[0]!.stones[0]?.stoneSize ?? 'SS10' };
      const stones = fillOutline(outline, { stoneSize: fill.stoneSize, spacingMm: fill.spacingMm });
      if (outline.length === 0 || stones.length === 0) return state; // nothing is left (for example Intersect of shapes that do not touch)
      const combined: DesignPart = { id: nextPartId(state.parts), name: action.name, offsetX: 0, offsetY: 0, outline, fill, stones };
      const top = state.parts.reduce((last, part, index) => (wanted.has(part.id) ? index : last), -1);
      const before = state.parts.slice(0, top + 1).filter((part) => !wanted.has(part.id)).length;
      const rest = state.parts.filter((part) => !wanted.has(part.id));
      return { ...withPartsHistory(state, [...rest.slice(0, before), combined, ...rest.slice(before)], null), selectedObjectId: combined.id };
    }

    case 'GROUP_PARTS': {
      const ids = new Set(action.ids.flatMap((id) => groupMemberIds(state.parts, id)));
      if (ids.size < 2) return state;
      const groupId = nextGroupId(state.parts);
      const top = state.parts.reduce((last, part, index) => (ids.has(part.id) ? index : last), -1);
      const grouped = state.parts.filter((part) => ids.has(part.id)).map((part) => ({ ...part, groupId, groupName: action.name, ...(part.groupId ? { innerGroups: [{ id: part.groupId, ...(part.groupName ? { name: part.groupName } : {}) }, ...(part.innerGroups ?? [])] } : {}) }));
      // The members sit together, where the topmost of them was.
      const rest = state.parts.filter((part) => !ids.has(part.id));
      const before = state.parts.slice(0, top + 1).filter((part) => !ids.has(part.id)).length;
      return withPartsHistory(state, [...rest.slice(0, before), ...grouped, ...rest.slice(before)], null);
    }

    case 'UNGROUP_PARTS': {
      const members = new Set(groupMemberIds(state.parts, action.id));
      if (members.size < 2 || isLockedGroup(state, action.id)) return state;
      // One level comes off: a part that was in a group before goes back to it.
      return withPartsHistory(state, state.parts.map((part) => {
        if (!members.has(part.id)) return part;
        const [inner, ...rest] = part.innerGroups ?? [];
        return { ...part, groupId: inner?.id, groupName: inner?.name, innerGroups: rest.length > 0 ? rest : undefined };
      }), null);
    }

    case 'MOVE_LAYER': {
      // A layer is a part or a whole group; it changes places with the layer next to it (up = drawn later, listed higher).
      const members = new Set(groupMemberIds(state.parts, action.id));
      if (members.size === 0) return state;
      const layers: DesignPart[][] = [];
      for (const part of state.parts) {
        const last = layers[layers.length - 1];
        if (part.groupId && last?.[0]?.groupId === part.groupId) last.push(part);
        else layers.push([part]);
      }
      const index = layers.findIndex((layer) => layer.some((part) => members.has(part.id)));
      const to = action.direction === 'up' ? index + 1 : index - 1;
      if (index < 0 || to < 0 || to >= layers.length) return state;
      const swapped = [...layers];
      [swapped[index], swapped[to]] = [swapped[to]!, swapped[index]!];
      return withPartsHistory(state, swapped.flat(), null);
    }

    case 'MOVE_LAYER_TO': {
      const from = new Set(groupMemberIds(state.parts, action.id));
      const onto = new Set(groupMemberIds(state.parts, action.targetId));
      if (from.size === 0 || onto.size === 0) return state;
      const layers: DesignPart[][] = [];
      for (const part of state.parts) {
        const last = layers[layers.length - 1];
        if (part.groupId && last?.[0]?.groupId === part.groupId) last.push(part);
        else layers.push([part]);
      }
      const fromIndex = layers.findIndex((layer) => layer.some((part) => from.has(part.id)));
      const toIndex = layers.findIndex((layer) => layer.some((part) => onto.has(part.id)));
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return state;
      const next = [...layers];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved!);
      return withPartsHistory(state, next.flat(), null);
    }

    case 'TRANSFORM_PART':
      return reduceEditor(state, {
        type: 'TRANSFORM_OBJECT', id: action.id, feedback: action.feedback, measured: action.measured,
        ...(action.op === 'rotate-cw' || action.op === 'rotate-ccw'
          ? { degrees: action.op === 'rotate-cw' ? 90 : -90 }
          : { flip: action.op === 'flip-horizontal' ? 'horizontal' : 'vertical' }),
      });

    case 'DUPLICATE_PART': {
      const source = state.parts.find((part) => part.id === action.id);
      if (!source) return state;
      // The copy goes below everything kept, left edges aligned, so it never lands on top of the original.
      const own = boundsOfStones(source.stones);
      const below = offsetBelow(partsStones(state.parts), own?.minY ?? 0, own?.minX ?? 0);
      const copy: DesignPart = {
        ...source,
        id: nextPartId(state.parts),
        name: `${source.name} copy`,
        locked: false,
        hidden: false,
        groupId: undefined,
        groupName: undefined,
        innerGroups: undefined,
        offsetX: below.x,
        offsetY: below.y,
        stones: source.stones.map((stone) => ({ ...stone, center: { ...stone.center } })),
      };
      return withPartsHistory(state, [...state.parts, copy], null);
    }

    case 'END_PARTS_STEP':
      // The next move of a part starts a new undo step.
      return state.partsHistory.lastKey === null ? state : { ...state, partsHistory: { ...state.partsHistory, lastKey: null } };

    case 'ALIGN_PART': {
      const target = state.parts.find((part) => part.id === action.id);
      if (!target || target.locked) return state;
      const workingStones = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      const others = boundsOfStones([...workingStones, ...partsStones(state.parts.filter((part) => part.id !== action.id))]);
      const own = boundsOfStones(partsStones([target]));
      const dx = isVerticalAlign(action.align) ? 0 : alignDelta(own, others, action.align);
      const dy = isVerticalAlign(action.align) ? alignDeltaY(own, others, action.align) : 0;
      if (dx === 0 && dy === 0) return state;
      return withPartsHistory(
        state,
        state.parts.map((part) => (part.id === action.id ? { ...part, offsetX: Math.round((part.offsetX + dx) * 1e4) / 1e4, offsetY: Math.round((part.offsetY + dy) * 1e4) / 1e4 } : part)),
        null,
      );
    }

    case 'ALIGN_WORKING': {
      const workingStones = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      const own = boundsOfStones(workingStones);
      const others = boundsOfStones(partsStones(state.parts));
      const dx = isVerticalAlign(action.align) ? 0 : alignDelta(own, others, action.align);
      const dy = isVerticalAlign(action.align) ? alignDeltaY(own, others, action.align) : 0;
      if (dx === 0 && dy === 0) return state;
      return reduceEditor(state, { type: 'MOVE_WORKING', x: Math.round((state.workingOffset.x + dx) * 1e4) / 1e4, y: Math.round((state.workingOffset.y + dy) * 1e4) / 1e4 });
    }

    case 'TURN_PART_BY':
      return reduceEditor(state, { type: 'TRANSFORM_OBJECT', id: action.id, degrees: action.degrees, feedback: action.feedback, measured: action.measured });

    case 'SPREAD_PART':
      if (!Number.isFinite(action.factor) || action.factor <= 1) return state;
      return reduceEditor(state, { type: 'TRANSFORM_OBJECT', id: action.id, scale: action.factor, feedback: action.feedback, measured: action.measured });

    case 'EDIT_PART': {
      const part = state.parts.find((candidate) => candidate.id === action.id);
      if (!part || part.locked) return state;
      const working = state.editableTemplate.isEditable ? state.editableTemplate.stones : state.template?.stones ?? [];
      if (working.length > 0) return state; // there is a piece in progress: it has to be added to the design first
      const stones = part.stones.map((stone) => ({
        ...stone,
        center: { x: Math.round((stone.center.x + part.offsetX) * 1e4) / 1e4, y: Math.round((stone.center.y + part.offsetY) * 1e4) / 1e4 },
      }));
      const next = withPartsHistory(state, state.parts.filter((candidate) => candidate.id !== action.id), null);
      return {
        ...next,
        activeTool: 'select', workingIdle: false,
        workingOffset: { x: 0, y: 0 },
        selectedStoneIds: new Set(),
        selectedObjectId: 'working',
        editableTemplate: { isEditable: true, stones, originalTemplate: null, sourceGenerator: 'manual-editor',
          editingPart: { id: part.id, name: part.name, source: part.source ?? part.originalSource, offsetX: part.offsetX, offsetY: part.offsetY } },
        history: { past: [], future: [] },
      };
    }

    case 'SET_PARTS':
      return { ...state, workingIdle: !!action.idle, selectedObjectId: null, markedLayers: [], selectedStoneIds: new Set(),
        ...(action.idle ? { activeTool: 'select' as const, template: null, editableTemplate: DEFAULT_EDITOR_STATE.editableTemplate,
          textTool: { ...DEFAULT_EDITOR_STATE.textTool, text: '' }, svgTool: DEFAULT_EDITOR_STATE.svgTool,
          templateImportTool: DEFAULT_EDITOR_STATE.templateImportTool } : {}), parts: action.parts, workingOffset: action.workingOffset, partsHistory: { past: [], workingPast: [], future: [], workingFuture: [], lastKey: null } };

    case 'SET_WORKING_OFFSET':
      return withWorkingAt(state, action.x, action.y);

    case 'MOVE_WORKING': {
      // Moving the piece being made is an Undo step of its own (the same key twice in a row, such as one drag, is one step).
      if (action.x === state.workingOffset.x && action.y === state.workingOffset.y) return state;
      return withWorkingAt(withPartsHistory(state, state.parts, action.key ?? null), action.x, action.y);
    }

    case 'UPDATE_CANVAS':
      return { ...state, canvas: { ...state.canvas, ...action.updates } };
    
    case 'UPDATE_EXPORT_SETTINGS':
      return { ...state, ...action.updates };
    
    case 'SET_SELECTED_STONES':
      return { ...state, selectedStoneIds: action.ids };
    
    case 'CONVERT_TO_EDITABLE': {
      // With no template (an empty design) the Pen starts a blank editable one; doing nothing here dropped every stone drawn.
      if (!state.template) {
        if (state.editableTemplate.isEditable) return state;
        return {
          ...state,
          editableTemplate: {
            isEditable: true,
            stones: [],
            originalTemplate: null,
            sourceGenerator: inferEditableSourceGenerator(state),
          },
          history: {
            past: [...state.history.past, { stones: state.editableTemplate.stones, selectedIds: new Set(state.selectedStoneIds) }],
            future: [],
          },
        };
      }
      
      // Save current state to history before converting
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      return {
        ...state,
        editableTemplate: {
          isEditable: true,
          stones: state.template.stones.map(s => ({ ...s })),
          originalTemplate: state.template,
          sourceGenerator: inferEditableSourceGenerator(state),
        },
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'RESTORE_EDITABLE': {
      // Restore editable state from saved project (don't create history)
      return {
        ...state,
        editableTemplate: {
          isEditable: true,
          stones: action.stones,
          originalTemplate: state.template,
          sourceGenerator: action.sourceGenerator,
          ...(action.editingPart ? { editingPart: action.editingPart } : {}),
        },
        selectedStoneIds: new Set(),
        history: {
          past: [],
          future: [],
        },
      };
    }

    case 'DISCARD_EDITABLE_CHANGES': {
      return {
        ...state,
        editableTemplate: {
          isEditable: false,
          stones: [],
          originalTemplate: null,
          sourceGenerator: null,
        },
        selectedStoneIds: new Set(),
        history: {
          past: [],
          future: [],
        },
      };
    }
    
    case 'ADD_STONES': {
      if (!state.editableTemplate.isEditable) return state;

      const prospectiveStones = [...state.editableTemplate.stones];
      for (const stone of action.stones) {
        const collision = wouldCollide(
          stone.center.x,
          stone.center.y,
          stone.holeDiameterMm / 2,
          prospectiveStones,
        );
        if (collision.collides) {
          return state;
        }
        prospectiveStones.push(stone);
      }
      
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: [...state.editableTemplate.stones, ...action.stones],
        },
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'REPLACE_STONES': {
      if (!state.template && !state.editableTemplate.isEditable) return state;

      const wasEditable = state.editableTemplate.isEditable;
      // Undo must bring back the stones as they were before the fix, also when the design was generated.
      const stonesBefore = wasEditable
        ? state.editableTemplate.stones
        : (state.template?.stones ?? []).map((stone) => ({ ...stone }));
      const historyEntry: HistoryEntry = {
        stones: stonesBefore,
        selectedIds: new Set(state.selectedStoneIds),
      };

      return {
        ...state,
        editableTemplate: wasEditable
          ? { ...state.editableTemplate, stones: action.stones }
          : {
              isEditable: true,
              stones: action.stones,
              originalTemplate: state.template,
              sourceGenerator: inferEditableSourceGenerator(state),
            },
        selectedStoneIds: new Set(
          [...state.selectedStoneIds].filter((id) => action.stones.some((stone) => stone.id === id)),
        ),
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }

    case 'DELETE_STONES': {
      if (!state.editableTemplate.isEditable) return state;
      
      const deleteIds = new Set(action.stoneIds);
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: state.editableTemplate.stones.filter(s => !deleteIds.has(s.id)),
        },
        selectedStoneIds: new Set(
          [...state.selectedStoneIds].filter(id => !deleteIds.has(id))
        ),
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'MOVE_STONES': {
      if (!state.editableTemplate.isEditable) return state;

      if (action.moves.every((move) => {
        const currentStone = state.editableTemplate.stones.find((stone) => stone.id === move.id);
        return currentStone && currentStone.center.x === move.toX && currentStone.center.y === move.toY;
      })) {
        return state;
      }

      const moveCollision = wouldMoveCauseCollision(action.moves, state.editableTemplate.stones);
      if (moveCollision.collides) return state;
      
      const moveMap = new Map(action.moves.map(m => [m.id, { x: m.toX, y: m.toY }]));
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: state.editableTemplate.stones.map(stone => {
            const newPos = moveMap.get(stone.id);
            return newPos ? { ...stone, center: { x: newPos.x, y: newPos.y } } : stone;
          }),
        },
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'UPDATE_STONE': {
      if (!state.editableTemplate.isEditable) return state;

      const currentStone = state.editableTemplate.stones.find((stone) => stone.id === action.id);
      if (!currentStone) return state;

      const nextStone = { ...currentStone, ...action.updates };
      if ('center' in action.updates || 'holeDiameterMm' in action.updates) {
        const collision = wouldCollide(
          nextStone.center.x,
          nextStone.center.y,
          nextStone.holeDiameterMm / 2,
          state.editableTemplate.stones,
          [action.id],
        );
        if (collision.collides) return state;
      }
      
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: state.editableTemplate.stones.map(stone =>
            stone.id === action.id ? { ...stone, ...action.updates } : stone
          ),
        },
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'DUPLICATE_STONES': {
      if (!state.editableTemplate.isEditable) return state;
      if (action.stoneIds.length === 0) return state;
      
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      // Duplicate selected stones with offset
      const stonesToDuplicate = state.editableTemplate.stones.filter(s => action.stoneIds.includes(s.id));
      const duplicatedStones = stonesToDuplicate.map(stone => ({
        ...stone,
        id: `stone-${Date.now()}-${Math.random()}`,
        center: { x: stone.center.x + 5, y: stone.center.y + 5 }, // 5mm offset
      }));
      
      const newSelectedIds = new Set(duplicatedStones.map(s => s.id));
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: [...state.editableTemplate.stones, ...duplicatedStones],
        },
        selectedStoneIds: newSelectedIds,
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'COPY_STONES': {
      if (!state.editableTemplate.isEditable) return state;
      if (action.stoneIds.length === 0) return state;
      
      const stonesToCopy = state.editableTemplate.stones.filter(s => action.stoneIds.includes(s.id));
      
      return {
        ...state,
        clipboard: {
          stones: stonesToCopy.map(s => ({ ...s })),
        },
      };
    }
    
    case 'PASTE_STONES': {
      if (!state.editableTemplate.isEditable) return state;
      if (state.clipboard.stones.length === 0) return state;
      
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      // Paste with offset
      const pastedStones = state.clipboard.stones.map(stone => ({
        ...stone,
        id: `stone-${Date.now()}-${Math.random()}`,
        center: { x: stone.center.x + 10, y: stone.center.y + 10 }, // 10mm offset
      }));
      
      const newSelectedIds = new Set(pastedStones.map(s => s.id));
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: [...state.editableTemplate.stones, ...pastedStones],
        },
        selectedStoneIds: newSelectedIds,
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'ALIGN_STONES': {
      if (!state.editableTemplate.isEditable) return state;
      if (action.stoneIds.length < 2) return state;
      
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      const selectedStones = state.editableTemplate.stones.filter(s => action.stoneIds.includes(s.id));
      
      // Calculate alignment target
      let alignValue = 0;
      if (action.direction === 'left') {
        alignValue = Math.min(...selectedStones.map(s => s.center.x));
      } else if (action.direction === 'right') {
        alignValue = Math.max(...selectedStones.map(s => s.center.x));
      } else if (action.direction === 'center') {
        const minX = Math.min(...selectedStones.map(s => s.center.x));
        const maxX = Math.max(...selectedStones.map(s => s.center.x));
        alignValue = (minX + maxX) / 2;
      } else if (action.direction === 'top') {
        alignValue = Math.min(...selectedStones.map(s => s.center.y));
      } else if (action.direction === 'bottom') {
        alignValue = Math.max(...selectedStones.map(s => s.center.y));
      } else if (action.direction === 'middle') {
        const minY = Math.min(...selectedStones.map(s => s.center.y));
        const maxY = Math.max(...selectedStones.map(s => s.center.y));
        alignValue = (minY + maxY) / 2;
      }
      
      const selectedIds = new Set(action.stoneIds);
      const alignedStones = state.editableTemplate.stones.map(stone => {
        if (!selectedIds.has(stone.id)) return stone;
        
        if (action.direction === 'left' || action.direction === 'center' || action.direction === 'right') {
          return { ...stone, center: { ...stone.center, x: alignValue } };
        } else {
          return { ...stone, center: { ...stone.center, y: alignValue } };
        }
      });
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: alignedStones,
        },
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'DISTRIBUTE_STONES': {
      if (!state.editableTemplate.isEditable) return state;
      if (action.stoneIds.length < 3) return state;
      
      const historyEntry: HistoryEntry = {
        stones: state.editableTemplate.stones,
        selectedIds: new Set(state.selectedStoneIds),
      };
      
      const selectedStones = state.editableTemplate.stones.filter(s => action.stoneIds.includes(s.id));
      
      // Sort stones by position
      const sortedStones = [...selectedStones].sort((a, b) => {
        if (action.direction === 'horizontal') {
          return a.center.x - b.center.x;
        } else {
          return a.center.y - b.center.y;
        }
      });
      
      // Calculate spacing
      const first = sortedStones[0];
      const last = sortedStones[sortedStones.length - 1];
      const totalDistance = action.direction === 'horizontal'
        ? last.center.x - first.center.x
        : last.center.y - first.center.y;
      const spacing = totalDistance / (sortedStones.length - 1);
      
      // Create map of new positions
      const positionMap = new Map<string, { x: number; y: number }>();
      sortedStones.forEach((stone, index) => {
        if (index === 0 || index === sortedStones.length - 1) {
          // Keep first and last in place
          positionMap.set(stone.id, { x: stone.center.x, y: stone.center.y });
        } else {
          if (action.direction === 'horizontal') {
            positionMap.set(stone.id, {
              x: first.center.x + spacing * index,
              y: stone.center.y,
            });
          } else {
            positionMap.set(stone.id, {
              x: stone.center.x,
              y: first.center.y + spacing * index,
            });
          }
        }
      });
      
      const distributedStones = state.editableTemplate.stones.map(stone => {
        const newPos = positionMap.get(stone.id);
        return newPos ? { ...stone, center: newPos } : stone;
      });
      
      return {
        ...state,
        editableTemplate: {
          ...state.editableTemplate,
          stones: distributedStones,
        },
        history: {
          past: [...state.history.past, historyEntry],
          future: [],
        },
      };
    }
    
    case 'LOAD_PROJECT_STATE':
      return { ...state, ...action.state };
    
    case 'APPLY_WORKSPACE_DEFAULTS':
      return applyWorkspaceDefaults(state, action.settings);

    case 'RESET_EDITOR':
      return { ...DEFAULT_EDITOR_STATE };
    
    default:
      return state;
  }
}
