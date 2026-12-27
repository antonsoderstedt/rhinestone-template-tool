import { line } from './lines';

// Dagg's printed Russian and Ukrainian forms. Coordinates are pitches to
// the right and up from the baseline, as in the Latin drawings.
type Drawing = [number, number][];

const shared = new Map([
  ['А', 'A'], ['В', 'B'], ['Е', 'E'], ['І', 'I'], ['К', 'K'], ['М', 'M'],
  ['Н', 'H'], ['О', 'O'], ['Р', 'P'], ['С', 'C'], ['Т', 'T'], ['Х', 'X'],
  ['а', 'a'], ['е', 'e'], ['і', 'i'], ['о', 'o'], ['р', 'p'], ['с', 'c'], ['у', 'y'], ['х', 'x'],
]);

function stem(x: number, bottom = 0, top = 6): Drawing {
  return Array.from({ length: top - bottom + 1 }, (_, i) => [x, bottom + i]);
}

function bar(y: number, left: number, right: number): Drawing {
  return Array.from({ length: right - left + 1 }, (_, i) => [left + i, y]);
}

function mirror(width: number, points: Drawing): Drawing {
  return points.map(([x, up]) => [width - x, up]);
}

function symmetric(width: number, half: Drawing, bottom = 0, top = 6): Drawing {
  return [...half, ...stem(width / 2, bottom, top), ...mirror(width, half)];
}

const spine = stem(0);
const short = stem(0, 0, 4);
const ge: Drawing = [...spine, ...bar(6, 1, 4)];
const smallGe: Drawing = [...short, ...bar(4, 1, 3)];
const smallI: Drawing = [...short, [1, 1], [1.77, 2], [2.54, 3], ...stem(3.54, 0, 4)];
const soft: Drawing = [...spine, [1.1, 3], [2.2, 3.05], [3.32, 2.95], [4.11, 2.26], [4.18, 1.2],
  [3.44, .35], [2.35, 0], [1.15, 0]];
const smallSoft: Drawing = [...short, [1, 2], [2.1, 2], [3.14, 1.43], [3.05, .4], [2.05, 0], [1, 0]];
const sha: Drawing = [...spine, [1, 0], [2, 0], ...stem(3), [4, 0], [5, 0], ...stem(6)];
const smallSha: Drawing = [...short, [1.25, 0], ...stem(2.5, 0, 4), [3.75, 0], ...stem(5, 0, 4)];
const tail: Drawing = [[7, 0], [7, -1.35]];
const smallTail: Drawing = [[6, 0], [6, -1.28]];

const letters: Record<string, Drawing> = {
  Б: [...soft, ...bar(6, 1, 4)],
  Г: ge,
  Ґ: [...ge, [4, 7.2]],
  Д: [[0, -1.35], ...bar(0, 0, 6), [6, -1.35], [1, 1], [1.43, 2], [1.69, 3], [1.85, 4],
    [1.95, 5], ...bar(6, 2, 4), ...stem(5, 1)],
  Ж: symmetric(7.4, [[0, 6], [.9, 4.95], [1.8, 3.9], [2.65, 3], [1.8, 2.1], [.9, 1.05], [0, 0]]),
  З: [[0, 5.1], [.93, 5.75], [2.02, 6], [3.04, 5.8], [3.76, 5.04], [3.65, 3.97], [2.78, 3.26],
    [1.7, 3], [3.74, 2.73], [4.15, 1.67], [3.69, .67], [2.69, .14], [1.61, 0], [.55, .32], [-.22, 1.08]],
  Л: [[0, 0], [.97, .41], [1.51, 1.42], [1.72, 2.58], [1.85, 3.72], [1.94, 4.86],
    ...bar(6, 2, 4), ...stem(5)],
  П: [...spine, ...bar(6, 1, 3), ...stem(4)],
  У: [[0, 6], [.66, 5], [1.32, 4], [1.98, 3], [4.8, 6], [4.26, 5], [3.72, 4], [3.18, 3],
    [2.64, 2], [2.05, 1], [1.22, .26], [.15, 0]],
  Ф: symmetric(6, [[2, 5], [.9, 4.75], [.14, 4], [0, 3], [.14, 2], [.9, 1.25], [2, 1]]),
  Ц: [...spine, ...bar(0, 1, 3), ...stem(4), [5, 0], [5, -1.35]],
  Ч: [[0, 6], [0, 4.87], [.13, 3.73], [.98, 2.99], [2.08, 2.8], [3.2, 3.06], ...stem(4.25)],
  Ш: sha,
  Щ: [...sha, ...tail],
  Ъ: [[-2.1, 5], [-2.1, 6], [-1.05, 6], ...soft],
  Ы: [...soft, ...stem(5.78)],
  Ь: soft,

  б: [[3.47, 6], [2.5, 5.5], [1.43, 5.25], [.56, 4.62], [.16, 3.61], [.05, 2.52], [.13, 1.31],
    [.73, .37], [1.77, 0], [2.86, .33], [3.59, 1.23], [3.7, 2.35], [3.24, 3.33], [2.3, 3.77], [1.22, 3.58]],
  в: [...smallSoft, [1, 4], [2.1, 3.94], [2.8, 3.08]],
  г: smallGe,
  ґ: [...smallGe, [3, 5.18]],
  д: [[0, -1.28], ...bar(0, 0, 5), [5, -1.28], [1.1, 1], [1.6, 2], [1.85, 3], [2, 4], [3, 4],
    ...stem(4, 1, 4)],
  ж: symmetric(5.7, [[0, 4], [.92, 3], [1.8, 2], [.92, 1], [0, 0]], 0, 4),
  з: [[0, 3.41], [.94, 3.93], [2, 4], [2.9, 3.4], [2.49, 2.4], [1.37, 2.04],
    [3.1, 1.43], [2.77, .43], [1.78, 0], [.72, .1], [-.09, .71]],
  и: smallI,
  к: [...short, [1, 2], [2, 3], [3, 4], [2, 1], [3, 0]],
  л: [[0, 0], [.97, .52], [1.5, 1.56], [1.68, 2.81], [1.8, 4], [2.9, 4], ...stem(4, 0, 4)],
  м: [...short, [1, 3], [1.7, 2], [2.4, 1], [3.1, 2], [3.8, 3], ...stem(4.8, 0, 4)],
  н: [...short, [1.1, 2], [2.2, 2], ...stem(3.3, 0, 4)],
  п: [...short, [1.1, 4], [2.2, 4], ...stem(3.3, 0, 4)],
  т: [...bar(4, 0, 4), ...stem(2, 0, 3)],
  ф: symmetric(5.14, [[1.56, 4], [.54, 3.67], [.04, 2.6], [.04, 1.4], [.54, .33], [1.56, 0]], -2),
  ц: [...short, ...bar(0, 1, 2), ...stem(3, 0, 4), [4, 0], [4, -1.28]],
  ч: [[0, 4], [.06, 2.86], [.96, 2.21], [2.1, 2.19], ...stem(3.4, 0, 4)],
  ш: smallSha,
  щ: [...smallSha, ...smallTail],
  ъ: [[-2, 4], [-1, 4], ...smallSoft],
  ы: [...smallSoft, ...stem(4.74, 0, 4)],
  ь: smallSoft,
  я: [...stem(3.2, 0, 4), [2.1, 4], [1, 3.95], [.17, 3.2], [.88, 2.23], [2, 2],
    [1.12, 1], [.25, 0]],
};

// Keep the open terminals, bowls and dot height matched to the selected
// cutter. The two dots of ї replace the single dot of і.
function drawing(character: string, ss: string): Drawing {
  const latin = (c: string): Drawing => line(c, 1, ss).map(({ x, y }) => [x, -y]);
  const gap = ss === 'SS10' || ss === 'SS12' ? 2.15 : 1.87;
  switch (character) {
    case 'Ё': return [...latin('E'), [.86, 6 + gap], [3.14, 6 + gap]];
    case 'ё': return [...latin('e'), [.72, 4 + gap], [2.82, 4 + gap]];
    case 'Ї': return [...latin('I'), [0, 6 + gap], [2, 6 + gap]];
    case 'ї': return [...short, [-.9, 4 + gap], [.9, 4 + gap]];
    case 'И': return mirror(4.8, latin('N'));
    case 'Й': return [...mirror(4.8, latin('N')), [.92, 6.56 + gap], [1.86, 5.85 + gap],
      [2.94, 5.85 + gap], [3.88, 6.56 + gap]];
    case 'й': return [...smallI, [.7, 4.52 + gap], [1.77, 3.84 + gap], [2.84, 4.52 + gap]];
    case 'Є':
    case 'Э': {
      const open: Drawing = [...latin('C'), [1.13, 3], [2.27, 3], [3.41, 3]];
      return character === 'Є' ? open : mirror(4.75, open);
    }
    case 'є':
    case 'э': {
      const open: Drawing = [...latin('c'), [1.1, 2], [2.2, 2]];
      return character === 'є' ? open : mirror(3.2, open);
    }
    case 'Ю': return [...spine, [1, 3], ...latin('O').map(([x, y]): [number, number] => [x + 2, y])];
    case 'ю': return [...short, [1, 2], ...latin('o').map(([x, y]): [number, number] => [x + 2, y])];
    case 'Я': return mirror(4.27, latin('R'));
    default: return Array.isArray(letters[character]) ? letters[character] : [];
  }
}

export function cyrillic(character: string, pitch: number, ss: string) {
  if (!Number.isFinite(pitch) || pitch <= 0) return [];
  const latin = shared.get(character);
  if (latin) return line(latin, pitch, ss);
  return drawing(character, ss).map(([x, up]) => ({ x: x * pitch, y: -up * pitch }));
}
