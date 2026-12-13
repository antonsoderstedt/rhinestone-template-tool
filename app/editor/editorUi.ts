import type { ComponentType } from 'react';
import { Grid3X3, MousePointer2, MousePointerClick, Type, Upload } from 'lucide-react';
import type { GeneratorId } from '@/src/lib/rhinestone-engine/index';
import type { EditorState, EditorTool } from './EditorState';

export type SourcePanelTool = 'text' | 'svg' | 'grid' | 'rhinestone-font' | 'svg-alphabet' | 'letter-stencil' | 'template-import' | 'manual';

export interface EditorToolConfig {
  id: EditorTool;
  label: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
}

/** The single canonical tool list — drives both the properties-panel switcher and any compact toolbar. */
export const EDITOR_TOOLS: readonly EditorToolConfig[] = [
  { id: 'select', label: 'Select', description: 'Select, move, and box-select stones', icon: MousePointer2 },
  { id: 'text', label: 'Text', description: 'Your words in stones: traced letters, dots or a stone font', icon: Type },
  { id: 'rhinestone-font', label: 'Stone Font', description: 'Pre-placed stones from a rhinestone font', icon: Type },
  { id: 'svg-alphabet', label: 'Alphabet', description: 'Compose text from a per-letter SVG alphabet', icon: Type },
  { id: 'letter-stencil', label: 'Stencils', description: 'Reusable per-letter stencil cards to spell words', icon: Type },
  { id: 'svg', label: 'Artwork', description: 'Upload SVG or image artwork', icon: Upload },
  { id: 'template-import', label: 'Import', description: 'Keep stones from an existing SVG template', icon: Upload },
  { id: 'grid', label: 'Grid', description: 'Build an even stone grid', icon: Grid3X3 },
  { id: 'manual', label: 'Pen', description: 'Draw with stones directly', icon: MousePointerClick },
];

/** Stone fonts and alphabets are looks of the Text tool now, so the tool rail has no button of their own. */
export const RAIL_TOOLS: readonly EditorToolConfig[] = EDITOR_TOOLS.filter((tool) => tool.id !== 'rhinestone-font' && tool.id !== 'svg-alphabet');

/** The rail button that stands for the active tool. */
export function railToolFor(tool: EditorTool): EditorTool {
  return tool === 'rhinestone-font' || tool === 'svg-alphabet' ? 'text' : tool;
}

export interface StatusCopy {
  label: 'Generated' | 'Editable';
  description: string;
  actionHint: string;
}

function mapGeneratorToTool(generatorId: GeneratorId | null): SourcePanelTool | null {
  switch (generatorId) {
    case 'outline-text':
    case 'dot-matrix-text':
      return 'text';
    case 'svg-upload':
      return 'svg';
    case 'manual-grid':
      return 'grid';
    case 'rhinestone-font':
    case 'rhinestone-font-line':
    case 'rhinestone-font-digits':
      return 'rhinestone-font';
    case 'svg-alphabet':
      return 'svg-alphabet';
    case 'letter-stencil':
      return 'letter-stencil';
    case 'template-import':
      return 'template-import';
    case 'manual-editor':
      return 'manual';
    default:
      return null;
  }
}

function mapTemplateIdToTool(templateId: string | undefined): SourcePanelTool | null {
  if (!templateId) return null;
  if (templateId.startsWith('text-outline') || templateId.startsWith('text-dotmatrix')) {
    return 'text';
  }
  if (templateId.startsWith('svg-') || templateId.startsWith('image-artwork-')) {
    return 'svg';
  }
  if (templateId.startsWith('grid-')) {
    return 'grid';
  }
  if (templateId.startsWith('rhinestone-font-')) {
    return 'rhinestone-font';
  }
  if (templateId.startsWith('svg-alphabet')) {
    return 'svg-alphabet';
  }
  if (templateId.startsWith('letter-stencil')) {
    return 'letter-stencil';
  }
  if (templateId.startsWith('imported-template')) {
    return 'template-import';
  }
  return null;
}

export function getSourcePanelTool(state: EditorState): SourcePanelTool {
  if (
    state.activeTool === 'text' || 
    state.activeTool === 'svg' || 
    state.activeTool === 'grid' || 
    state.activeTool === 'rhinestone-font' || 
    state.activeTool === 'svg-alphabet' || 
    state.activeTool === 'letter-stencil' || 
    state.activeTool === 'template-import' || 
    state.activeTool === 'manual'
  ) {
    return state.activeTool;
  }

  const fromEditable = mapGeneratorToTool(state.editableTemplate.sourceGenerator);
  if (fromEditable) return fromEditable;

  const fromTemplateId = mapTemplateIdToTool(state.template?.id);
  return fromTemplateId ?? 'text';
}

export function getEditableStatusCopy(isEditable: boolean): StatusCopy {
  return isEditable
    ? {
        label: 'Editable',
        description: 'Stones can be edited individually.',
        actionHint: 'Use Select or Add to refine the design stone by stone.',
      }
    : {
        label: 'Generated',
        description: 'Changes to the settings below update the design.',
        actionHint: 'Adjust the source settings or make the result editable to fine-tune stones.',
      };
}

export function getSelectionEmptyState(isEditable: boolean) {
  if (!isEditable) {
    return {
      title: 'Generated output',
      description: 'Changes to the settings update the design. Choose Edit stones one by one when you want to move single stones.',
      tips: [
        'Use the tool rail to switch between Text, Artwork, Grid and Pen.',
        'Click a stone, or choose Edit stones one by one, to select and move single stones.',
      ],
    };
  }

  return {
    title: 'Nothing selected',
    description: 'Select a stone to edit its properties or drag a box to work with multiple stones.',
    tips: [
      'Click a stone to select it.',
      'Shift-click adds or toggles a stone in the selection.',
      'Drag on empty canvas space to start box selection.',
    ],
  };
}

export function getSelectionActionState(selectedCount: number) {
  return {
    canDuplicate: selectedCount > 0,
    duplicateReason: selectedCount > 0 ? null : 'Select at least one stone to duplicate it.',
    canDelete: selectedCount > 0,
    deleteReason: selectedCount > 0 ? null : 'Select at least one stone to delete it.',
    canAlign: selectedCount >= 2,
    alignReason: selectedCount >= 2 ? null : 'Select at least two stones to align them.',
    canDistribute: selectedCount >= 3,
    distributeReason: selectedCount >= 3 ? null : 'Select at least three stones to distribute spacing.',
  };
}

export function getToolShortcutLabel(tool: EditorTool): string | null {
  switch (tool) {
    case 'select':
      return 'Esc clears selection';
    case 'manual':
      return 'Space pans';
    default:
      return null;
  }
}

const TOOL_CANVAS_HINTS: Partial<Record<EditorTool, string>> = {
  select: 'Click a stone to select it, drag a box to select several, or drag a stone to move it. Cmd/Ctrl+A selects the whole design.',
  manual: 'Click or drag to place stones. Hold Space/middle mouse or use wheel to pan. Ctrl/Cmd + wheel zooms.',
  text: 'Type your text in the panel on the right. The design updates as you type.',
  'rhinestone-font': 'Pick a rhinestone font and type your word — stones are placed for you.',
  'svg-alphabet': 'Type a word in the panel on the right to compose it from the SVG alphabet.',
  'letter-stencil': 'Type a word in the panel on the right to spell it with letter stencils.',
  svg: 'Upload artwork in the panel on the right to fill it with stones.',
  'template-import': 'Import an existing SVG template to bring its stones in here.',
  grid: 'Set rows, columns and spacing in the panel on the right to get an even stone grid.',
};

/** Short, plain-language meanings for terms beginners meet in the studio. */
export const GLOSSARY = {
  stoneSize: 'SS6–SS20 is the rhinestone size. A bigger number means a bigger stone and a bigger hole in the template.',
  spacing: 'Spacing is the distance between stone centres. Tighter looks fuller but can tear the flock; Safe leaves extra room.',
  collision: 'Two stones are in collision when their holes are too close to cut cleanly.',
  calibration: 'Calibration means cutting a test sheet and measuring the real hole sizes, so your export fits your stones.',
} as const;

/** One-tap examples for an empty design. */
export const TEXT_EXAMPLES: readonly { label: string; text: string }[] = [
  { label: 'A name', text: 'EMMA' },
  { label: 'Jersey number', text: '07' },
  { label: 'Team + year', text: 'TIGERS 2026' },
  { label: 'A word', text: 'LOVE' },
];

/** The twelve star signs as words, to try in every font. */
export const ZODIAC_NAMES: readonly string[] = ['ARIES', 'TAURUS', 'GEMINI', 'CANCER', 'LEO', 'VIRGO', 'LIBRA', 'SCORPIO', 'SAGITTARIUS', 'CAPRICORN', 'AQUARIUS', 'PISCES'];

export function getCanvasHint(activeTool: EditorTool): string {
  return TOOL_CANVAS_HINTS[activeTool] ?? 'Pan, zoom, and fit the current design without leaving the editor.';
}

/** A sentence for screen readers in place of the picture of the design. */
export function describeDesignForScreenReader(
  stones: ReadonlyArray<{ center: { x: number; y: number }; holeDiameterMm: number }>,
  selectedCount = 0,
): string {
  if (stones.length === 0) return 'Design canvas. Nothing here yet.';
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const stone of stones) {
    const r = stone.holeDiameterMm / 2;
    minX = Math.min(minX, stone.center.x - r);
    minY = Math.min(minY, stone.center.y - r);
    maxX = Math.max(maxX, stone.center.x + r);
    maxY = Math.max(maxY, stone.center.y + r);
  }
  const selected = selectedCount > 0 ? ` ${selectedCount} selected.` : '';
  return `Design canvas. ${stones.length} stone${stones.length === 1 ? '' : 's'}, about ${Math.round(maxX - minX)} by ${Math.round(maxY - minY)} millimetres.${selected}`;
}
