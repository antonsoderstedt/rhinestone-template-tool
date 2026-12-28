import { exportPageSvg, transformPoint, type PapercraftResult } from '@/src/lib/papercraft-engine';
import { getRecommendedHoleDiameter } from '@/src/lib/rhinestone-engine/profiles/materialProfiles';
import { pointInPolygon } from '@/src/lib/rhinestone-engine/fill/polygonFill';
import { segmentDistance } from '@/src/lib/rhinestone-engine/studio3/quality';
import { exportSheets } from '../../studio2/studio3Cut';
import { createZip, type ZipFile } from '../lib/zip';
import { buildPatternPdf, checkedPages, exportBaseName, type ExportFile } from './papercraftExport';

const square =
  '<svg xmlns="http://www.w3.org/2000/svg" width="120mm" height="120mm" viewBox="0 0 120 120"><rect x="10" y="10" width="100" height="100" fill="none" stroke="black" stroke-width="0.1"/></svg>';

// This paper placement trial is intentionally separate from the garment.
// Keep the physical page frame and leave tabs, cuts and folds unpierced.
export function buildPaperKit(run: PapercraftResult, name: string): ExportFile {
  const pages = checkedPages(run);
  const ss = 'SS6',
    d = getRecommendedHoleDiameter(ss);
  const parts = new Map(run.pattern.parts.map((part) => [part.id, part]));
  const files: ZipFile[] = [
    { name: 'kontroll-100mm.svg', data: square },
    { name: 'montering.pdf', data: buildPatternPdf(run) },
  ];
  const notes = [
    'Papper och strass · Passprov SS6',
    'Skriv ut i 100 %. Kontrollera att kvadraten mäter 100 mm i båda riktningar.',
    'Skär papper med skar.svg och biga med vik.svg. Behåll sidornas gemensamma mått och placering.',
    'Numrering och vikriktningar finns i montering.pdf. Passmallen används bara för att jämföra placeringen.',
    'Skär enbart filerna i flock på flockmaterial. Centrum mäts från sidans övre vänstra hörn i mm.',
    'Ett provhål per yta med plats. Ingen överföring av plagg, färger eller 3D-modell. Originalet är oförändrat.',
  ];
  let total = 0;
  for (const [index, page] of run.layout.pages.entries()) {
    const area = pages[index],
      root = 'sida-' + (index + 1) + '/';
    const cut = exportPageSvg({ ...area, folds: [], text: [] }, 'cricut');
    const score = exportPageSvg({ ...area, cut: [], text: [] }, 'cricut');
    files.push({ name: root + 'skar.svg', data: cut }, { name: root + 'vik.svg', data: score });
    const points: Parameters<typeof exportSheets>[0][number][] = [];
    let skipped = 0;
    for (const placement of page.placements) {
      const part = parts.get(placement.partId);
      if (!part) throw Error('Pappersdelen saknas.');
      for (const face of part.faces) {
        const ring = face.points.map((pt) => {
          const [x, y] = transformPoint(placement, pt);
          return { x, y: area.heightMm - y };
        });
        const mid = ring.reduce(
          (sum, p) => ({ x: sum.x + p.x / ring.length, y: sum.y + p.y / ring.length }),
          { x: 0, y: 0 },
        );
        if (
          !pointInPolygon(mid, ring) ||
          ring.some((pt, i) => segmentDistance(mid, pt, ring[(i + 1) % ring.length]) < d / 2 + 1)
        ) {
          skipped++;
          continue;
        }
        points.push({ ...mid, d, ss, id: 'p' + points.length, color: '#ecf3ff' });
      }
    }
    const dots = points
      .map((p) => '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + d / 2 + '" fill="#6145d5"/>')
      .join('');
    files.push({
      name: root + 'passmall-ej-skarfil.svg',
      data: exportPageSvg(area, 'print').replace('</svg>', dots + '</svg>'),
    });
    notes.push(
      'Sida ' + (index + 1) + ' · ' + points.length + ' provhål · ' + skipped + ' ytor utan fri mitt.',
    );
    if (!points.length) continue;
    const trial = exportSheets(points, { height: 290, pad: 5 });
    if (trial.errors.length || !trial.files.length)
      throw Error(trial.errors[0] || 'Inget verifierat flockark.');
    for (const file of trial.files) files.push({ name: root + 'flock/' + file.name, data: file.svg });
    total += points.length;
  }
  if (!total) throw Error('Inga pappersytor har plats för ett SS6-hål med 1 mm fri kant.');
  files.push({ name: 'LAS-MIG.txt', data: notes.join('\n') });
  return {
    fileName: exportBaseName(name) + '-passprov-SS6.zip',
    mime: 'application/zip',
    data: createZip(files),
  };
}
