// Optional local-only silhouette study. Input is the packed library index.
// Never copy the index, reconstructed shapes or point lists into the repository.
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
type Entry = [string, string, string[], number, ...unknown[]];
const rows: Entry[] = JSON.parse(readFileSync(process.argv[2]!, 'utf8'))[0];
const inputs: [string, Entry | undefined][] = [];
for (const [name, suffix] of [['Hjärta', 'HEART-LINE-DRAW-SVG.svg'], ['Drömfångare', 'dream-catcher-SVG.svg'], ['Hund', 'DOG-svg.svg'], ['Kanin', 'bunny-wine-BLACK.svg'], ['Djur 2', '2-CUTE-ANIMALS.svg'], ['Djur 6', '6-CUTE-ANIMALS.svg']] as const) {
  inputs.push([name, rows.find(r => r[1] === 'SVG' && r[2][0]!.endsWith(suffix))])
}
for (const [name, f] of [['Atletico', 'RS02-AW-Atletico'], ['Blessed', 'Blessed Rhinestones Script'], ['Bride', 'Rhinestone Bride Cursiva']] as const) for (const c of ['A', 'S']) {
  inputs.push([name + ' ' + c, rows.find(r => r[1] === 'TTF' && r[2][0]!.includes(f + ' / TTF / ' + c + '  '))])
}
(async () => {
  const jobs = [];
  for (const [name, t] of inputs) {
    if (!t || typeof t[12] !== 'string') throw Error('Missing local reference ' + name);
    const b = Buffer.from(t[12], 'base64'), p: [number, number][] = Array.from({ length: t[3] }, (_, i) => [b.readUInt16LE(i * 8), b.readUInt16LE(i * 8 + 2)]);
    const steps = p.map(([x, y], i) => Math.min(...p.map(([a, b], k) => i === k ? Infinity : Math.hypot(a - x, b - y)))).sort((a, b) => a - b);
    const scale = 3.65 / steps[Math.floor(p.length / 2)]!;
    const centres: [number, number][] = p.map(([x, y]) => [x * scale + 4, y * scale + 4]);
    const w = Math.ceil(Math.max(...centres.map(a => a[0])) + 4), h = Math.ceil(Math.max(...centres.map(a => a[1])) + 4);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w * 5 + '" height="' + h * 5 + '" viewBox="0 0 ' + w + ' ' + h + '">' + centres.map(([x, y]) => '<circle cx="' + x + '" cy="' + y + '" r="2.26"/>').join('') + '</svg>';
    const buf = await sharp(Buffer.from(svg)).flatten({ background: 'white' }).greyscale().blur(4).threshold(145).png().toBuffer();
    jobs.push({ id: 'R' + (101 + jobs.length), group: 'Bibliotek', name, width: w, source: 'data:image/png;base64,' + buf.toString('base64'), physical: false, centres });
    console.error(name, p.length, w, h)
  }
  console.log(JSON.stringify(jobs))
})();
