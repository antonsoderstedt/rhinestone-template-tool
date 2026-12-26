import type { Drawing } from '../../../../src/lib/rhinestone-engine/studio3/composition';
import { localCall } from '../../ideas/ideas';
import { composeInput, drawingData } from './schema.mjs';

export type ComposeInput = {
  prompt: string;
  context?: string;
  style?: string;
  palette?: string[];
  previous?: Drawing;
  freehand?: boolean;
  seed: number;
  option: number;
};

export function validateDrawing(value: unknown): Drawing {
  const drawing = drawingData(value);
  if (!drawing) throw Error('Crystal kunde inte läsa skissen. Försök igen.');
  return drawing as Drawing;
}

export async function composeDrawing(input: ComposeInput, signal: AbortSignal): Promise<Drawing> {
  signal.throwIfAborted();
  const request = composeInput(input);
  if (!request) throw Error('Kontrollera din beskrivning, stil och tidigare skiss.');
  const { drawing } = await localCall('compose', signal, request);
  signal.throwIfAborted();
  const result = validateDrawing(drawing);
  if (request.freehand && result.parts.some((p) => !p.points))
    throw Error('Frihand kräver egna kurvor. Prova igen.');
  return result;
}
