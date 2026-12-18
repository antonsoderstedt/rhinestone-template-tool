import type { Job } from './bank';
import { readFileSync } from 'node:fs';
import { sha } from './protocol';

const ink = '#19394c', red = '#b13662', gold = '#c87b1d', jade = '#097767';
const stroke = (d: string, w = 3.6, c = ink) => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
const fill = (d: string, c = ink) => `<path fill="${c}" fill-rule="evenodd" d="${d}"/>`;
const dot = (x: number, y: number, r: number, c = ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const ring = (r: number, w = 3, c = ink) => `<circle cx="90" cy="90" r="${r}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const seq = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('');
const rotate = (n: number, s: string) => seq(n, i => `<g transform="rotate(${i * 360 / n} 90 90)">${s}</g>`);
const mirror = (s: string) => s + '<g transform="translate(180 0) scale(-1 1)">' + s + '</g>';
function braid(n: number, k: number, r: number, a: number, w: number, c = ink) {
  return stroke('M' + seq(480, i => {
    const t = i * Math.PI / 240;
    return [(90 + (r + a * Math.cos(k * t)) * Math.cos(n * t)).toFixed(3), (90 + (r + a * Math.cos(k * t)) * Math.sin(n * t)).toFixed(3)].join(' ') + ' ';
  }) + 'Z', w, c);
}
export function bankI() {
  const jobs: Job[] = [];
  const group = ['Rosetter och spets', 'Vingar och figurer', 'Bandana och ornament', 'Knutar och korsningar', 'Färgmöten'];
  function add(name: string, body: string, width: number) {
    const g = Math.floor(jobs.length / 4), n = jobs.length % 4 + 1;
    jobs.push({
      id: 'I' + (g + 1) + '0' + n, group: group[g]!, name, width, physical: n === 3,
      source: '<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>'
    });
  }
  add('Lotusrosett', ring(14, 5) + ring(79) + rotate(10, stroke('M90 73Q62 44 90 15Q118 44 90 73Z') + dot(90, 31, 3) + stroke('M90 41V59', 3)), 186);
  add('Spetshjul', ring(32) + ring(69, 5) + rotate(16, stroke('M90 57Q63 37 90 15Q117 37 90 57', 3) + dot(90, 13, 2.4)) + braid(2, 7, 18, 8, 3), 176);
  add('Domkyrkofönster', ring(78, 6) + ring(22) + rotate(8, stroke('M90 69C56 50 68 18 90 18C112 18 124 50 90 69ZM90 18V50M77 39H103', 4) + dot(90, 56, 2.7)) + rotate(6, stroke('M90 90Q76 74 90 72Q104 74 90 90', 2.8)), 198);
  add('Stjärnkompass', ring(64) + ring(33) + rotate(12, fill('M90 5L102 52L90 76L78 52Z M90 25L94 51L90 59L86 51Z') + dot(106, 29, 2.8)) + dot(90, 90, 8), 188);

  add('Nattfjäril', mirror(stroke('M87 72C20 -14 -31 63 58 92C-2 137 70 183 87 101M87 92H58Q38 44 16 48M84 83Q44 80 37 44M82 100Q49 112 56 142', 4) + dot(53, 61, 6) + dot(65, 121, 5) + stroke('M90 60Q50 12 70 12Q78 12 74 23', 3)) + stroke('M90 59V135', 9), 175);
  add('Uggla', mirror(stroke('M90 32L19 12Q37 33 23 62Q3 150 90 164M27 81Q58 105 90 81M38 104Q52 127 73 133M38 88Q27 143 90 154', 5) + dot(59, 60, 10) + stroke('M86 56C83 26 33 23 33 60C33 93 86 96 86 56Z', 4)) + fill('M78 80L90 102L102 80Z') + seq(3, i => stroke('M68 ' + (101 + i * 12) + 'q11 15 22 0q11 15 22 0', 3)), 163);
  add('Trollslända', mirror(stroke('M88 61Q26 -7 8 41Q6 68 88 71C-16 101 -6 157 88 84M87 67L25 39M73 56L47 53M44 48L43 32M82 79L27 114M51 99L46 113M52 99L35 97', 3.3) + dot(21, 46, 3) + dot(25, 106, 2.5) + stroke('M90 39Q75 8 67 19', 3)) + dot(90, 41, 9) + stroke('M90 53V97', 9) + seq(7, i => dot(90, 103 + 9 * i, 4 - i * .25)), 205);
  add('Rävmask', mirror(stroke('M90 158Q76 133 14 114L26 70L14 12L71 47L90 44M26 70L56 60L34 36L38 53M14 114L57 106L90 158M57 106L53 79L90 104M71 47L90 104', 4) + fill('M33 76Q62 65 79 99Q50 102 33 76Z M51 83L66 91L57 83Z') + stroke('M32 113L64 122M43 129L64 131', 3)) + fill('M76 137H104L90 156Z'), 182);

  const drop = stroke('M129 11C46 6 -4 73 24 126C61 195 151 127 102 77Q76 40 129 11Z', 5) + stroke('M90 42C16 39 15 129 66 129C112 129 93 72 66 73C36 74 45 113 64 107Q78 103 67 93', 3.4);
  add('Persisk droppe', drop + seq(12, i => dot(70 + 53 * Math.cos(i * .24), 101 + 53 * Math.sin(i * .24), 2.6)) + stroke('M106 68Q134 95 158 65Q121 44 106 68ZM119 91Q173 74 158 115Q139 122 119 91Z', 3.8), 175);
  add('Guldsmedsbård', seq(4, i => `<g transform="translate(${52 * i} 0)">` + stroke('M0 40Q26 -8 52 40Q26 88 0 40M0 40Q26 8 52 40Q26 72 0 40', 3.4) + dot(26, 40, 6) + dot(26, 8, 2.8) + dot(26, 72, 2.8) + '</g>') + stroke('M0 0H208M0 80H208', 4), 225);
  add('Bandanahörn', stroke('M8 172V8H172M16 172V16H172', 4) + seq(7, i => dot(28 + i * 20, 27, 3) + dot(27, 48 + i * 19, 3)) + '<g transform="translate(31 28) scale(.83)">' + drop + '</g>' + stroke('M123 96Q127 42 160 55Q183 94 123 96Q172 97 158 136Q125 140 123 96Z', 4), 192);
  add('Blommande ranka', mirror(stroke('M90 160C20 120 94 84 46 64C13 50 5 88 31 94Q54 93 39 79M64 94Q2 120 26 147Q65 147 64 94M90 92Q77 39 28 24Q7 60 59 64', 4) + stroke('M30 140L59 105M39 36L66 57', 3) + dot(47, 113, 3)) + stroke('M90 91Q45 50 90 7Q135 50 90 91Z', 5) + dot(90, 48, 9), 180);

  add('Treklöverknut', braid(2, 3, 53, 25, 8) + ring(15, 4) + rotate(3, dot(90, 33, 3)), 181);
  add('Silkesfläta', braid(3, 8, 52, 22, 4) + ring(22) + ring(81), 193);
  add('Keltiskt sigill', rotate(4, stroke('M90 128C22 123 17 10 90 10C163 10 158 123 90 128Z', 6)) + ring(19, 4) + dot(90, 90, 5), 187);
  add('Olympiaros', braid(3, 5, 50, 27, 6.6) + rotate(5, stroke('M90 90Q68 57 90 52Q112 57 90 90Z', 3.5)), 176);

  add('Solmedaljong', dot(90, 90, 63, jade) + rotate(9, fill('M90 6L108 65L90 91L72 65Z', gold)) + dot(90, 90, 36, red) + ring(21, 6, gold) + dot(90, 90, 10, jade), 184);
  add('Satinband', seq(3, i => stroke('M9 ' + (35 + 37 * i) + 'C65 ' + (-50 + 90 * i) + ' 105 ' + (170 - i * 97) + ' 181 ' + (36 + i * 36), 12, [red, jade, gold][i])) + seq(6, i => dot(19 + i * 29, 141, 5, ink)), 207);
  add('Brosch med blad', rotate(6, fill('M90 90C23 48 82 20 90 6C98 20 157 48 90 90Z', jade) + stroke('M90 74V26M90 56L76 45M90 65L107 48', 5, gold)) + dot(90, 90, 31, red) + ring(22, 5, gold) + dot(90, 90, 11, ink), 179);
  add('Fönsterglas', ring(75, 9, jade) + rotate(8, fill('M90 90L61 21Q90 2 119 21Z', red) + fill('M90 90L73 29L90 19L107 29Z', gold)) + ring(52, 5, ink) + dot(90, 90, 26, jade) + rotate(6, dot(90, 74, 5, gold)), 192);
  return jobs;
}
export function manifestI() {
  const jobs = bankI();
  const doc = JSON.stringify({
    version: 'I1', base: 'a881cef', tieBelowPoints: 1, profile: 'magic-flock-cricut-maker', pair: ['SS6', 'SS10'],
    jobs: jobs.map(({ source, ...rest }, i) => ({ ...rest, split: i % 4 < 2 ? 'dev' : 'test', sha: sha(source) }))
  }, null, 2) + '\n';
  return { jobs, doc, digest: sha(doc) };
}
export function lockedI() {
  const bank = manifestI();
  if (readFileSync('scripts/evaluation/frozenI.json', 'utf8') !== bank.doc) throw Error('Stage I bank changed');
  return bank;
}
