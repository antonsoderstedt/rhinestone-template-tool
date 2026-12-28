import { readStudy, type Study } from './study';
import { pinterestLink } from '../ideas/pinterest';
import { readTechnique, type Technique } from '../ideas/techniques';

export type Frame = { title: string; index: number; seconds: number; ref?: string };
export type SourceNote = {
  url: string;
  board: string;
  title: string;
  notes: string;
  tags: string;
  format: string;
  frames: Frame[];
  technique?: Technique;
  study?: Study;
};
const storageKey = 'studio3.sources.v1';
const normal = (s: string) => s.normalize('NFC').toLowerCase().trim();
const fold = (s: string) => normal(s).normalize('NFD').replace(/\p{M}/gu, '');
const maxEntries = 3000;
const sizeLimit = 2800000;
function text(value: unknown, limit: number, required = false) {
  if (
    typeof value !== 'string' ||
    value.length > limit ||
    (required && !value.trim()) ||
    /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value)
  )
    throw Error('Kontrollera källans textfält.');
  return value.trim();
}
function safeLink(raw: string) {
  const valid = pinterestLink(raw);
  if (valid) return valid;
  // Some private pins use an opaque path. Preserve it only in the source notebook.
  const link = text(raw, 2048);
  if (/^https:\/\/(?:(?:www|[a-z]{2})\.)?pinterest\.com\/pin\/[A-Za-z0-9_-]{40,150}\/?$/u.test(link))
    return link.replace(/\/?$/, '/');
  const listing=link.match(/^https:\/\/(?:www\.)?etsy\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?listing\/(\d{1,24})(?:[/?#]|$)/iu);
  if (listing) return 'https://www.etsy.com/listing/'+listing[1];
  throw Error('Ange en giltig Pinterest-länk eller Etsy-produkt.');
}
export function sourceKey(r: SourceNote) {
  if (!r.url) return JSON.stringify(['local', normal(r.title), normal(r.board)]);
  const url = new URL(r.url);
  return JSON.stringify([
    url.hostname === 'www.etsy.com' ? 'etsy' : url.hostname === 'pin.it' ? 'short' : 'pin',
    url.pathname.replace(/\/$/, ''),
    normal(r.board),
  ]);
}
function readNote(s: SourceNote, local: boolean): SourceNote {
  if (!s || !Array.isArray(s.frames) || s.frames.length > 64)
    throw Error('Välj högst 64 stillbilder per källa.');
  const frames = s.frames.map((f) => {
    if (
      !f ||
      !Number.isInteger(f.index) ||
      f.index < 1 ||
      f.index > 9999 ||
      !Number.isFinite(f.seconds) ||
      f.seconds < 0 ||
      f.seconds > 86400
    )
      throw Error('Kontrollera tidpunkt och bildnummer.');
    return {
      index: f.index,
      seconds: f.seconds,
      title: text(f.title, 180, true),
      ...(local && f.ref !== undefined && { ref: text(f.ref, 180, true) }),
    };
  });
  return {
    board: text(s.board, 120, true),
    url: s.url === '' ? '' : safeLink(s.url),
    title: text(s.title, 480, true),
    format: text(s.format, 80),
    notes: text(s.notes, 3000),
    tags: text(s.tags, 600),
    frames,
    ...(s.study !== undefined && { study:readStudy(s.study) }),
    ...(s.technique !== undefined && { technique: readTechnique(s.technique) }),
  };
}
export function readSources(input: unknown, local = true) {
  if (!Array.isArray(input) || input.length > maxEntries) throw Error('En lista kan ha högst 3 000 källor.');
  const found = new Set<string>();
  const rows = input.map((r) => {
    const item = readNote(r, local),
      key = sourceKey(item);
    if (found.has(key)) throw Error('Samma källa finns redan på tavlan.');
    found.add(key);
    return item;
  });
  if (JSON.stringify(rows).length > sizeLimit)
    throw Error('Teknikbiblioteket är för stort. Dela upp listan.');
  return rows;
}
export const portableSources = (rows: SourceNote[]) => readSources(rows, false);
export function loadSources() {
  return readSources(JSON.parse(localStorage.getItem(storageKey) ?? '[]'));
}
export function writeSources(rows: SourceNote[], expected: SourceNote[]) {
  const ready = readSources(rows);
  if (JSON.stringify(loadSources()) !== JSON.stringify(readSources(expected)))
    throw Error('Listan har ändrats. Öppna Tekniker på nytt innan du sparar.');
  try {
    localStorage.setItem(storageKey, JSON.stringify(ready));
  } catch {
    throw Error('Kunde inte spara. Kontrollera ledigt utrymme i webbläsaren.');
  }
  return ready;
}
export function mergeSources(existing: SourceNote[], incoming: SourceNote[]) {
  const keys = new Set(existing.map(sourceKey));
  return readSources([...existing, ...portableSources(incoming).filter((n) => !keys.has(sourceKey(n)))]);
}
export function searchSources(rows: SourceNote[], query: string) {
  const parts = fold(query).split(/\s+/).filter(Boolean);
  if (!parts.length) return rows;
  return rows.filter((r) => {
    const hay = fold(
      [
        r.title,
        r.url,
        r.board,
        r.tags,
        r.notes,
        r.format,
        r.technique?.style,
        r.technique?.shape,
        r.study?.word, r.study?.source, r.study?.measure, r.study?.ss, r.study?.ring?'krans':'',
        ...r.frames.map((f) => [f.index, f.seconds, f.title].join(' ')),
      ].join(' '),
    );
    return parts.every((q) => hay.includes(q));
  });
}
function records(text: string) {
  if (text.length > 6000000) throw Error('Välj en CSV-fil på högst 6 MB.');
  const rows: string[][] = [];
  let row: string[] = [],
    cell = '',
    quote = false,
    closed = false;
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n';
    if (quote) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quote = false;
        closed = true;
      }
    } else if (c === ';' || c === '\n' || c === '\r') {
      row.push(cell);
      cell = '';
      closed = false;
      if (row.length > 64) throw Error('För många kolumner på raden.');
      if (c !== ';') {
        if (row.length > 1 || row[0].trim()) rows.push(row);
        row = [];
        if (rows.length > maxEntries + 1) throw Error('Välj högst 3 000 rader.');
        if (c === '\r' && text[i + 1] === '\n') i++;
      }
    } else if (c === '"' && !cell && !closed) quote = true;
    else if (closed || c === '"') throw Error('Felaktiga citattecken i CSV-filen.');
    else cell += c;
  }
  if (quote) throw Error('Ett textfält saknar avslutande citattecken.');
  return rows;
}
export function importPins(csv: string, current: SourceNote[]) {
  const [headers, ...rows] = records(csv.replace(/^\uFEFF/, ''));
  const names = headers?.map((s) => s.trim());
  if (
    !names ||
    new Set(names).size !== names.length ||
    !['Tavla', 'Källänk', 'Visuell observation'].every((k) => names.includes(k))
  )
    throw Error('Välj en semikolonseparerad CSV med Tavla, Källänk och Visuell observation.');
  const seen = new Set(current.map(sourceKey)),
    added: SourceNote[] = [],
    failed: string[] = [];
  let skipped = 0;
  rows.forEach((row, i) => {
    const get = (name: string) => row[names.indexOf(name)]?.trim() ?? '';
    try {
      if (row.length !== headers.length) throw Error('Fel antal fält.');
      if (!get('Källänk')) throw Error('CSV-posten saknar källänk.');
      const notes = [
        'Arbetsgång eller lucka',
        'Stöd för huvuduppgiften',
        'Jämför även',
        'Sidor i serie',
        'Videor',
        'Tidsbilder',
      ]
        .map((k) => (get(k) && get(k) !== '0' ? k + ' · ' + get(k) : ''))
        .filter(Boolean)
        .join('\n');
      const item = readNote(
        {
          board: get('Tavla'),
          title: get('Visuell observation'),
          url: get('Källänk'),
          tags: [get('Nr'), get('Tekniker')].filter(Boolean).join(' · '),
          format: get('Format'),
          notes,
          frames: [],
        },
        true,
      );
      const key = sourceKey(item);
      if (seen.has(key)) {
        skipped++;
        return;
      }
      added.push(item);
      seen.add(key);
    } catch (e) {
      failed.push('Post ' + (i + 1) + ' · ' + (e instanceof Error ? e.message : 'Ogiltig rad.'));
    }
  });
  return { added, failed, skipped, total: rows.length };
}
