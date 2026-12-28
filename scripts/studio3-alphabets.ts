// Run after the project and geometry tests. Keep generated cut files outside Git.
import { writeFileSync } from 'node:fs';
import { strToU8, zipSync, unzipSync } from 'fflate';
import { kitFiles, readKit } from '../app/studio3/alphabets/kit';
import {
  originalFaces,
  originalSizes,
  kitCharacters,
  kitSeries,
  daggSeries,
  type DaggSeries,
  faceMetrics,
} from '../src/lib/rhinestone-engine/studio3/originals';

const output = process.argv[2];
if (!output?.endsWith('.zip')) throw Error('Ange sökvägen till en ZIP-fil.');
const files: Record<string, Uint8Array> = {};
const report = [
  'Familj;Stil;Storlek;Hål (mm);Höjd H (mm);Kort;Ark;Hål totalt;Digital kontroll;Provskärning;Borstning;Lyft',
];
function sv(value: number) {
  return value.toLocaleString('sv-SE', { maximumFractionDigits: 3 });
}
const options = process.argv.slice(3);
const extras = options.includes('--extra');
const large = options.includes('--large');
if (options.some((v) => !['--large', '--extra'].includes(v)))
  throw Error('Använd --extra för fler språk i Dagg och --large för den stora höjden.');
const packs: { face: (typeof originalFaces)[number]; series?: DaggSeries }[] = [];
for (const face of originalFaces) {
  if (!extras) packs.push({ face });
  else if (face.id === 'original:line') for (const item of daggSeries) packs.push({ face, series: item.id });
}
if (!packs.length) throw Error('Inga alfabet att exportera.');
for (const { face: f, series } of packs)
  for (const size of originalSizes) {
    const { label, groups } = kitSeries(f.id, series);
    const title = label ? f.label + '-' + label : f.label;
    const entries = kitFiles(f.id, size, undefined, 1, series, large);
    const { d, capHeight } = faceMetrics(f.id, size);
    let cards = 0,
      stones = 0,
      sheets = 0;
    for (const { name, data } of entries) {
      const path = title + '/' + size + '/' + name;
      if (files[path]) throw Error('Dubblerat filnamn i ' + path);
      files[path] = strToU8(data);
      if (name === 'alfabet.studio3.json') readKit(data);
      if (!name.endsWith('.svg')) continue;
      const holes = Array.from(data.matchAll(/<circle cx="[^"]+" cy="[^"]+" r="([^"]+)"/gu));
      if (!holes.length || !holes.every((h) => Number(h[1]) * 2 === d))
        throw Error('Kontrollera hålen i ' + path);
      cards += (data.match(/<rect /gu) ?? []).length;
      stones += holes.length;
      sheets++;
    }
    if (cards !== groups.join('').length) throw Error('Fel antal kort för ' + title + ' ' + size);
    report.push(
      [
        title,
        f.style,
        size,
        sv(d),
        sv(large ? 2 * capHeight - d : capHeight),
        cards,
        sheets,
        stones,
        'SVG kontrollerad',
        'Återstår',
        'Återstår',
        'Återstår',
      ].join(';'),
    );
  }
files['Provprotokoll.csv'] = strToU8('\uFEFF' + report.join('\r\n') + '\r\n');
files['START.txt'] = strToU8(
  [
    'Rhinestone Studio 3 · Schabloner · ' + (large ? 'Stor' : 'Normal'),
    '',
    'Välj en familj och sedan den stenstorlek du tänker använda. Läs LAS-MIG i den mappen.',
    ...(extras
      ? [
          'Korten passar ihop med Dagg i samma storlek och med samma inställningar. Lägg nederkanterna i linje.',
          'Använd Daggs grundpaket för siffror, symboler och svenska bokstäver.',
        ]
      : [
          'Varje alfabet innehåller ' +
            kitCharacters.length +
            ' kort, ett per tecken. Bygg ordet genom att lägga nederkanterna i linje.',
          'För sammanhängande skrift, öppna Text → Strasstypsnitt i studion och välj Svala och Helt ord.',
        ]),
    'Öppna alfabet.studio3.json via Text → Strasstypsnitt → Öppna alfabetspaket för att redigera måtten.',
    'Provprotokoll.csv har en rad per familj och storlek. Fyll i de tre sista kolumnerna när du provat materialet.',
    'Kontrollera särskilt SS8 och SS12. SS12 har ett preliminärt hålmått.',
    '',
    ...(extras
      ? daggSeries.map((s) => 'Dagg · ' + s.label + ' · ' + s.groups.join('').length + ' kort')
      : originalFaces.map((f) => f.label + ' · ' + f.style)),
  ].join('\n') + '\n',
);
const bytes = zipSync(files, { level: 6, mtime: new Date(2026, 0, 1) });
const unpacked = unzipSync(bytes);
for (const [name, data] of Object.entries(files))
  if (!Buffer.from(data).equals(unpacked[name])) throw Error('Läsfel i ' + name);
writeFileSync(output, bytes);
console.log(report.join('\n'));
console.log(output, Object.keys(files).length, 'filer', bytes.length, 'byte');
