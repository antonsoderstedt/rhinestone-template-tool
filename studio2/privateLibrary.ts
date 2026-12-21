import { fetchLibrary } from '../app/lib/library/libraryClient';
import { designsWithUploads, type LibraryItem } from '../src/lib/library/libraryItems';
import { makeCatalogRow } from './catalogEntry';

// Apply admin edits to the source IDs, before Studio translates old bundle aliases.
// A malformed upload may fail independently of the rest of the library.
export async function readStudioLibrary(fetcher: typeof fetch = fetch) {
  const state = await fetchLibrary(fetcher);
  if (!state.ok) return { overlay: null, uploads: [], failed: state.reason !== 'unavailable' };
  const { overlay, items } = state.value;
  type Upload = { id: string; title: string; category: string; item: LibraryItem; file: string };
  const queue = designsWithUploads<Upload>([], items, overlay, (item, file) =>
    ({ id: item.id, title: item.name, category: item.category, item, file }));
  const uploads: ReturnType<typeof makeCatalogRow>[] = [];
  let failed = false;
  const worker = async () => {
    for (let upload = queue.shift(); upload; upload = queue.shift()) {
      try {
        const { item, id, title, category, file } = upload;
        const response = await fetcher(file, { credentials: 'same-origin' });
        if (!response.ok || !item.design) throw Error('Missing design');
        const row = makeCatalogRow({ id, title, category, source: file, stones: item.design.stones }, await response.json());
        uploads.push(row);
      } catch {
        failed = true;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  uploads.sort((a, b) => a.id.localeCompare(b.id));
  return { overlay: overlay.design, uploads, failed };
}
