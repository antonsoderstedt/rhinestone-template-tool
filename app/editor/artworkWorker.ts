/// <reference lib="webworker" />
/**
 * Makes the stones for an artwork off the main thread, so the page stays responsive while a big or fine artwork is laid out.
 * It receives the artwork settings and answers with the same thing `generateArtwork` returns.
 */

import { generateArtwork } from './auto/defaultArtwork';
import type { RasterImage } from '@/src/lib/rhinestone-engine/artwork/rasterLayers';
import type { SvgToolState } from './EditorState';

export interface ArtworkWorkerRequest {
  id: number;
  svgTool: SvgToolState;
  image?: RasterImage;
}

export type ArtworkWorkerResponse =
  | { id: number; ok: true; result: Awaited<ReturnType<typeof generateArtwork>> }
  | { id: number; ok: false; message: string };

self.onmessage = async (event: MessageEvent<ArtworkWorkerRequest>) => {
  const { id, svgTool } = event.data;
  try {
    const response: ArtworkWorkerResponse = { id, ok: true, result: await generateArtwork(svgTool, event.data.image) };
    self.postMessage(response);
  } catch (error) {
    const response: ArtworkWorkerResponse = { id, ok: false, message: error instanceof Error ? error.message : String(error) };
    self.postMessage(response);
  }
};
