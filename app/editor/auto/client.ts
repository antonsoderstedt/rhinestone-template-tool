import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import type { Result } from './compute';

// Session-scoped LRU. A terminated worker can still have a queued message.
export function studioClient(start: () => Worker) {
  let active: { worker: Worker; reject: (reason: Error) => void } | undefined;
  const cache = new Map<string, Result>();
  function cancel() {
    const old = active; active = undefined;
    old?.worker.terminate();
    old?.reject(new DOMException('Avbruten', 'AbortError'));
  }
  async function run(recipe: Recipe): Promise<Result> {
    cancel();
    const key = JSON.stringify(recipe);
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key); cache.set(key, hit);
      return structuredClone(hit);
    }
    return new Promise<Result>((resolve, reject) => {
      const worker = start();
      active = { worker, reject };
      const finish = (error?: string, value?: Result) => {
        if (active?.worker !== worker) return;
        active = undefined; worker.terminate();
        if (!value) { reject(Error(error || 'Bakgrundsjobbet stoppades.')); return; }
        if (key.length < 4000000) {
          cache.set(key, value);
          if (cache.size > 3) cache.delete(cache.keys().next().value!);
        }
        resolve(structuredClone(value));
      };
      worker.onmessage = e => finish(e.data.error, e.data.value);
      worker.onerror = e => finish(e.message);
      worker.onmessageerror = () => finish('Ogiltigt arbetssvar.');
      try { worker.postMessage(recipe); } catch { finish('Kunde inte starta Auto.'); }
    });
  }
  return { run, cancel };
}
