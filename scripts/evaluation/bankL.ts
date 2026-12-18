import { readFileSync } from 'node:fs';
import { lockedK } from './bankK';
import { sha } from './protocol';

// Manually annotated artwork coordinates. Only the SVG and its width go
// into the planner. Map through imported bounds before scoring.
type Check = [string, number, number, 'clear'?];
export function manifestL() {
  const previous = lockedK(), jobs = previous.jobs.slice();
  const checks: Record<string, Check[]> = {};
  function add(name: string, width: number, d: string, landmarks: Check[]) {
    const id = 'L10' + (jobs.length - 33);
    const source = '<svg xmlns="http://www.w3.org/2000/svg"><path fill="#173649" fill-rule="evenodd" d="' + d + '"/></svg>';
    jobs.push({ id, group: 'Karaktärsdrag', name, width, source, physical: id === 'L101' || id === 'L104' });
    checks[id] = landmarks;
  }
  add('Kattmask', 112, 'M0 0L32 19Q56 11 80 19L112 0L105 49Q107 78 56 94Q5 78 7 49Z M21 41Q35 36 45 52Q29 57 21 41Z M91 41Q77 36 67 52Q83 57 91 41Z M50 64H62L56 71Z',
    [['Vänster öra', 0, 0], ['Höger öra', 112, 0], ['Haka', 56, 94], ['Vänster öga', 33, 46, 'clear'], ['Höger öga', 79, 46, 'clear'], ['Nos', 56, 66, 'clear']]);
  add('Svala', 144, 'M0 0Q42 10 69 36L74 28L91 27L105 32L89 36L81 44Q110 46 144 15Q128 53 86 63L113 110L71 78L23 111L52 64Q14 46 0 0Z M79 32a2 2 0 1 0 4 0a2 2 0 1 0 -4 0Z',
    [['Vänster vinge', 0, 0], ['Höger vinge', 144, 15], ['Näbb', 105, 32], ['Vänster stjärtfjäder', 23, 111], ['Höger stjärtfjäder', 113, 110], ['Öga', 81, 32, 'clear']]);
  add('Monogram A', 96, 'M0 98L37 0H59L96 98H66L60 79H36L30 98Z M40 59H56L48 25Z',
    [['Vänster fot', 0, 98], ['Höger fot', 96, 98], ['Vänster topp', 37, 0], ['Höger topp', 59, 0], ['Öppning', 48, 45, 'clear']]);
  add('Blixt', 78, 'M38 0H78L45 44H73L6 122L29 64H0Z',
    [['Övre spets', 78, 0], ['Nedre spets', 6, 122], ['Vänster knä', 0, 64], ['Höger knä', 73, 44]]);
  add('Nyckel', 138, 'M30 0A30 30 0 0 1 59 23H138V53H125V38H114V48H102V37H59A30 30 0 1 1 30 0Z M30 17A13 13 0 1 0 30 43A13 13 0 1 0 30 17Z',
    [['Yttre tand', 138, 53], ['Inre tand', 102, 48], ['Skåra', 119, 45, 'clear'], ['Ring', 30, 30, 'clear']]);
  add('Fjäril med ögonfläckar', 136, 'M68 34Q47 5 0 0Q1 39 29 49Q11 55 6 96Q43 93 63 67L68 90L73 67Q93 93 130 96Q125 55 107 49Q135 39 136 0Q89 5 68 34Z M35 26a6 6 0 1 0 -12 0a6 6 0 1 0 12 0Z M113 26a6 6 0 1 0 -12 0a6 6 0 1 0 12 0Z',
    [['Övre vänster', 0, 0], ['Övre höger', 136, 0], ['Nedre vänster', 6, 96], ['Nedre höger', 130, 96], ['Bakkropp', 68, 90], ['Vänster fläck', 29, 26, 'clear'], ['Höger fläck', 107, 26, 'clear']]);
  const doc = JSON.stringify({ version: 'L1', base: '155030d', previous: previous.digest, additional: jobs.slice(34).map(({ source, ...rest }) => ({ ...rest, sha: sha(source) })), checks }, null, 2) + '\n';
  return { jobs, digest: sha(doc), doc, checks };
}
export function lockedL() {
  const bank = manifestL();
  if (bank.doc !== readFileSync('scripts/evaluation/frozenL.json', 'utf8')) throw Error('Stage L bank changed');
  return bank;
}
