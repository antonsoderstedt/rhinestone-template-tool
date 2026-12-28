import { archive, productionPlan } from '../export';
import { makeText } from '../lettering';
import { placeLetters, planLetters } from '../alphabets/build';
import { sportExtra, sportWord } from '../alphabets/families';
import { seamProposal } from '../alphabets/wordModel';
import { centreScale, dotBounds } from '../scene';
import { isArabic, parseProject, type Layer, type Project } from '../project';
import { filename } from '../storage';

export const listLimit = 65_536;
const partLimit = 32 * 1024 * 1024;
const badCsv = 'Kontrollera citattecken och antal kolumner i CSV-filen. Använd en rad per namn.';
const badCount = 'Ange mellan 1 och 25 namn. Dela en längre lista i flera omgångar.';
export type Variant = {
  index: number; name: string; filename: string; bytes: number;
  error?: string; project?: Project; sheets?: number; stones?: number;
};

function columns(line: string, delimiter: string) {
  const fields: string[] = [];
  let current = '', quoted = false, ended = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted && char === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (char === '"') {
      if (!quoted && (current.trim() || ended)) throw Error(badCsv);
      quoted = !quoted;
      ended = !quoted;
    } else if (char === delimiter && !quoted) {
      fields.push(current.trim());
      current = '';
      ended = false;
    } else if (ended && char.trim()) throw Error(badCsv);
    else current += char;
  }
  if (quoted) throw Error(badCsv);
  fields.push(current.trim());
  return fields;
}

/** One name per line, or one explicit name column in a UTF-8 table. */
export function readNames(input: string) {
  if (input.length > listLimit) throw Error('Namnlistan är för stor. Välj högst 64 kB.');
  const lines = input.replace(/^\uFEFF/, '').split(/\r\n?|\n/).filter(line => line.trim());
  if (!lines.length || lines.length > 26) throw Error(badCount);
  let quoted = false, delimiter = '';
  for (const c of lines[0]) {
    if (c === '"') quoted = !quoted;
    if (!quoted && ',;\t'.includes(c)) {
      delimiter = c;
      break;
    }
  }
  const first = columns(lines[0], delimiter);
  const header = first.flatMap((s, i) => /^(namn|name)$/i.test(s) ? [i] : []);
  if (header.length > 1 || (first.length > 1 && !header.length))
    throw Error('För flera kolumner behövs en rubrik som heter Namn eller Name.');
  const rows = lines.slice(header.length);
  if (!rows.length || rows.length > 25) throw Error(badCount);
  return rows.map((line, i) => {
    const fields = columns(line, delimiter);
    if (fields.length !== first.length) throw Error(badCsv);
    const name = fields[header[0] ?? 0].normalize('NFC');
    if (!name) throw Error('Namn saknas på rad ' + (i + header.length + 1) + '.');
    return name;
  });
}

export function usable(layer: Layer) {
  return !layer.hidden && !layer.locked &&
    ((layer.kind === 'text' && !!layer.font && !layer.dots) || !!layer.letterDesign);
}

export async function prepareNames(
  original: Project, layerId: string, names: string[], signal: AbortSignal, progress?: (row: Variant) => void
) {
  if (!names.length || names.length > 25) throw Error(badCount);
  const layer = original.layers.find(l => l.id === layerId);
  if (!layer || !usable(layer)) throw Error('Välj ett synligt och olåst textlager.');
  const results: Variant[] = [];
  for (const [index, name] of names.entries()) {
    signal.throwIfAborted();
    const prefix = String(index + 1).padStart(2, '0') + '-';
    const row: Variant = { index, name, filename: prefix + filename(name) + '.studio3.json', bytes: 0 };
    try {
      if (!name.trim() || name.length > 64 || /[\p{Cc}\p{Cf}]/u.test(name))
        throw Error('Använd 1–64 tecken utan styrtecken.');
      let replacement: Layer;
      if (layer.letterDesign) {
        const saved = layer.letterDesign;
        const word = sportExtra(saved) === undefined ? name : sportWord(name);
        const design = {
          ...saved, word, layout: 'word' as const,
          pairs: saved.word === word ? saved.pairs : [],
          widthOverride: saved.seam ? saved.widthOverride : layer.width,
        };
        const page = { ...original, garment: { ...original.garment, side: layer.side } };
        const letters = await planLetters(design);
        if (saved.seam && letters.kind === 'cards') {
          const raw = layer.dots!;
          const scale = centreScale(layer.width, dotBounds(raw).w, raw.reduce((d,p) => Math.max(d,p.d),0));
          const review = seamProposal({
            p: page, id: layer.id, design, parts: letters.parts, dots: letters.dots,
          }, saved.seam, { x: layer.x, y: layer.y }, undefined, scale);
          if (review.blocked) throw Error(review.blocked);
          replacement = review.p.layers.find(l => l.id === layer.id)!;
        } else {
          const next = await placeLetters(page, layer.id, design, letters);
          replacement = next.project.layers.find(l => l.id === layer.id)!;
        }
      } else {
        const tracking = isArabic(name) ? undefined : layer.tracking;
        const generated = layer.textPath || tracking !== undefined
          ? await makeText(name, layer.width, layer.font, layer.textPath ? 0 : layer.curve, layer.ss, layer.textPath, tracking)
          : await makeText(name, layer.width, layer.font, layer.curve, layer.ss);
        signal.throwIfAborted();
        // Carry the resolved layout into each copy, including script-specific
        // substitutions. The template still owns the placement and material.
        const text = generated.text ?? name;
        replacement = {
          ...layer, name: text, text, font: generated.font ?? layer.font,
          tracking: generated.tracking, rings: generated.rings,
        };
      }
      signal.throwIfAborted();
      const variant: Project = {
        ...original,
        name: (name + ' · ' + original.name).slice(0, 72),
        layers: original.layers.map(l => l === layer ? replacement : l),
      };
      const json = JSON.stringify(variant);
      parseProject(json);
      const plan = productionPlan(variant);
      if (plan.errors.length) throw Error(plan.errors.join(' '));
      row.bytes = new TextEncoder().encode(json).length;
      if (row.bytes > 25_000_000) throw Error('Projektfilen är för stor. Prova ett mindre plaggfoto.');
      row.project = variant;
      row.sheets = plan.sheets.length;
      row.stones = plan.stock.reduce((sum, line) => sum + line.count, 0);
    } catch (error) {
      signal.throwIfAborted();
      row.error = error instanceof Error ? error.message : 'Kunde inte skapa texten.';
    }
    results.push(row);
    progress?.(row);
    if (index + 1 < names.length) await new Promise(resolve => setTimeout(resolve, 0));
  }
  signal.throwIfAborted();
  return results;
}

// Keep the photo and other layers shared in memory. Serialise just the
// selected part when the operator actually requests a download.
export function batchParts(rows: Variant[]) {
  const parts: Variant[][] = [];
  let bytes = 0;
  for (const row of rows) {
    if (row.error || !row.project) continue;
    if (!parts.length || bytes + row.bytes > partLimit) {
      parts.push([]);
      bytes = 0;
    }
    parts[parts.length - 1].push(row);
    bytes += row.bytes;
  }
  return parts;
}

export function nameArchive(part: Variant[]) {
  if (!part.length || part.length > 25 || part.reduce((sum, row) => sum + row.bytes, 0) > partLimit)
    throw Error('Välj en giltig del av namnlistan.');
  return archive(part.map(row => {
    if (row.error || !row.project) throw Error('Kontrollera varje namn innan projekten hämtas.');
    return { name: row.filename, data: JSON.stringify(row.project) };
  }));
}
