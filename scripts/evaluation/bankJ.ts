import { readFileSync } from 'node:fs';
import { lockedI } from './bankI';
import { sha } from './protocol';

export function manifestJ() {
  const previous = lockedI();
  const jobs = previous.jobs.slice();
  const path = (d: string, w = 3.6, c = '#173649') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const dot = (x: number, y: number, r: number, c = '#173649') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
  const repeat = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const mirror = (s: string) => s + '<g transform="translate(180 0) scale(-1 1)">' + s + '</g>';
  function add(group: string, name: string, width: number, body: string) {
    const n = jobs.length - 19;
    jobs.push({ id: 'J10' + n, group, name, width, physical: n % 2 === 1, source: '<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>' });
  }
  const red = '#bb3659', gold = '#c47c26', teal = '#087d75';
  add('Korsningar', 'Snörliv', 170, repeat(4, i => path('M10 ' + (10 + i * 34) + 'L164 ' + (44 + i * 34)) + path('M10 ' + (44 + i * 34) + 'L164 ' + (10 + i * 34))) + path('M10 10V146M164 10V146'));
  add('Korsningar', 'Flätat hjärta', 182, path('M90 154C-70 46 63 -48 90 62C117 -48 250 46 90 154Z') + path('M31 38L137 108M149 38L43 108M50 28L130 122M130 28L50 122', 3.3));
  add('Spegling', 'Tvillingvingar', 201, mirror(path('M85 62C53 -12 7 -3 8 22Q9 64 66 81C19 83 11 133 40 136Q71 138 85 88Z', 6) + path('M20 24Q49 34 71 69M39 119Q44 99 68 94', 4) + dot(42, 56, 4)) + path('M90 38V121', 5));
  add('Spegling', 'Lövkrans', 186, repeat(8, i => `<g transform="rotate(${i * 45} 90 90)">` + path('M90 52Q55 33 90 6Q125 33 90 52Z', 5) + path('M90 17V42', 4) + '</g>') + dot(90, 90, 25));
  add('Färggränser', 'Färgad fläta', 186, repeat(5, i => path('M8 ' + (16 + i * 20) + 'C53 ' + (-30 + i * 20) + ' 129 ' + (62 + i * 20) + ' 172 ' + (16 + i * 20), 19, i % 2 ? teal : red)) + path('M23 6L153 110M23 110L153 6', 8, gold));
  add('Färggränser', 'Kalejdoskop', 190, dot(90, 90, 85, teal) + repeat(10, i => `<g transform="rotate(${i * 36} 90 90)">` + path('M90 88L72 23L90 10L108 23Z', 7, red) + dot(90, 32, 8, gold) + '</g>') + dot(90, 90, 27, gold));
  add('Små detaljer', 'Pärlstråk', 165, path('M5 46Q37 -6 83 45Q127 96 161 44', 8) + repeat(15, i => dot(10 + i * 10, 10 + i * 4, i % 3 === 0 ? .85 : 1.9, red)) + repeat(9, i => dot(15 + i * 16, 94, 2.4, gold)));
  add('Små detaljer', 'Norrsken', 193, repeat(5, i => path('M8 ' + (34 + i * 12) + 'Q55 ' + (i * 9) + ' 90 ' + (37 + i * 12) + 'T172 ' + (35 + i * 12), 5, i % 2 ? teal : gold)) + repeat(17, i => dot(8 + i * 10, 98 + 7 * Math.sin(i), .6 + i % 4 * .53, red)) + dot(135, 15, 12, red));
  const doc = JSON.stringify({ version: 'J1', base: '07a3436', previous: previous.digest, additional: jobs.slice(20).map(({ source, ...rest }) => ({ ...rest, sha: sha(source) })) }, null, 2) + '\n';
  return { jobs, digest: sha(doc), doc };
}
export function lockedJ() {
  const bank = manifestJ();
  if (bank.doc !== readFileSync('scripts/evaluation/frozenJ.json', 'utf8')) throw Error('Stage J bank changed');
  return bank;
}
