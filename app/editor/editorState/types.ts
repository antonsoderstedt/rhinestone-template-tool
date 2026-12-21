import type { AllOverPattern, AllOverStyle, AreaShape, InteriorPattern, PatternDensity } from '@/src/lib/rhinestone-engine/index';
import { RhinestoneTemplate, StoneSizeId, DensityPreset, TemplateFillMode, TemplateCoverageMode, FillPattern, FillPlacementPattern, RadialPlacementSettings, ContourCoverageSettings, TextAlign as OutlineTextAlign, Stone, type GeneratorId } from '@/src/lib/rhinestone-engine/index';
import type { BasicShape, CombineOperation, Outline } from '@/src/lib/rhinestone-engine/combine/outlineBoolean';
import type { WorkspaceSettings } from '../../lib/workspaceSettings';
import { type PartAlign, type DesignPart, type PartTransform } from '../designParts';

export type EditorTool =
  | 'select'          // Select and move stones
  | 'text'            // Text (outline or dot-matrix)
  | 'svg'             // SVG import
  | 'grid'            // Grid generator
  | 'rhinestone-font' // Rhinestone font text
  | 'svg-alphabet'    // Compose text from a per-letter SVG alphabet
  | 'letter-stencil'  // Reusable per-letter stencil cards
  | 'template-import' // Import pre-placed stones from SVG
  | 'manual';         // Add individual stones

// ─── Text Tool State ──────────────────────────────────────────────────────────

export type TextMode = 'outline' | 'dot-matrix';

export type OutlineTextStyle = 'outline' | 'filled-typography';

export interface TextToolState {
  mode: TextMode;
  outlineTextStyle: OutlineTextStyle;
  /** Filled letters with two sizes: the smaller stone along the edge; null = one size. */
  edgeStoneSize: StoneSizeId | null;
  /** The text is a star sign's name: put the sign's symbol above it. */
  signSymbolAbove?: boolean;
  text: string;
  stoneSize: StoneSizeId;
  fontId: string;
  unsupportedCharacters: string[];
  warnings: string[];

  // Outline-specific
  fontSizeMm: number | '';
  align: OutlineTextAlign;
  letterSpacingMm: number | '';
  lineSpacingMm: number | '';
  curveAmount: number;

  // Dot-matrix-specific
  letterSpacingColumns: number;
  lineSpacingRows: number;

  // Shared
  targetWidthMm: number | '';
  targetHeightMm: number | '';
  preserveAspectRatio: boolean;
  coverageMode: TemplateCoverageMode;
  fillMode: TemplateFillMode;
  fillPattern: FillPattern;
  placementPattern: FillPlacementPattern;
  contourSettings: ContourCoverageSettings;
  radialSettings: RadialPlacementSettings;
  densityPreset: DensityPreset;
  customSpacingMm: number | '';
}

// ─── SVG Tool State ───────────────────────────────────────────────────────────

export type SvgAssetKind = 'svg' | 'image';

export type SvgRenderMode = 'vector-layout' | 'artwork-dots';

export type SvgDimensionUnit = 'mm' | 'in';

export interface SvgToolState extends Pick<import('@/src/lib/rhinestone-engine/project/projectFormat').SvgUploadProjectState, 'artworkPlacement' | 'visualGap' | 'autoRows' | 'autoPolicy' | 'autoPair'> {
  /** Longest side (mm) an uploaded SVG is scaled to; falls back to DEFAULT_SVG_UPLOAD_LONGEST_SIDE_MM. */
  uploadLongestSideMm?: number;
  uploadedSvgText: string | null;
  svgFileName: string | null;
  assetKind: SvgAssetKind;
  uploadedImageDataUrl: string | null;
  imageFileName: string | null;
  renderMode: SvgRenderMode;
  dimensionUnit: SvgDimensionUnit;
  stoneSize: StoneSizeId;
  targetWidthMm: number | '';
  targetHeightMm: number | '';
  preserveAspectRatio: boolean;
  densityPreset: DensityPreset;
  customSpacingMm: number | '';
  imageColorCount: 1 | 2 | 3 | 4;
  imageThreshold: number;
  imageDetail: number;
  imageInvert: boolean;
  
  // Cleanup
  cleanupEnabled: boolean;
  cleanupSimplify: boolean;
  cleanupSimplifyTol: number;
  cleanupRemoveTiny: boolean;
  cleanupMinLength: number;
  cleanupRemoveDups: boolean;
  cleanupDupTol: number;
  
  coverageMode: TemplateCoverageMode;
  fillMode: TemplateFillMode;
  fillPattern: FillPattern;
  placementPattern: FillPlacementPattern;
  contourSettings: ContourCoverageSettings;
  radialSettings: RadialPlacementSettings;
  /** Colours (`#rrggbb`) the user turned on or off, overriding what the importer decided (e.g. a white background). */
  layerRoles: Record<string, 'stones' | 'ignore'>;
  /** The colour the stones of each artwork colour are (`#rrggbb`); absent = the artwork's own colour. */
  layerStoneColours: Record<string, string>;
  /** Show the artwork as drawn, faintly, behind the stones. A view setting: not part of the design, not saved. */
  showSourceBehind: boolean;
  /** Solid look: keep to the chosen spacing instead of spreading the stones a little to even out the fill. */
  exactSpacing: boolean;
  /** Solid look: how the inside is filled after the edge row (plan phase 4). */
  interiorPattern: InteriorPattern;
  /** Solid look with two sizes: the smaller stone along the edge (the chosen stone size fills the inside). null = one size. */
  edgeStoneSize: StoneSizeId | null;
}

// ─── Grid Tool State ──────────────────────────────────────────────────────────

export type GridToolMode = 'rows' | 'area';

export interface GridToolState {
  stoneSize: StoneSizeId;
  columns: number;
  rows: number;
  densityPreset: DensityPreset;
  customSpacingMm: number | '';
  /** `rows`: a block of rows and columns. `area`: cover a whole area (jeans, a pocket) in a pattern. */
  mode: GridToolMode;
  areaWidthMm: number | '';
  areaHeightMm: number | '';
  areaPattern: AllOverPattern;
  /** The outline of the area: a rectangle or a garment shape (pocket, tapered leg). */
  areaShape: AreaShape;
  /** Which "random" the scatter pattern uses. */
  areaSeed: number;
  /** The choices of the patterns that have some (lines, waves, border, rings, fade side) and the accent stones. */
  areaStyle: AllOverStyle;
  /** The library entry the area was last set from (and its density), so the export can offer the same pattern in the other stone sizes. */
  areaPreset?: { id: string; density: PatternDensity } | null;
}

// ─── Manual Tool State ────────────────────────────────────────────────────────

export type ManualInteractionMode = 'place' | 'erase';

export type ManualDrawMode = 'freehand' | 'grid' | 'row';

export interface ManualToolState {
  addStoneSize: StoneSizeId;
  snapToGrid: boolean;
  gridSnapSize: number; // mm
  interactionMode: ManualInteractionMode;
  drawMode: ManualDrawMode;
  assistBrushSizeMm: number;
}

// ─── Rhinestone Font Tool State ───────────────────────────────────────────────

export type RhinestoneFontPresentationMode = 'stones' | 'line' | 'digits';

export interface RhinestoneFontToolState {
  text: string;
  rhinestoneFontId: string;
  stoneSize: StoneSizeId;
  letterSpacingMm: number | '';
  lineSpacingMm: number | '';
  /** 1 = the font's own spacing between the stones, larger = further apart. */
  stoneSpacingFactor: number;
  presentationMode: RhinestoneFontPresentationMode;
  unsupportedCharacters: string[];
  warnings: string[];
}

export interface SvgAlphabetToolState {
  text: string;
  svgAlphabetId: string;
  stoneSize: StoneSizeId;
  letterSpacingMm: number | '';
  lineSpacingMm: number | '';
  unsupportedCharacters: string[];
  warnings: string[];
}

export type LetterStencilSourceType = 'svg-alphabet' | 'rhinestone-font';

export type LetterStencilLayoutMode = 'preview' | 'cut-sheet';

export interface LetterStencilToolState {
  sourceType: LetterStencilSourceType;
  text: string;
  svgAlphabetId: string;
  rhinestoneFontId: string;
  stoneSize: StoneSizeId;
  cardPaddingMm: number | '';
  cardCornerRadiusMm: number | '';
  minCardWidthMm: number | '';
  cardExtraHeightMm: number | '';
  /** 1 = the font's own spacing between the stones, larger = further apart. */
  stoneSpacingFactor: number;
  layoutMode: LetterStencilLayoutMode;
  cutSheetGapMm: number | '';
  unsupportedCharacters: string[];
  warnings: string[];
}

// ─── Template Import Tool State ───────────────────────────────────────────────

export interface TemplateImportToolState {
  uploadedSvgText: string | null;
  svgFileName: string | null;
  pendingSvgText: string | null;
  pendingFileName: string | null;
  defaultStoneSize: StoneSizeId;
  detectedDiameters: number[];
  detectedColors: string[];
  ignoredElements: number;
  warnings: string[];
  importSummary: string | null;
  importError: string | null;
}

// ─── Editable Template State ──────────────────────────────────────────────────

// EditableStone is the same as Stone - they're already editable by nature
export type EditableStone = Stone;

export interface EditableTemplateState {
  editingPart?: Pick<DesignPart, 'id' | 'name' | 'source' | 'offsetX' | 'offsetY'>;
  isEditable: boolean;
  stones: EditableStone[];
  originalTemplate: RhinestoneTemplate | null; // For reference
  sourceGenerator: GeneratorId | null;
}

export interface HistoryEntry {
  stones: EditableStone[];
  selectedIds: Set<string>;
}

export interface EditHistory {
  past: HistoryEntry[];
  future: HistoryEntry[];
}

export interface ClipboardState {
  stones: EditableStone[];
}

// ─── Canvas State ─────────────────────────────────────────────────────────────

export interface CanvasState {
  zoom: number;               // 1.0 = 100%
  panX: number;               // px offset
  panY: number;               // px offset
  showGrid: boolean;
  /** Draw a square round every stone as wide as the spacing, and snap the Pen to the free places next to stones. A view aid, never exported. */
  showStoneCells: boolean;
  /** Draw the stones as shiny stones instead of flat holes. A view setting. */
  realisticStones: boolean;
  /** Show the finished pressing: shiny stones with shadows on the colour of the flock, without grid. A view setting, never exported. */
  preview: boolean;
  /** The colour of the flock in the preview (`#rrggbb`). */
  flockColour: string;
  gridSizeMm: number;         // mm per grid square
  showRulers: boolean;
}

// ─── Global Editor State ──────────────────────────────────────────────────────

export interface EditorState {
  timeline?: import('./timeline').Timeline;
  /** A kept layer has no simultaneous live copy. Ignore late replies from its old generator. */
  workingIdle?: boolean;
  blockedBy?: string;
  // Project
  projectName: string;
  /** True while the name was made from the text, so changing the text renames the design. Typing a name turns it off. */
  projectNameIsAuto: boolean;
  
  // Active tool & tool states
  activeTool: EditorTool;
  textTool: TextToolState;
  svgTool: SvgToolState;
  gridTool: GridToolState;
  manualTool: ManualToolState;
  rhinestoneFontTool: RhinestoneFontToolState;
  svgAlphabetTool: SvgAlphabetToolState;
  letterStencilTool: LetterStencilToolState;
  templateImportTool: TemplateImportToolState;
  
  // Current template (result of active tool)
  template: RhinestoneTemplate | null;
  
  // Editable template (when in manual/select mode)
  editableTemplate: EditableTemplateState;

  // Pieces kept with "Add to design", and where the piece being worked on sits.
  parts: DesignPart[];
  workingOffset: { x: number; y: number };
  /** One colour for every stone that has none of its own; null = no colour (the plain purple). */
  designStoneColour: string | null;
  /** Undo and redo for changes to the parts (adding, moving, turning, removing). */
  partsHistory: { past: DesignPart[][]; workingPast: { x: number; y: number }[]; future: DesignPart[][]; workingFuture: { x: number; y: number }[]; lastKey: string | null };
  /** The object (a kept part's id, or 'working' for the piece being made) picked on the canvas; Delete removes it. */
  selectedObjectId: string | null;
  /** Layers marked together (a drag box on the canvas, or Shift-click in Layers), by layer key: the part id, or the group id. */
  markedLayers: string[];
  /** Which history the last change went to, so one Undo key undoes the most recent change of either kind. */
  lastUndoTarget: 'stones' | 'parts';
  
  // Canvas
  canvas: CanvasState;
  
  // Export settings (global)
  includeGuideBox: boolean;
  includeLabels: boolean;
  paddingMm: number;
  
  // Selection (for select tool)
  
  // Clipboard (for copy/paste)
  clipboard: ClipboardState;
  selectedStoneIds: Set<string>;
  
  // History (for undo/redo)
  history: EditHistory;
}

export type EditorAction = { feedback?: boolean; measured?: ReadonlyMap<string, number> } & (
  | { type: 'APPLY_PATTERN'; updates: Partial<GridToolState>; template: RhinestoneTemplate }
  | { type: 'SET_ACTIVE_TOOL'; tool: EditorTool }
  | { type: 'SET_PROJECT_NAME'; name: string; auto?: boolean }
  | { type: 'UPDATE_TEXT_TOOL'; updates: Partial<TextToolState> }
  | { type: 'UPDATE_SVG_TOOL'; updates: Partial<SvgToolState> }
  | { type: 'UPDATE_GRID_TOOL'; updates: Partial<GridToolState> }
  | { type: 'UPDATE_MANUAL_TOOL'; updates: Partial<ManualToolState> }
  | { type: 'UPDATE_RHINESTONE_FONT_TOOL'; updates: Partial<RhinestoneFontToolState> }
  | { type: 'UPDATE_SVG_ALPHABET_TOOL'; updates: Partial<SvgAlphabetToolState> }
  | { type: 'UPDATE_LETTER_STENCIL_TOOL'; updates: Partial<LetterStencilToolState> }
  | { type: 'UPDATE_TEMPLATE_IMPORT_TOOL'; updates: Partial<TemplateImportToolState> }
  | { type: 'APPLY_AUTO'; template: RhinestoneTemplate; updates: Partial<SvgToolState> }
  | { type: 'SET_TEMPLATE'; template: RhinestoneTemplate | null }
  | { type: 'ADD_PART'; part: DesignPart }
  | { type: 'REMOVE_PART'; id: string }
  | { type: 'UPDATE_PART'; id: string; updates: Partial<Pick<DesignPart, 'name' | 'offsetX' | 'offsetY' | 'locked' | 'hidden' | 'groupName'>> }
  /** Puts the parts (and anything already grouped with them) in one group. */
  | { type: 'GROUP_PARTS'; ids: string[]; name: string }
  | { type: 'UNGROUP_PARTS'; id: string }
  /** A basic shape as a new part (an outline filled with stones), placed below what is already there. */
  | { type: 'ADD_SHAPE'; shape: BasicShape; widthMm: number; heightMm: number; stoneSize: StoneSizeId; name: string }
  /** An outline from a tool (text, artwork) as a new part, filled with stones, placed below what is already there. */
  | { type: 'ADD_OUTLINE'; outline: Outline; name: string; stoneSize: StoneSizeId; spacingMm?: number; source?: DesignPart['source'] }
  /** Takes a shape made from the Text tool back to that tool with the settings it had, in the same place, to change the text again. */
  | { type: 'EDIT_PART_SOURCE'; id: string; confirmed?: boolean }
  /** Combines the outlines of the parts (bottom layer first) into one part, filled again with stones. */
  | { type: 'COMBINE_PARTS'; ids: string[]; operation: CombineOperation; name: string }
  /** Scales (stones spread or draw together, keeping their size and the minimum gap) and/or turns an object, a group about its common middle. */
  /** `scaleX`/`scaleY` stretch one direction only (not together with `degrees`); `about` is the fixed point, the middle if left out. */
  | { type: 'TRANSFORM_OBJECT'; id: string; scale?: number; scaleX?: number; scaleY?: number; degrees?: number; flip?: 'horizontal' | 'vertical'; about?: { x: number; y: number } }
  /** Moves a layer (a part or a whole group) one place up or down the list. */
  | { type: 'MOVE_LAYER'; id: string; direction: 'up' | 'down' }
  /** Drops a layer (a part or a whole group) on another layer's place; the layers in between shift one step. */
  | { type: 'MOVE_LAYER_TO'; id: string; targetId: string }
  | { type: 'SET_WORKING_OFFSET'; x: number; y: number }
  | { type: 'MOVE_WORKING'; x: number; y: number; key?: string }
  | { type: 'SET_PARTS'; idle?: boolean; parts: DesignPart[]; workingOffset: { x: number; y: number } }
  /** Keeps the piece being made as a part, resized and/or turned, as one Undo step. */
  | { type: 'DELETE_WORKING' }
  | { type: 'KEEP_WORKING'; name: string; scale?: number; scaleX?: number; scaleY?: number; degrees?: number; flip?: 'horizontal' | 'vertical'; about?: { x: number; y: number } }
  | { type: 'TRANSFORM_PART'; id: string; op: PartTransform }
  | { type: 'DUPLICATE_PART'; id: string }
  | { type: 'ALIGN_PART'; id: string; align: PartAlign }
  | { type: 'ALIGN_WORKING'; align: PartAlign }
  | { type: 'TURN_PART_BY'; id: string; degrees: number }
  | { type: 'SPREAD_PART'; id: string; factor: number }
  /** Takes a kept part back into the piece being worked on, to edit its stones. Only when there is no piece now. */
  | { type: 'EDIT_PART'; id: string }
  | { type: 'SET_DESIGN_STONE_COLOUR'; colour: string | null }
  | { type: 'SET_STONES_COLOUR'; ids: string[]; colour: string | null }
  | { type: 'END_PARTS_STEP' }
  | { type: 'SET_SELECTED_OBJECT'; id: string | null }
  | { type: 'SET_MARKED_LAYERS'; keys: string[] }
  | { type: 'MOVE_PARTS'; ids: string[]; dx: number; dy: number; key?: string }
  | { type: 'REMOVE_PARTS'; ids: string[] }
  /** One Undo / Redo for both histories: the most recent change, whether to stones or to the parts. */
  | { type: 'UNDO_ANY' }
  | { type: 'REDO_ANY' }
  | { type: 'UNDO_PARTS' }
  | { type: 'REDO_PARTS' }
  | { type: 'UPDATE_CANVAS'; updates: Partial<CanvasState> }
  | { type: 'UPDATE_EXPORT_SETTINGS'; updates: { includeGuideBox?: boolean; includeLabels?: boolean; paddingMm?: number } }
  | { type: 'SET_SELECTED_STONES'; ids: Set<string> }
  | { type: 'CONVERT_TO_EDITABLE' } // Convert current template to editable mode
  | { type: 'RESTORE_EDITABLE'; editingPart?: EditableTemplateState['editingPart']; stones: EditableStone[]; sourceGenerator: GeneratorId | null } // Restore editable state from saved project
  | { type: 'DISCARD_EDITABLE_CHANGES' }
  | { type: 'ADD_STONES'; stones: EditableStone[] }
  | { type: 'DELETE_STONES'; stoneIds: string[] }
  /** Replaces every stone at once (auto-fix). Converts a generated design to editable first. One undo step. */
  | { type: 'REPLACE_STONES'; stones: EditableStone[] }
  | { type: 'MOVE_STONES'; moves: Array<{ id: string; toX: number; toY: number }> }
  | { type: 'UPDATE_STONE'; id: string; updates: Partial<EditableStone> }
  | { type: 'DUPLICATE_STONES'; stoneIds: string[] }
  | { type: 'COPY_STONES'; stoneIds: string[] }
  | { type: 'PASTE_STONES' }
  | { type: 'ALIGN_STONES'; stoneIds: string[]; direction: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom' }
  | { type: 'DISTRIBUTE_STONES'; stoneIds: string[]; direction: 'horizontal' | 'vertical' }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'LOAD_PROJECT_STATE'; state: Partial<EditorState> }
  | { type: 'APPLY_WORKSPACE_DEFAULTS'; settings: WorkspaceSettings } // new-project defaults from Settings; keeps everything else
  | { type: 'RESET_EDITOR' });

// ─── Reducer ──────────────────────────────────────────────────────────────────
