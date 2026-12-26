import { pinterestLink } from './pinterest';

export type PinDetails = { pin?: string; name?: string; group?: string; tags?: string };
const max = 250;
const normal = (file: string) => file.trim().normalize('NFC');
const invalid = 'Välj lokala bilder och en JSON-lista med filnamn och Pinterest-länk för varje bild.';

export function parsePinList(rows: unknown, files: readonly string[]): Map<string, PinDetails> {
  if (!Array.isArray(rows) || !rows.length || rows.length > max || files.length !== rows.length)
    throw Error(invalid);
  const available = new Map(files.map((f) => [normal(f), f]));
  if (available.size !== files.length) throw Error('Välj filer med unika namn.');
  const result = new Map<string, PinDetails>();
  for (const row of rows) {
    const file = typeof row?.file === 'string' && available.get(normal(row.file));
    if (!file || result.has(file) || /[\\/]/.test(file))
      throw Error('Varje filnamn ska matcha en vald bild exakt en gång.');
    const pin = pinterestLink(row.url);
    if (!pin) throw Error('Kontrollera Pinterest-länken för ' + file + '.');
    if (
      (row.group !== undefined && (typeof row.group !== 'string' || row.group.length > 60)) ||
      (row.name !== undefined && (typeof row.name !== 'string' || row.name.length > 100)) ||
      (row.tags !== undefined &&
        (!Array.isArray(row.tags) ||
          row.tags.length > 16 ||
          row.tags.some((t: unknown) => typeof t !== 'string' || t.length > 48)))
    )
      throw Error('Kontrollera namn, samling och taggar för ' + file + '.');
    result.set(file, { pin, name: row.name?.trim(), group: row.group?.trim(), tags: row.tags?.join(', ') });
  }
  return result;
}

export function pinId(url?: string) {
  const value = pinterestLink(url);
  if (!value) return;
  const parsed = new URL(value);
  if (parsed.hostname === 'pin.it') return 'short/' + parsed.pathname.replaceAll('/', '');
  return parsed.pathname.match(/^\/pin\/(\d+)\/$/)?.[1];
}

export async function prepareBatch(files: File[], source: string) {
  const lists = files.filter((file) => /\.json$/i.test(file.name));
  const photos = files.filter((file) => !lists.includes(file));
  const pin = source.trim() ? pinterestLink(source) : undefined;
  if (source.trim() && !pin) throw Error('Ange en Pinterest-länk eller lämna källan tom.');
  if (!lists.length) {
    if (pinId(pin) && photos.length > 1)
      throw Error('Välj en bild för en enskild pin eller ange en tavla för flera bilder.');
    return photos.map((file) => ({ file, fields: { pin } as PinDetails }));
  }
  if (lists.length !== 1 || lists[0].size > 300_000 || !photos.length) throw Error(invalid);
  let rows: unknown;
  try {
    rows = JSON.parse(await lists[0].text());
  } catch {
    throw Error(invalid);
  }
  const match = parsePinList(
    rows,
    photos.map((f) => f.name)
  );
  return photos.map((file) => ({ file, fields: match.get(file.name)! }));
}
