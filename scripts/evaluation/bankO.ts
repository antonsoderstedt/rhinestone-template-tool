import { readFileSync } from 'node:fs';
import { lockedM } from './bankM';
import { sha } from './protocol';

export function manifestO() {
  const previous = lockedM(), jobs = previous.jobs.slice(), checks = { ...previous.checks };
  const dark = '#173649', red = '#b0315d', teal = '#007666';
  const line = (d: string, w: number, c = dark) => '<path fill="none" stroke="' + c + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round" d="' + d + '"/>';
  function add(name: string, width: number, body: string, gaps: [string, number, number][] = []) {
    const id = 'O10' + (jobs.length - 45);
    jobs.push({ id, group: 'Kurvor och tomrum', name, width, physical: false, source: '<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>' });
    checks[id] = gaps.map(([name, x, y]) => [name, x, y, 'clear']);
  }
  add('Dubbel våg', 188, line('M0 39C28 -35 57 -6 86 39S145 113 172 39', 16) + line('M0 80C28 6 57 35 86 80S145 154 172 80', 10, teal), [['Mellan banden', 86, 59]]);
  add('Spiral', 170, line('M80 79C102 56 119 100 90 112C53 130 21 81 49 47C88 1 159 32 156 95C152 167 57 197 8 130', 13), [['Innersta varvet', 85, 94]]);
  add('Grenverk', 178, line('M80 150C78 100 86 58 80 0M81 91Q26 86 0 29M82 61Q135 56 162 12', 15) + line('M37 20Q35 49 61 54M140 85Q111 86 104 115', 5, teal), [['Vänster kil', 64, 70], ['Höger kil', 112, 63]]);
  add('Oval ram', 168, '<path fill="' + dark + '" fill-rule="evenodd" d="M0 57A84 57 0 1 0 168 57A84 57 0 1 0 0 57Z M17 57A67 40 0 1 0 151 57A67 40 0 1 0 17 57Z"/>' + line('M51 58Q84 16 117 58Q84 99 51 58Z', 9, red), [['Öga', 84, 57], ['Luft ovanför', 84, 25]]);
  add('Skriftögla', 180, line('M0 109C31 109 88 64 91 23C94 -14 46 -7 45 45C44 99 94 141 168 79', 12), [['Ögla', 68, 35]]);
  add('Fjäderbågar', 185, line('M0 100C4 40 54 0 130 0', 19) + line('M24 111C34 54 86 23 155 23', 14, teal) + line('M52 119C66 75 110 49 171 49', 10, red), [['Övre kanal', 111, 13], ['Nedre kanal', 119, 39]]);
  const doc = JSON.stringify({ version: 'O1', base: '2932e01', previous: previous.digest, additional: jobs.slice(46).map(({ source, ...rest }) => ({ ...rest, sha: sha(source), gaps: checks[rest.id] })) }, null, 2) + '\n';
  return { jobs, digest: sha(doc), doc, checks };
}
export function lockedO() {
  const bank = manifestO();
  if (bank.doc !== readFileSync('scripts/evaluation/frozenO.json', 'utf8')) throw Error('Stage O bank changed');
  return bank;
}
