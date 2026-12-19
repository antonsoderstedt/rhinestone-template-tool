/**
 * Runs artwork generation in a Web Worker when the browser has one, and on the main thread when it does not (or when the
 * worker could not be started). The result is the same either way: both run `generateArtwork`.
 */

import type { SvgToolState } from './EditorState';
import type { RasterImage } from '@/src/lib/rhinestone-engine/artwork/rasterLayers';
import type { ArtworkGeneration } from './artworkCore';
import type { ArtworkWorkerRequest, ArtworkWorkerResponse } from './artworkWorker';

interface Pending {
  resolve: (value: ArtworkGeneration) => void;
  reject: (error: Error) => void;
  svgTool: SvgToolState;
  image?: RasterImage;
}

let worker: Worker | null = null;
let workerBroken = false;
let nextId = 1;
const pending = new Map<number, Pending>();

async function local(tool: SvgToolState, image?: RasterImage) {
  return (await import('./auto/defaultArtwork')).generateArtwork(tool, image);
}

function failAll() {
  const waiting = [...pending.values()];
  pending.clear();
  for (const item of waiting) local(item.svgTool, item.image).then(item.resolve, item.reject);
}

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === 'undefined') return null;
  if (worker) return worker;
  try {
    const created = new Worker(new URL('./artworkWorker.ts', import.meta.url), { type: 'module' });
    created.onmessage = (event: MessageEvent<ArtworkWorkerResponse>) => {
      const message = event.data;
      const item = pending.get(message.id);
      if (!item) return;
      pending.delete(message.id);
      if (message.ok) item.resolve(message.result);
      else item.reject(new Error(message.message));
    };
    created.onerror = () => {
      if(worker!==created)return;
      workerBroken = true;
      worker = null;
      created.terminate();
      failAll();
    };
    worker = created;
    return created;
  } catch {
    workerBroken = true;
    return null;
  }
}

export function generateSvgArtworkAsync(svgTool: SvgToolState, image?: RasterImage): Promise<ArtworkGeneration> {
  if(worker && pending.size){
    const stale=worker;
    worker=null;
    stale.terminate();
    for(const job of pending.values())job.reject(new DOMException('Superseded artwork','AbortError'));
    pending.clear();
  }
  const active = getWorker();
  if (!active) return local(svgTool, image);
  return new Promise<ArtworkGeneration>((resolve, reject) => {
    const id = nextId++;
    pending.set(id, { resolve, reject, svgTool, image });
    const request: ArtworkWorkerRequest = { id, svgTool, image };
    active.postMessage(request);
  });
}
