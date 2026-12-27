// The project can include a generated image layer. References and preferences
// live in a separate per-origin database with their own opt-in transfer.
import { cleanRecipe, validImage } from './atelierRecipes';

export type Piece = {
  id: string;
  type: 'reference' | 'design' | 'image' | 'profile';
  name: string;
  album: string;
  recipe: ReturnType<typeof cleanRecipe>;
  image?: string;
  text?: string;
  saved: number;
};
async function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('rhinestone-atelier', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('pieces', { keyPath: 'id' });
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}
export async function collection(add: Piece[] = [], remove: string[] = [], restoring = false) {
  const db = await database();
  try {
    return await new Promise<Piece[]>((resolve, reject) => {
      const tx = db.transaction('pieces', add.length || remove.length ? 'readwrite' : 'readonly');
      const store = tx.objectStore('pieces');
      for (const id of remove) store.delete(id);
      for (const item of add) {
        // Abort the entire restore on a concurrent insert, never replace artwork.
        if (restoring && item.type !== 'profile') store.add(item);
        else store.put(item);
      }
      const req = store.getAll();
      tx.onabort = () => reject(tx.error);
      tx.oncomplete = () => {
        // Only accept local PNGs that passed through the normalisation step.
        const items: Piece[] = req.result.filter(
          (p) =>
            p &&
            typeof p.id === 'string' &&
            /^[a-z0-9-]{1,48}$/.test(p.id) &&
            typeof p.name === 'string' &&
            typeof p.album === 'string' &&
            (['design', 'profile'].includes(p.type) ||
              (['reference', 'image'].includes(p.type) && validImage(p.image)))
        );
        resolve(
          items
            .map((p) => ({
              ...p,
              saved: Number.isFinite(p.saved) ? p.saved : 0,
              text: typeof p.text === 'string' ? p.text.slice(0, p.type === 'profile' ? 150 : 600) : '',
              recipe: cleanRecipe(p.recipe, p.type === 'image' || p.type === 'reference'),
            }))
            .sort((a, b) => b.saved - a.saved)
        );
      };
    });
  } finally {
    db.close();
  }
}
