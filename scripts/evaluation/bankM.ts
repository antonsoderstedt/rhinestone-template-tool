import { readFileSync } from 'node:fs';
import { lockedL } from './bankL';
import { sha } from './protocol';

export function manifestM() {
  const previous = lockedL(), jobs = previous.jobs.slice(), checks = { ...previous.checks };
  const dark = '#19394c', teal = '#087568', red = '#bc385f';
  const ink = (path: string, c = dark) => `<path fill="${c}" fill-rule="evenodd" d="${path}"/>`;
  const line = (path: string, w: number, c = dark) => `<path fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" d="${path}"/>`;
  function add(name: string, width: number, body: string, gaps: [string, number, number][]) {
    const id = 'M10' + (jobs.length - 39);
    jobs.push({ id, group: 'Komposition', name, width, physical: id === 'M101' || id === 'M104', source: '<svg xmlns="http://www.w3.org/2000/svg">' + body + '</svg>' });
    checks[id] = gaps.map(([n, x, y]) => [n, x, y, 'clear']);
  }
  add('Fjäder', 164, ink('M0 113Q7 51 71 15L66 34L88 8L121 1L110 14L164 0Q153 57 115 73L96 71L103 80Q64 109 0 113Z M18 101Q70 46 145 13Q75 53 18 105Z') + line('M47 64L56 40M88 64L70 67M110 46L132 38', 3.3, teal),
    [['Spolen nedtill', 28, 93], ['Spolen mitt på', 77, 54]]);
  add('Lykta', 134, ink('M0 28L67 0L134 28L118 35L114 126H20L16 35Z M28 42H54V113H31Z M59 42H76V113H59Z M81 42H106L103 113H81Z') + line('M24 33H110', 4, red) + ink('M17 131H117L131 144H3Z', teal),
    [['Vänster ruta', 42, 73], ['Mittruta', 67, 77], ['Höger ruta', 94, 73], ['Sockel', 67, 128.5]]);
  add('Två löv', 170, ink('M0 0Q60 1 82 86Q12 79 0 0Z M15 14L72 74L39 35Z') + ink('M170 8Q104 8 87 90Q156 80 170 8Z M155 22L97 78L128 43Z', teal) + line('M83 94Q89 107 85 120', 5),
    [['Mellan bladen', 85, 82], ['Mellan stjälkarna', 85, 89]]);
  add('Art déco', 156, ink('M0 114V52L33 24V114Z M37 114V41L75 0V114Z M81 114V0L119 41V114Z M123 114V24L156 52V114Z') + line('M5 122H151', 5, red),
    [['Vänster spalt', 35, 72], ['Mittspalt', 78, 57], ['Höger spalt', 121, 72], ['Underkant', 78, 118]]);
  add('Havsbris', 184, ink('M0 57Q45 0 95 39T184 25L184 67Q135 117 86 82T0 99Z M27 63Q45 44 69 55Q51 54 27 68Z') + line('M6 38Q43 1 91 23T177 8', 5, teal) + line('M9 112Q52 78 86 98T177 90', 4, red),
    [['Öppning i vågen', 40, 60], ['Luft ovanför', 45, 24], ['Luft nedanför', 51, 87]]);
  add('Medaljong', 150, ink('M75 0A75 75 0 1 0 75 150A75 75 0 1 0 75 0Z M75 26A49 49 0 1 0 75 124A49 49 0 1 0 75 26Z') + ink('M75 33L88 62L116 75L88 88L75 117L62 88L34 75L62 62Z M75 65L85 75L75 85L65 75Z', red) + line('M48 48L56 56M94 56L102 48M48 102L56 94M94 94L102 102', 3.8, teal),
    [['Mittöppning', 75, 75], ['Övre avstånd', 75, 29.5], ['Nedre avstånd', 75, 120.5]]);
  const doc = JSON.stringify({ version: 'M1', base: 'b10ea29', previous: previous.digest, additional: jobs.slice(40).map(({ source, ...rest }) => ({ ...rest, sha: sha(source), gaps: checks[rest.id] })) }, null, 2) + '\n';
  return { jobs, digest: sha(doc), doc, checks };
}
export function lockedM() {
  const bank = manifestM();
  if (bank.doc !== readFileSync('scripts/evaluation/frozenM.json', 'utf8')) throw Error('Stage M bank changed');
  return bank;
}
