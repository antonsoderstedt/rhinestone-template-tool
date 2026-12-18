import { lockedJ } from './bankJ';
import { sha } from './protocol';
import { readFileSync } from 'node:fs';

export function manifestK() {
  const previous = lockedJ();
  const jobs = previous.jobs.slice();
  const fill = (d: string, c = '#173649') => `<path fill="${c}" fill-rule="evenodd" d="${d}"/>`;
  const line = (d: string, w: number, c = '#173649') => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
  function add(name: string, width: number, body: string) {
    const n = jobs.length - 27;
    jobs.push({ id: 'K10' + n, group: 'Form och fyllning', name, width, physical: n === 1 || n === 4, source: '<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>' });
  }
  add('Emaljhjärta', 151, fill('M78 132C70 122 6 80 6 44C6 3 55 -5 78 28C101 -5 150 3 150 44C150 80 86 122 78 132Z M78 96Q38 66 40 49Q49 29 78 60Q107 29 116 49Q118 66 78 96Z'));
  add('Solitärkrona', 175, fill('M18 96L3 25L50 57L84 6L118 57L165 25L150 96Z M84 45L70 68L84 82L98 68Z') + line('M23 108H145', 9, '#b64763'));
  add('Bokstav B', 108, fill('M8 5H62C112 5 113 55 88 67C123 80 111 139 65 139H8Z M38 29V57H57C78 57 78 29 57 29Z M38 81V114H61C85 114 85 81 61 81Z'));
  add('Sidenvåg', 204, line('M8 93C38 -12 95 -4 96 53C97 108 149 126 197 16', 16));
  add('Ormbunke', 168, line('M13 152C97 122 19 24 156 8', 6) + fill('M62 65Q-2 65 8 13Q53 16 62 65Z M70 76Q125 25 152 67Q114 101 70 76Z M48 125Q5 117 6 76Q35 72 48 125Z M61 118Q137 77 142 122Q96 156 61 118Z', '#08776b'));
  add('Ring med stjärna', 153, fill('M8 76A68 68 0 1 1 144 76A68 68 0 1 1 8 76Z M36 76A40 40 0 1 0 116 76A40 40 0 1 0 36 76Z') + fill('M76 45L85 65L107 67L90 82L95 105L76 93L57 105L62 82L45 67L67 65Z', '#ba5365'));
  const doc = JSON.stringify({ version: 'K1', base: 'ce6c7c8', previous: previous.digest, additional: jobs.slice(28).map(({ source, ...rest }) => ({ ...rest, sha: sha(source) })) }, null, 2) + '\n';
  return { jobs, digest: sha(doc), doc };
}
export function lockedK() {
  const bank = manifestK();
  if (bank.doc !== readFileSync('scripts/evaluation/frozenK.json', 'utf8')) throw Error('Stage K bank changed');
  return bank;
}
