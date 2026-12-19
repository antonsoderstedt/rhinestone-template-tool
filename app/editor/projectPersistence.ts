import { applyDesignColour, stoneColourOf } from './stoneColours';
import type {
  DotMatrixTextProjectState,
  GeneratorId,
  GeneratorProjectState,
  ManualGridProjectState,
  ManualEditorProjectState,
  OutlineTextProjectState,
  RhinestoneFontProjectState,
  RhinestoneProjectFile,
  SvgUploadProjectState,
  TemplateImportProjectState,
} from '@/src/lib/rhinestone-engine/index';
import { TRW_STONE_SIZE_CALIBRATION, pieceOfStone } from '@/src/lib/rhinestone-engine/index';
import type { RhinestoneTemplate } from '@/src/lib/rhinestone-engine/index';
import type { EditableStone, EditorState } from './EditorState';
import type { SavedPart, SavedStone } from '@/src/lib/rhinestone-engine/project/projectFormat';
import { composeDesign } from './designParts';
import type { TemplateLibraryEntry } from '@/src/lib/rhinestone-engine/index';

export function readRhinestoneAutosave(raw: string | null): TemplateLibraryEntry | null {
  if (!raw || raw.trim().length === 0) return null;
  try {
    const entry = JSON.parse(raw) as TemplateLibraryEntry;
    if (!entry?.snapshot?.project || typeof entry.templateId !== 'string') return null;
    return entry;
  } catch {
    return null;
  }
}

export function restorePart(part: SavedPart): EditorState['parts'][number] {
  return { ...part, stones: part.stones.map(savedStoneToEditableStone) };
}

function toSavedPart(part: EditorState['parts'][number]) {
  return {
    id: part.id,
    name: part.name,
    offsetX: part.offsetX,
    offsetY: part.offsetY,
    ...(part.locked ? { locked: true } : {}),
    ...(part.hidden ? { hidden: true } : {}),
    ...(part.outline ? { outline: part.outline, ...(part.fill ? { fill: part.fill } : {}) } : {}),
    ...(part.source ? { source: part.source } : {}),
    ...(part.originalSource ? { originalSource: part.originalSource } : {}),
    ...(part.groupId ? { groupId: part.groupId, ...(part.groupName ? { groupName: part.groupName } : {}), ...(part.innerGroups?.length ? { innerGroups: part.innerGroups } : {}) } : {}),
    stones: toSavedStones(part.stones),
  };
}

function toSavedStones(stones: readonly EditableStone[]) {
  return stones.map((stone) => {
    const saved = {
      id: stone.id,
      ...(stone.metadata?.protectedSource ? {autoMetadata:{...stone.metadata}} : {}),
      x: stone.center.x,
      y: stone.center.y,
      stoneSize: stone.stoneSize,
      holeDiameterMm: stone.holeDiameterMm,
      color: typeof stone.metadata?.fill === 'string'
        ? stone.metadata.fill
        : typeof stone.metadata?.stroke === 'string'
          ? stone.metadata.stroke
          : undefined,
      group: typeof stone.metadata?.group === 'string' ? stone.metadata.group : undefined,
      stoneColour: stoneColourOf(stone) ?? (typeof stone.metadata?.layerColour === 'string' &&
        /^#[a-f0-9]{6}$/i.test(stone.metadata.layerColour) ? stone.metadata.layerColour : undefined),
      piece: pieceOfStone(stone) ?? undefined,
      importedDiameterMm: typeof stone.metadata?.importedDiameterMm === 'number' ? stone.metadata.importedDiameterMm : undefined,
      unidentifiedDiameter: typeof stone.metadata?.unidentifiedDiameter === 'boolean' ? stone.metadata.unidentifiedDiameter : undefined,
    };
    return saved;
  });
}

/** The design as it is exported and checked: the piece being worked on plus every part kept with "Add to design". */
export function buildEffectiveTemplate(state: Pick<EditorState, 'editableTemplate' | 'template' | 'projectName'> & { parts?: EditorState['parts']; designStoneColour?: string | null }): RhinestoneTemplate | null {
  const working = buildWorkingTemplate(state);
  const composed = composeDesign(working, state.parts ?? [], state.projectName);
  return composed && state.designStoneColour ? { ...composed, stones: applyDesignColour(composed.stones, state.designStoneColour) } : composed;
}

function buildWorkingTemplate(state: Pick<EditorState, 'editableTemplate' | 'template' | 'projectName'>): RhinestoneTemplate | null {
  if (!state.editableTemplate.isEditable) {
    return state.template;
  }

  const baseTemplate = state.editableTemplate.originalTemplate ?? state.template ?? {
    id: 'editable-template',
    name: state.projectName,
    unit: 'mm' as const,
    stones: [],
  };

  return {
    ...baseTemplate,
    name: state.projectName,
    stones: state.editableTemplate.stones.map((stone) => ({ ...stone })),
  };
}

export function getEditableSourceGenerator(state: Pick<EditorState, 'activeTool' | 'textTool' | 'editableTemplate'>): GeneratorId | null {
  if (state.editableTemplate.isEditable && state.editableTemplate.sourceGenerator) {
    return state.editableTemplate.sourceGenerator;
  }

  switch (state.activeTool) {
    case 'grid':
      return 'manual-grid';
    case 'text':
      return state.textTool.mode === 'outline' ? 'outline-text' : 'dot-matrix-text';
    case 'svg':
      return 'svg-upload';
    case 'rhinestone-font':
      return 'rhinestone-font';
    case 'svg-alphabet':
      return 'svg-alphabet';
    case 'letter-stencil':
      return 'letter-stencil';
    case 'template-import':
      return 'template-import';
    case 'manual':
      return 'manual-editor';
    default:
      return null;
  }
}

export function buildGeneratorStateFromEditorState(state: EditorState): GeneratorProjectState | null {
  const sourceGenerator = getEditableSourceGenerator(state);

  switch (sourceGenerator) {
    case 'manual-grid':
      return {
        generatorId: 'manual-grid',
        stoneSize: state.gridTool.stoneSize,
        columns: state.gridTool.columns,
        rows: state.gridTool.rows,
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
        densityPreset: state.gridTool.densityPreset,
        customSpacingMm: typeof state.gridTool.customSpacingMm === 'number' ? state.gridTool.customSpacingMm : 4.0,
        ...(state.gridTool.mode === 'area' && typeof state.gridTool.areaWidthMm === 'number' && typeof state.gridTool.areaHeightMm === 'number'
          ? { area: { widthMm: state.gridTool.areaWidthMm, heightMm: state.gridTool.areaHeightMm, pattern: state.gridTool.areaPattern, seed: state.gridTool.areaSeed, shape: state.gridTool.areaShape, ...(Object.keys(state.gridTool.areaStyle ?? {}).length > 0 ? { style: state.gridTool.areaStyle } : {}) } }
          : {}),
      } satisfies ManualGridProjectState;
    case 'outline-text':
      return {
        generatorId: 'outline-text',
        text: state.textTool.text,
        stoneSize: state.textTool.stoneSize,
        outlineTextStyle: state.textTool.outlineTextStyle,
        edgeStoneSize: state.textTool.edgeStoneSize,
        ...(state.textTool.signSymbolAbove ? { signSymbolAbove: true } : {}),
        fontId: state.textTool.fontId,
        fontSizeMm: typeof state.textTool.fontSizeMm === 'number' ? state.textTool.fontSizeMm : 25,
        targetWidthMm: typeof state.textTool.targetWidthMm === 'number' ? state.textTool.targetWidthMm : null,
        targetHeightMm: typeof state.textTool.targetHeightMm === 'number' ? state.textTool.targetHeightMm : null,
        preserveAspectRatio: state.textTool.preserveAspectRatio,
        align: state.textTool.align,
        letterSpacingMm: typeof state.textTool.letterSpacingMm === 'number' ? state.textTool.letterSpacingMm : 0,
        lineSpacingMm: typeof state.textTool.lineSpacingMm === 'number' ? state.textTool.lineSpacingMm : 10,
        coverageMode: state.textTool.coverageMode,
        fillMode: state.textTool.fillMode,
        fillPattern: state.textTool.fillPattern,
        placementPattern: state.textTool.placementPattern,
        contourSettings: state.textTool.contourSettings,
        radialSettings: state.textTool.radialSettings,
        densityPreset: state.textTool.densityPreset,
        customSpacingMm: typeof state.textTool.customSpacingMm === 'number' ? state.textTool.customSpacingMm : 4.0,
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
      } satisfies OutlineTextProjectState;
    case 'dot-matrix-text':
      return {
        generatorId: 'dot-matrix-text',
        text: state.textTool.text,
        stoneSize: state.textTool.stoneSize,
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
        densityPreset: state.textTool.densityPreset,
        customSpacingMm: typeof state.textTool.customSpacingMm === 'number' ? state.textTool.customSpacingMm : 4.0,
        targetWidthMm: typeof state.textTool.targetWidthMm === 'number' ? state.textTool.targetWidthMm : null,
        targetHeightMm: typeof state.textTool.targetHeightMm === 'number' ? state.textTool.targetHeightMm : null,
        preserveAspectRatio: state.textTool.preserveAspectRatio,
        align: 'left',
        letterSpacingColumns: state.textTool.letterSpacingColumns,
        lineSpacingRows: state.textTool.lineSpacingRows,
      } satisfies DotMatrixTextProjectState;
    case 'svg-upload':
      if (!state.svgTool.uploadedSvgText && !state.svgTool.uploadedImageDataUrl) {
        return null;
      }
      return {
        generatorId: 'svg-upload',
        artworkPlacement: state.svgTool.artworkPlacement,
        autoPair: state.svgTool.autoPair,
        visualGap: state.svgTool.visualGap,
        autoRows: state.svgTool.autoRows,
        autoPolicy: state.svgTool.autoPolicy,
        uploadedSvgText: state.svgTool.uploadedSvgText,
        assetKind: state.svgTool.assetKind,
        uploadedImageDataUrl: state.svgTool.uploadedImageDataUrl,
        imageFileName: state.svgTool.imageFileName,
        renderMode: state.svgTool.renderMode,
        dimensionUnit: state.svgTool.dimensionUnit,
        stoneSize: state.svgTool.stoneSize,
        targetWidthMm: typeof state.svgTool.targetWidthMm === 'number' ? state.svgTool.targetWidthMm : null,
        targetHeightMm: typeof state.svgTool.targetHeightMm === 'number' ? state.svgTool.targetHeightMm : null,
        preserveAspectRatio: state.svgTool.preserveAspectRatio,
        coverageMode: state.svgTool.coverageMode,
        fillMode: state.svgTool.fillMode,
        fillPattern: state.svgTool.fillPattern,
        placementPattern: state.svgTool.placementPattern,
        contourSettings: state.svgTool.contourSettings,
        radialSettings: state.svgTool.radialSettings,
        layerRoles: state.svgTool.layerRoles,
        layerStoneColours: state.svgTool.layerStoneColours,
        densityPreset: state.svgTool.densityPreset,
        customSpacingMm: typeof state.svgTool.customSpacingMm === 'number' ? state.svgTool.customSpacingMm : 4.0,
        imageColorCount: state.svgTool.imageColorCount,
        imageThreshold: state.svgTool.imageThreshold,
        imageDetail: state.svgTool.imageDetail,
        imageInvert: state.svgTool.imageInvert,
        exactSpacing: state.svgTool.exactSpacing,
        interiorPattern: state.svgTool.interiorPattern,
        edgeStoneSize: state.svgTool.edgeStoneSize,
        cleanupEnabled: state.svgTool.cleanupEnabled,
        cleanupSimplify: state.svgTool.cleanupSimplify,
        cleanupSimplifyTol: state.svgTool.cleanupSimplifyTol,
        cleanupRemoveTiny: state.svgTool.cleanupRemoveTiny,
        cleanupMinLength: state.svgTool.cleanupMinLength,
        cleanupRemoveDups: state.svgTool.cleanupRemoveDups,
        cleanupDupTol: state.svgTool.cleanupDupTol,
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
      } satisfies SvgUploadProjectState;
    case 'rhinestone-font': {
      const calibration = TRW_STONE_SIZE_CALIBRATION[
        state.rhinestoneFontTool.stoneSize as keyof typeof TRW_STONE_SIZE_CALIBRATION
      ];
      if (!calibration) return null;

      const generatorId = state.rhinestoneFontTool.presentationMode === 'line'
        ? 'rhinestone-font-line'
        : state.rhinestoneFontTool.presentationMode === 'digits'
          ? 'rhinestone-font-digits'
          : 'rhinestone-font';

      return {
        generatorId,
        text: state.rhinestoneFontTool.text,
        stoneSize: state.rhinestoneFontTool.stoneSize,
        rhinestoneFontId: state.rhinestoneFontTool.rhinestoneFontId,
        targetStoneSizeMm: calibration.diameterMm,
        letterSpacingMm: typeof state.rhinestoneFontTool.letterSpacingMm === 'number' ? state.rhinestoneFontTool.letterSpacingMm : 0,
        lineSpacingMm: typeof state.rhinestoneFontTool.lineSpacingMm === 'number' ? state.rhinestoneFontTool.lineSpacingMm : 0,
        stoneSpacingFactor: state.rhinestoneFontTool.stoneSpacingFactor,
        presentationMode: state.rhinestoneFontTool.presentationMode,
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
      } satisfies RhinestoneFontProjectState;
    }
    case 'svg-alphabet':
      return {
        generatorId: 'svg-alphabet',
        text: state.svgAlphabetTool.text,
        stoneSize: state.svgAlphabetTool.stoneSize,
        svgAlphabetId: state.svgAlphabetTool.svgAlphabetId,
        letterSpacingMm: typeof state.svgAlphabetTool.letterSpacingMm === 'number' ? state.svgAlphabetTool.letterSpacingMm : 0,
        lineSpacingMm: typeof state.svgAlphabetTool.lineSpacingMm === 'number' ? state.svgAlphabetTool.lineSpacingMm : 0,
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
      };
    case 'letter-stencil':
      return {
        generatorId: 'letter-stencil',
        sourceType: state.letterStencilTool.sourceType,
        text: state.letterStencilTool.text,
        svgAlphabetId: state.letterStencilTool.svgAlphabetId,
        rhinestoneFontId: state.letterStencilTool.rhinestoneFontId,
        stoneSize: state.letterStencilTool.stoneSize,
        cardPaddingMm: typeof state.letterStencilTool.cardPaddingMm === 'number' ? state.letterStencilTool.cardPaddingMm : 0,
        cardCornerRadiusMm: typeof state.letterStencilTool.cardCornerRadiusMm === 'number' ? state.letterStencilTool.cardCornerRadiusMm : 0,
        minCardWidthMm: typeof state.letterStencilTool.minCardWidthMm === 'number' ? state.letterStencilTool.minCardWidthMm : 0,
        stoneSpacingFactor: state.letterStencilTool.stoneSpacingFactor,
        cardExtraHeightMm: typeof state.letterStencilTool.cardExtraHeightMm === 'number' ? state.letterStencilTool.cardExtraHeightMm : 0,
        layoutMode: state.letterStencilTool.layoutMode,
        cutSheetGapMm: typeof state.letterStencilTool.cutSheetGapMm === 'number' ? state.letterStencilTool.cutSheetGapMm : 0,
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
      };
    case 'template-import':
      if (!state.templateImportTool.uploadedSvgText) return null;
      return {
        generatorId: 'template-import',
        uploadedSvgText: state.templateImportTool.uploadedSvgText,
        svgFileName: state.templateImportTool.svgFileName,
        defaultStoneSize: state.templateImportTool.defaultStoneSize,
        importMetadata: {
          detectedDiameters: [...state.templateImportTool.detectedDiameters],
          detectedColors: [...state.templateImportTool.detectedColors],
          ignoredElements: state.templateImportTool.ignoredElements,
          originalStoneCount: state.template?.stones.length ?? state.editableTemplate.stones.length,
        },
        includeGuideBox: state.includeGuideBox,
        includeLabels: state.includeLabels,
        paddingMm: state.paddingMm,
      } satisfies TemplateImportProjectState;
    case 'manual-editor':
      return {
        generatorId: 'manual-editor',
        stones: toSavedStones(state.editableTemplate.isEditable ? state.editableTemplate.stones : []),
        includeGuideBox: state.includeGuideBox,
        paddingMm: state.paddingMm,
      } satisfies ManualEditorProjectState;
    default:
      return null;
  }
}

export function buildProjectFileFromEditorState(state: EditorState): RhinestoneProjectFile | null {
  let generatorState = state.workingIdle ? null : buildGeneratorStateFromEditorState(state);
  if (!generatorState && state.parts.length > 0) {
    // Nothing is being generated right now, but parts were kept: save them with an empty manual design.
    generatorState = { generatorId: 'manual-editor', stones: [], includeGuideBox: state.includeGuideBox, paddingMm: state.paddingMm } satisfies ManualEditorProjectState;
  }
  if (!generatorState) {
    return null;
  }

  return {
    schemaVersion: 1,
    ...(state.parts.length || state.editableTemplate.editingPart ? { objectVersion: 1 as const } : {}),
    savedAt: new Date().toISOString(),
    projectName: state.projectName,
    exportSettings: {
      includeGuideBox: state.includeGuideBox,
      includeLabels: state.includeLabels,
      paddingMm: state.paddingMm,
    },
    generatorState,
    editableState: state.editableTemplate.isEditable
      ? {
          isEditable: true,
          stones: toSavedStones(state.editableTemplate.stones),
          ...(state.editableTemplate.editingPart ? { editingPart: state.editableTemplate.editingPart } : {}),
          originalGeneratorState: generatorState.generatorId === 'manual-editor' ? null : generatorState,
        }
      : undefined,
    parts: state.parts.length > 0 ? state.parts.map(toSavedPart) : undefined,
    workingOffset: state.workingOffset.x !== 0 || state.workingOffset.y !== 0 ? { ...state.workingOffset } : undefined,
    designStoneColour: state.designStoneColour ?? undefined,
    activeTool: state.activeTool,
    manualToolState: {
      snapToGrid: state.manualTool.snapToGrid,
      gridSnapSize: state.manualTool.gridSnapSize,
      addStoneSize: state.manualTool.addStoneSize,
    },
  };
}

export function savedStoneToEditableStone(stone: SavedStone): EditableStone {
  const metadata: NonNullable<EditableStone['metadata']> = {...stone.autoMetadata};
  if (stone.color) metadata.fill = stone.color;
  if (stone.group) metadata.group = stone.group;
  if (stone.stoneColour) metadata.stoneColour = stone.stoneColour;
  if (stone.piece) metadata.piece = stone.piece;
  if (stone.importedDiameterMm !== undefined) metadata.importedDiameterMm = stone.importedDiameterMm;
  if (stone.unidentifiedDiameter !== undefined) metadata.unidentifiedDiameter = stone.unidentifiedDiameter;
  return {
    id: stone.id,
    center: { x: stone.x, y: stone.y },
    stoneSize: stone.stoneSize,
    holeDiameterMm: stone.holeDiameterMm,
    metadata: Object.keys(metadata).length > 0 ? metadata : undefined,
  };
}
