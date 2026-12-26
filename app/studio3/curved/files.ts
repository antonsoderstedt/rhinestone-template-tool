import { beads, flatPattern, type PaperPattern } from '@/src/lib/rhinestone-engine/studio3/curved';
import { exportSheets } from '../../../studio2/studio3Cut';
import type { FileEntry } from '../export';

const mm = (v: number) => Math.round(v * 100) / 100;
const path = (points: { x: number; y: number }[]) =>
  'M' + points.map((q) => mm(q.x) + ' ' + mm(q.y)).join('L') + 'Z';
const header = (w: number, h: number, label: string, content: string) => {
  const width = Math.max(124, w + 24),
    height = h + 46;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
    width +
    'mm" height="' +
    height +
    'mm" viewBox="0 0 ' +
    width +
    ' ' +
    height +
    '"><g font-family="sans-serif" font-size="3.3" fill="#171b2e"><text x="6" y="7">MONTAGE · EJ SKÄRFIL · 100 %</text><text x="6" y="13">' +
    label +
    '</text><g transform="translate(12 21)">' +
    content +
    '</g><path d="M8 ' +
    (height - 10) +
    'v4m0 -2h50m0 -2v4" stroke="#171b2e" stroke-width=".25" fill="none"/><text x="61" y="' +
    (height - 7) +
    '">50 mm · kontrollera skalan</text></g></svg>'
  );
};
export function tileShape(mode: PaperPattern['mode'], p: number) {
  const m = p / 2;
  if (mode === 'mirror') return 'M0 ' + m + 'L' + m + ' 0L' + p + ' ' + m + 'L' + m + ' ' + p + 'Z';
  if (mode === 'scale') return 'M0 0H' + p + 'V' + m + 'Q' + m + ' ' + p * 1.6 + ' 0 ' + m + 'Z';
  return 'M0 0H' + p + 'V' + p + 'H0Z';
}
export function patternFiles(p: PaperPattern, trial = true): FileEntry[] {
  if (p.mode !== 'heel' && p.mode !== 'brim') {
    const { w, h, tiles, counts } = beads(p);
    const label =
      (p.mode === 'beads' ? 'Pärlor' : p.mode === 'mirror' ? 'Spegelbitar' : 'Fjäll') +
      ' · ' +
      p.pitch +
      ' mm · ' +
      counts.map((n, i) => 'ABCD'[i] + ' × ' + n).join(' · ');
    const content = tiles
      .filter((v) => v.i >= 0)
      .map(
        (v) =>
          '<g transform="translate(' +
          v.x +
          ' ' +
          v.y +
          ')"><path d="' +
          tileShape(p.mode, p.pitch) +
          '" stroke="#202638" stroke-width=".14" fill="' +
          p.colors[v.i] +
          '"/><text text-anchor="middle" font-size="' +
          p.pitch * 0.42 +
          '" x="' +
          p.pitch / 2 +
          '" y="' +
          p.pitch * 0.61 +
          '" fill="white" stroke="black" stroke-width=".08">' +
          v.v +
          '</text></g>',
      )
      .join('');
    return [
      { name: 'Montering/fargnyckel.svg', data: header(w, h, label, content) },
      {
        name: 'Montering/antal.txt',
        data:
          label +
          '\n' +
          p.colors.map((color, i) => 'ABCD'[i] + ' · ' + color + ' · ' + counts[i]).join('\n') +
          '\nRutnätet visar placering. Prova fäste och överlapp på en fysisk provbit.',
      },
    ];
  }
  const q = flatPattern(p);
  const files: FileEntry[] = [];
  for (let i = 1; i <= p.parts; i++) {
    const name = 'del-' + i;
    const next = i === p.parts ? (q.band ? 1 : 'fri kant') : i + 1;
    const label =
      (q.band ? 'Brätte' : 'Häl') +
      ' · ' +
      i +
      ' → ' +
      next +
      ' · ' +
      p.ss +
      ' · ' +
      q.centres.length +
      ' platser';
    const map =
      '<path d="' +
      path(q.ring) +
      '" stroke="#212640" stroke-width=".25" fill="none"/>' +
      q.joints
        .map(
          (pt, index) =>
            '<g transform="translate(' +
            pt.x +
            ' ' +
            pt.y +
            ')"><path stroke="#c4367a" stroke-width=".4" d="M-3 0H3M0 -3V3"/><text text-anchor="middle" y="-4">' +
            (index ? (typeof next === 'number' ? next : '–') : i) +
            '</text></g>',
        )
        .join('') +
      '<path d="' +
      q.centres.map((d) => 'M' + mm(d.x) + ' ' + mm(d.y) + 'h.001').join('') +
      '" stroke="#565d77" fill="none" stroke-linecap="round" stroke-width="1.3"/>';
    files.push({ name: 'Montering/' + name + '.svg', data: header(q.w, q.h, label, map) });
    if (trial) {
      const result = exportSheets(
        q.centres.map((v, j) => ({ ...v, id: 'd' + i + '-' + j, color: '#ffffff' })),
        { height: 590, pad: 5 },
      );
      if (result.errors.length || !result.files.length)
        throw Error(result.errors.join(' ') || 'För få stenar för provfil.');
      for (const f of result.files) files.push({ name: 'Prov/' + name + '/' + f.name, data: f.svg });
    }
  }
  files.push({
    name: 'LAS-MIG.txt',
    data: [
      'Montering innehåller pappersmallar. Skriv ut i 100 % och mät kontrollstrecket.',
      'Passa ihop lika numrerade märken på papper och kontrollera alla kanter på underlaget före skärning.',
      q.band
        ? 'Band ' + q.band + ' mm med ' + p.overlap + ' mm överlapp. Sista delen möter första.'
        : 'Lämna ' +
          p.opening +
          ' mm fritt vid snörningen. Övre och nedre mått är uppskattade plana längder.',
      'Per del · övre ' + mm(q.hi) + ' mm · nedre ' + mm(q.lo) + ' mm · frizon ' + p.margin + ' mm.',
      trial
        ? 'Prov innehåller enbart runda hål. Kontrollera hålmått och material separat.'
        : 'Endast pappersmallar.',
    ].join('\n'),
  });
  return files;
}
