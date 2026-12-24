import type { Piece } from './atelierCollection';
import { cleanRecipe, validImage } from './atelierRecipes';

const format = 'rhinestone-atelier-v1';
export const maxBytes = 64 * 1024 * 1024;
type Choices = { image: boolean; reference: boolean; profile: boolean };
const invalid = () => {
  throw Error('Ogiltig samlingsfil. Välj en fil som sparats från Samlingar.');
};

// A collection is separate from the project and may contain private originals.
// Never copy arbitrary object fields across that boundary.
function validated(raw: unknown): Piece {
  if (!raw || typeof raw !== 'object') return invalid();
  const p = raw as Piece;
  const picture = p.type === 'image' || p.type === 'reference';
  if (
    !['design', 'reference', 'image', 'profile'].includes(p.type) ||
    typeof p.id !== 'string' ||
    !/^[a-z0-9-]{1,48}$/.test(p.id) ||
    (p.type === 'profile') !== (p.id === 'style') ||
    typeof p.album !== 'string' ||
    !p.album.trim() ||
    p.album.length > 44 ||
    typeof p.name !== 'string' ||
    !p.name.trim() ||
    p.name.length > 100 ||
    !Number.isSafeInteger(p.saved) ||
    p.saved < 0 ||
    !p.recipe ||
    typeof p.recipe !== 'object' ||
    (picture && !validImage(p.image))
  )
    return invalid();
  const recipe = cleanRecipe(p.recipe, picture);
  if (Object.entries(recipe).some(([k, v]) => p.recipe[k as keyof typeof recipe] !== v)) return invalid();
  const text = p.type === 'profile' || p.type === 'image' ? (p.text ?? '') : '';
  if (typeof text !== 'string' || text.length > (p.type === 'profile' ? 150 : 600)) return invalid();
  return {
    id: p.id,
    type: p.type,
    saved: p.saved,
    album: p.album,
    name: p.name,
    recipe,
    text,
    ...(picture ? { image: p.image } : {}),
  };
}

export function selectPieces(items: Piece[], allow: Choices) {
  return items.filter((p) => p.type === 'design' || allow[p.type] === true);
}

function checkLimit(items: Piece[]) {
  if (!items.length) throw Error('Välj vad du vill ta med i filen.');
  if (items.length > 5000) throw Error('Välj en mindre samling med högst 5 000 poster.');
  if (new Set(items.map((p) => p.id)).size !== items.length) return invalid();
}

export function exportPieces(items: Piece[], allow: Choices) {
  const pieces = selectPieces(items, allow).map(validated);
  checkLimit(pieces);
  if (pieces.reduce((n, p) => n + (p.image?.length ?? 0), 0) > maxBytes)
    throw Error('Över 64 MB. Välj en mindre samling eller utelämna bilder.');
  const data = JSON.stringify({ format, pieces });
  if (new Blob([data]).size > maxBytes)
    throw Error('Över 64 MB. Välj en mindre samling eller utelämna bilder.');
  return data;
}

export function parsePieces(data: string): Piece[] {
  if (data.length > maxBytes) return invalid();
  let file;
  try {
    file = JSON.parse(data);
  } catch {
    return invalid();
  }
  if (file?.format !== format || !Array.isArray(file.pieces)) return invalid();
  checkLimit(file.pieces);
  return file.pieces.map(validated);
}

export function planRestore(existing: Piece[], incoming: Piece[], allow: Choices) {
  const ids = new Set(existing.map((p) => p.id));
  const pieces = selectPieces(incoming, allow);
  const added = pieces.filter((p) => !ids.has(p.id) || p.type === 'profile');
  return {
    added,
    skipped: pieces.length - added.length,
    replaceStyle: ids.has('style') && added.some((p) => p.type === 'profile'),
  };
}

export function withStyle(base: Piece['recipe'], profile: Piece['recipe']) {
  const { style, hue, decoration, fill, detail, wing } = profile;
  return { ...base, style, hue, decoration, fill, detail, wing };
}
