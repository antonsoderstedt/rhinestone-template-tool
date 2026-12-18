import { createZip, type ZipEntry } from '@/src/lib/rhinestone-engine/export/zipStore';
import { manifest, proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
import { autoProject, type AutoProject } from '@/src/lib/rhinestone-engine/project/autoProject';
import type { Stone } from '@/src/lib/rhinestone-engine/types/index';
import { spec } from '@/src/lib/rhinestone-engine/artwork/sizeQuality';
import { rules } from './protocol';
import type { Row } from './run';

export function card() {
  const stones: Stone[] = [];
  for (const stoneSize of ['SS6', 'SS10'] as const) {
    const left = stoneSize === 'SS6', offset = left ? 0 : 96;
    const { holeDiameterMm } = spec(stoneSize, rules.profile);
    const step = holeDiameterMm + .57;
    function place(x: number, y: number) {
      stones.push({ stoneSize, holeDiameterMm, id: 't' + stones.length, center: { x, y }, metadata: { stoneColour: left ? '#19394c' : '#aa4154' } });
    }
    for (let i = 0; i < 20; i++)place(offset + 5 + i * 4.4, 5);
    for (let i = 0; i < 56; i++)place(offset + 5 + (i % 8) * step, 14 + Math.floor(i / 8) * step);
    for (let i = 0; i < 20; i++)place(offset + 54 + 14 * Math.cos(i * Math.PI / 10), 26 + 14 * Math.sin(i * Math.PI / 10));
    for (let i = -6; i <= 6; i++)place(offset + 82 + i * 2, 39 - Math.abs(i) * 3.8);
    for (let i = 0; i < 11; i++)place(5 + i * 16 + (left ? 0 : 4.5), 50);
  }
  return autoProject({ name: 'P06', source: '', width: 190, profile: rules.profile, pair: ['SS6', 'SS10'], mode: 'both' }, stones, 'P06');
}
export function kit(rows: Row[]) {
  const entries: ZipEntry[] = [];
  const put = (name: string, text: string) => entries.push({ name, data: new TextEncoder().encode(text) });
  function pack(dir: string, p: AutoProject) {
    const result = proof(p);
    verifyProof(p, result);
    for (const f of result.files) put(dir + '/' + f.name, f.svg);
    put(dir + '/manifest.json', manifest(p, result));
    return result.files.map(f => [dir, f.name, f.width, f.height, f.originX, f.originY, f.ids.length].join('\t'));
  }
  const table = ['Kort\tFil\tBredd mm\tHöjd mm\tX mm\tY mm\tHål'];
  for (let i = 1; i <= 3; i++)table.push(...pack('P06-' + i, card()));
  const status = rows.filter(r => r.physical).map(r => {
    if (r.auto.files && r.auto.project) { table.push(...pack(r.id, r.auto.project)); return r.id + ' ' + r.name + ' · PROV'; }
    return r.id + ' ' + r.name + ' · STOPP, ingen skärfil';
  });
  put('matt.tsv', table.join('\n'));
  put('LAS-MIG.txt', `PROV • Magic Flock / Cricut Maker • SS6 och SS10 • ej kalibrerad
Använd provmaterial. Kontrollera alltid måtten före skärning.
Varje P06-kort har 240 hål. En rak rad, tät yta, ring, spets och
par för passning. SS6 till vänster och SS10 till höger. De elva
paren längst ned ska ha 4,5 mm mellan centrum längs samma linje.

1. Öppna matt.tsv. Importera varje SVG separat i mm, utan spegling.
Kontrollera bredd och höjd. Filens rityta har 1 mm marginal runt hålen.
Om importen beskär till yttersta hålkant är motivets bredd och höjd
2 mm mindre än tabellens mått. Avbryt vid oklar skala.
2. Placera efter gemensam origo uppe till vänster, X åt höger och Y nedåt.
X och Y gäller hela ritytan. Lägg till 1 mm på båda vid beskärning.
Kontrollera placeringen på nytt efter import och mät efter skärning.
3. Kör tre separata prov med samma inställningar, 120 hål per storlek.
Notera maskin, materialparti, blad, tryck, verklig stendiameter, mått,
avvikelser och passning. Borsta varje storlek i 30 s. Minst 118 rättvända
av 120 och minst 99 % upptagna av rättvända. Inga skadade bryggor.
Vid underkänt resultat, avbryt och utred innan du går vidare.
4. ${status.length === 12 ? 'De tolv' : 'De ' + status.length} förvalda jobben nedan får inte ersättas av lättare exempel.
Prova bara filer som klarat kontrollen. Registrera alla utfall.
`+ status.join('\n'));
  return createZip(entries);
}
