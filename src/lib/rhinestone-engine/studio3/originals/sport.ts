import type { Point } from '../spacing';

// A row lists the individual x positions of the stones in units of centre spacing.
// Fractional starts let the diagonals and bows move freely between adjacent rows.
// Row zero is at the top. Only g, j, p, q and y continue below the baseline.
type Row = readonly number[];
type Alphabet = Record<string, readonly Row[]>;
const bar = (x: number, count = 3) => Array.from({ length: count }, (_, i) => x + i);
const pair = (left: number, right: number, count = 3) => [...bar(left, count), ...bar(right, count)];
const repeat = (row: Row, n: number): Row[] => Array(n).fill(row);
const mirror = (top: Row[], middle: Row[] = []) => [...top, ...middle, ...top.slice().reverse()];

function draw(alphabet: Alphabet, character: string, pitch: number, stagger = false): Point[] {
  if (!Object.hasOwn(alphabet, character)) return [];
  const rows = alphabet[character];
  const baseline = rows.length - 1 - ('gjpqy'.includes(character) ? 4 : 0);
  return rows.flatMap((row, i) => row.map((x) => ({
    x: (x + (stagger && i % 2 ? 0.5 : 0)) * pitch,
    y: (i - baseline) * (stagger ? 0.87 : 1) * pitch,
  })));
}

// Arena. Clipped shoulders, short square slabs and a continuous two-row waist.
// Larger holes get open inside corners in the bowls and jersey numbers.
function arena(large: boolean): Alphabet {
  const full = bar(0, 9), bevel = bar(1, 7), top = bar(2, 5);
  const stem = bar(0), foot = bar(-1, 5), end = bar(-1, 4);
  const posts = pair(0, 6), corners = large ? posts : pair(0, 5, 4);
  const feet = pair(-1, 5, 5), uprights = pair(-1, 6, 4);
  const cap = [top, bevel, corners];
  const openCap = [top, bevel, corners, posts];
  const leftCap = [bar(-1, 8), bar(-1, 9), posts];
  const narrow = bar(0, 2), lowPosts = pair(0, 5, 2);
  const lowTop = bar(1, 5), lowBar = bar(0, 7);
  const dot = [narrow, narrow, []];
  const hook = [lowPosts, lowBar, lowTop];
  const leg = [...repeat(bar(5, 2), 3), bar(4, 4)];
  const arch = [[-1, 0, 1, 3, 4, 5], bar(-1, 8)];
  const jersey = bar(0, 10), side = pair(0, 7), edge = bar(1, 8), crown = bar(2, 6);
  const joint = large ? side : pair(0, 6, 4);
  const numberTop = [crown, edge, joint];
  const right = bar(7);
  return {
    A: [bar(3, 5), bar(2.6, 6), pair(2.25, 5.75), pair(2, 6), pair(1.7, 6.3),
        pair(1.4, 6.6), pair(1.1, 6.9), bar(1, 9), bar(0.5, 10), pair(0.3, 7.7),
        pair(0, 8), pair(-1, 7, 5), pair(-1, 7, 5)],
    B: mirror([...leftCap, posts, posts, bar(0, 8)], [bar(0, 7)]),
    C: mirror([...openCap, stem, stem], [stem]),
    D: mirror([...leftCap, posts, posts, posts], [posts]),
    E: [bar(-1, 10), bar(-1, 10), posts, stem, stem, bar(0, 7), bar(0, 7),
        stem, stem, stem, posts, bar(-1, 10), bar(-1, 10)],
    F: [bar(-1, 10), bar(-1, 10), posts, stem, stem, bar(0, 7), bar(0, 7),
        ...repeat(stem, 4), foot, foot],
    G: [...openCap, stem, stem, [...stem, ...bar(4, 5)], [...stem, ...bar(4, 5)],
        posts, posts, corners, bevel, top],
    H: mirror([feet, uprights, ...repeat(posts, 3), full], [full]),
    I: mirror([bar(-2, 7), bar(-2, 7), ...repeat(stem, 4)], [stem]),
    J: [bar(4, 6), bar(4, 6), ...repeat(bar(6), 6), posts, posts, corners, bevel, top],
    K: mirror([feet, uprights, pair(0, 5.5), pair(0, 4.5), pair(0, 3.5), bar(0, 6)], [bar(0, 5)]),
    L: [foot, foot, ...repeat(stem, 7), posts, posts, bar(-1, 10), bar(-1, 10)],
    M: [pair(-1, 9, 5), pair(-1, 8, 6), pair(0, 8, 5), pair(0, 7, 6),
        [...pair(0, 4, 3), ...bar(7, 2), ...bar(10)], [...stem, ...bar(4.5, 4), ...bar(10)],
        [...stem, ...bar(5), ...bar(10)], [...stem, ...bar(5.5, 2), ...bar(10)],
        ...repeat(pair(0, 10), 3), pair(-1, 9, 5), pair(-1, 9, 5)],
    N: [pair(-1, 7, 5), pair(-1, 7, 5), [...bar(0, 5), ...bar(8)],
        [...bar(0, 6), ...bar(8)], [...stem, ...bar(3.25), ...bar(8)],
        [...stem, ...bar(4), ...bar(8)], [...stem, ...bar(4, 3), ...bar(8)],
        [...stem, ...bar(4.75), ...bar(8)], [...stem, ...bar(5, 6)],
        [...stem, ...bar(5, 6)], [...stem, ...bar(6, 5)], pair(-1, 7, 5), pair(-1, 7, 5)],
    O: mirror([...cap, ...repeat(posts, 3)], [posts]),
    P: [...leftCap, posts, posts, posts, bar(0, 8), bar(0, 7), stem, stem, stem, foot, foot],
    Q: [...cap, ...repeat(posts, 5), [...stem, 4, ...bar(6)], full, full, bar(1, 9), [...top, 8, 9, 10]],
    R: [...leftCap, posts, posts, bar(0, 8), bar(0, 7), pair(0, 4), pair(0, 4.7),
        pair(0, 5.4), pair(0, 6), feet, pair(-1, 6, 5)],
    S: [...openCap, stem, bar(1, 6), top, bar(2, 6), bar(6), posts, corners, bevel, top],
    T: [bar(0, 11), bar(0, 11), [...bar(0, 2), ...bar(4), ...bar(9, 2)],
        ...repeat(bar(4), 8), bar(2, 7), bar(2, 7)],
    U: [feet, uprights, ...repeat(posts, 8), corners, bevel, top],
    V: [pair(-1, 7, 5), pair(-1, 7, 5), pair(0, 8), pair(0.4, 7.6), pair(0.75, 7.25),
        pair(1.1, 6.9), pair(1.5, 6.5), pair(1.85, 6.15), pair(2.2, 5.8),
        pair(2.5, 5.5), bar(3, 5), bar(3.5, 4), bar(4, 3)],
    W: [pair(-1, 9, 5), pair(-1, 9, 5), pair(0, 10), pair(0.1, 9.9),
        [...bar(0.2), ...bar(5.5, 2), ...bar(9.8)], [...bar(0.3), ...bar(5), ...bar(9.7)],
        [...bar(0.4), ...bar(4.5, 4), ...bar(9.6)], [...bar(0.5), ...bar(4, 5), ...bar(9.5)],
        [...bar(0.6, 5), ...bar(7.4, 5)], pair(0.8, 7.2, 5), pair(1, 7, 5),
        pair(1.5, 7.5, 4), pair(2, 8)],
    X: mirror([pair(-1, 7, 5), pair(-1, 7, 5), pair(0.5, 7.5), pair(1.25, 6.75),
        pair(2, 6), bar(2.5, 6)], [bar(3.5, 4)]),
    Y: [pair(-1, 7, 5), pair(-1, 7, 5), pair(0.5, 7.5), pair(1.25, 6.75),
        pair(2, 6), bar(2.5, 6), bar(3.5, 4), ...repeat(bar(4), 4), bar(2, 7), bar(2, 7)],
    Z: [full, full, posts, bar(5.25), bar(4.5), bar(3.75), bar(3), bar(2.25),
        bar(1.5), bar(0.75), posts, full, full],

    a: [lowTop, lowBar, bar(5, 2), bar(1, 6), lowBar, lowPosts, lowPosts, bar(0, 8),
        [...bar(1), ...bar(5)]],
    b: [bar(-1, 3), narrow, narrow, narrow, [...narrow, 3, 4, 5], lowBar,
        ...repeat(lowPosts, 5), lowBar, [...narrow, 3, 4, 5]],
    c: [lowTop, lowBar, lowPosts, narrow, narrow, narrow, ...hook],
    d: [bar(4, 3), ...repeat(bar(5, 2), 3), [1, 2, 3, 5, 6], lowBar,
        ...repeat(lowPosts, 5), bar(0, 8), [1, 2, 3, 5, 6, 7]],
    e: [lowTop, lowBar, lowPosts, lowPosts, lowBar, narrow, lowPosts, lowBar, lowTop],
    f: [bar(2, 4), bar(1, 5), bar(1, 2), bar(1, 2), bar(0, 5), bar(0, 5),
        ...repeat(bar(1, 2), 6), bar(0, 4)],
    g: [[1, 2, 3, 5, 6, 7], lowBar, ...repeat(lowPosts, 5), lowBar, bar(1, 6), bar(5, 2),
        lowPosts, lowBar, lowTop],
    h: [bar(-1, 3), narrow, narrow, narrow, [...narrow, 3, 4, 5], lowBar,
        ...repeat(lowPosts, 6), pair(-1, 4, 4)],
    i: [...dot, bar(-1, 3), ...repeat(narrow, 7), bar(-1, 4)],
    j: [...dot, bar(-1, 3), ...repeat(narrow, 9), pair(-3, 0, 2), bar(-3, 5), bar(-2)],
    k: [bar(-1, 3), narrow, narrow, narrow, [...narrow, ...bar(4, 4)], pair(0, 4, 2),
        pair(0, 3, 2), bar(0, 4), bar(0, 4), pair(0, 3, 2), pair(0, 4, 2), lowPosts,
        pair(-1, 4, 4)],
    l: [bar(-1, 3), ...repeat(narrow, 11), bar(-1, 4)],
    m: [[-1, 0, 1, 3, 4, 7, 8], bar(-1, 11), ...repeat([0, 1, 4, 5, 8, 9], 6),
        [-1, 0, 1, 2, 4, 5, 7, 8, 9, 10]],
    n: [...arch, ...repeat(lowPosts, 6), pair(-1, 4, 4)],
    o: [lowTop, lowBar, ...repeat(lowPosts, 5), lowBar, lowTop],
    p: [...arch, ...repeat(lowPosts, 5), lowBar, [...narrow, 3, 4, 5], narrow, narrow, narrow, end],
    q: [[1, 2, 3, 5, 6, 7], lowBar, ...repeat(lowPosts, 5), lowBar, [1, 2, 3, 5, 6], ...leg],
    r: [[-1, 0, 1, 3, 4, 5], bar(-1, 8), lowPosts, narrow, narrow, narrow, narrow, narrow, end],
    s: [lowTop, lowBar, narrow, bar(0, 4), lowTop, bar(3, 4), bar(5, 2), lowBar, lowTop],
    t: [bar(1, 2), bar(1, 2), bar(1, 2), bar(0, 6), bar(0, 6), ...repeat(bar(1, 2), 4),
        pair(1, 5, 2), bar(1, 6), bar(2, 4)],
    u: [pair(-1, 4, 3), ...repeat(lowPosts, 6), bar(0, 8), [1, 2, 3, 5, 6, 7]],
    v: [pair(-1, 4, 4), lowPosts, pair(0.35, 4.65, 2), pair(0.7, 4.3, 2),
        pair(1.05, 3.95, 2), pair(1.4, 3.6, 2), bar(1.5, 4), bar(2), bar(2.5, 2)],
    w: [pair(-1, 7, 4), pair(0, 8, 2), [0, 1, 4, 5, 8, 9], [0, 1, 4, 5, 8, 9],
        [0.3, 1.3, 3.5, 4.5, 5.5, 7.7, 8.7], [0.6, 1.6, 3, 4, 5, 6, 7.4, 8.4],
        pair(0.8, 5.2, 4), pair(1, 6), pair(1.5, 6.5, 2)],
    x: mirror([pair(-1, 5, 4), pair(0, 6, 2), pair(1, 5, 2), pair(2, 4, 2)], [bar(2.5)]),
    y: [pair(-1, 4, 3), ...repeat(lowPosts, 6), lowBar, bar(1, 6), bar(5, 2), lowPosts, lowBar, lowTop],
    z: [lowBar, lowBar, bar(4.5, 2), bar(3.5, 2), bar(2.5, 2), bar(1.5, 2), bar(0.5, 2), lowBar, lowBar],

    '0': mirror([...numberTop, ...repeat(side, 4)]),
    '1': [bar(4), bar(3, 4), bar(2, 5), bar(1, 6), [1, 2, 4, 5, 6],
          ...repeat(bar(4), 7), jersey, jersey],
    '2': [...numberTop, side, right, bar(6), bar(4.5, 4), bar(3, 4), bar(1.5, 4), bar(0.5, 4),
          stem, side, jersey, jersey],
    '3': [bar(0, 8), bar(0, 9), side, right, right, bar(6), bar(3, 5),
          bar(3, 5), bar(6), right, right, side, edge, crown],
    '4': [bar(5, 4), bar(4.25, 5), bar(3.5, 6), pair(2.75, 6), pair(2, 6),
          pair(1.25, 6), pair(0.5, 6), posts, jersey, jersey, bar(6), bar(6), bar(5, 5), bar(5, 5)],
    '5': [jersey, jersey, stem, stem, bar(0, 8), bar(0, 9), right,
          right, right, right, side, joint, edge, crown],
    '6': [...numberTop, side, stem, bar(0, 8), bar(0, 9), side, side, side, side, joint, edge, crown],
    '7': [jersey, jersey, side, side, bar(6.4), bar(5.8), bar(5.2), bar(4.6), bar(4), bar(3.4),
          bar(2.8), bar(2.2), bar(1, 5), bar(1, 5)],
    '8': mirror([...numberTop, side, side, pair(1, 6), crown]),
    '9': [...numberTop, side, side, side, side, bar(1, 9), bar(2, 8), right, side, joint, edge, crown],
  };
}

const arenaFine = arena(false), arenaBold = arena(true);
export function sport(character: string, pitch: number, ss?: string): Point[] {
  return draw(ss === 'SS10' || ss === 'SS12' ? arenaBold : arenaFine, character, pitch);
}

// Bubbel. The half-staggered rows interlock at a minimum diagonal of
// hypot(0.5, 0.87) pitches. A broad stroke tapers to a two-stone rounded cap.
// The two sizes of bowls trade a pair of shoulder stones for larger openings.
function bubbel(large: boolean): Alphabet {
  const end = bar(1, 2), stem = bar(0, 4), inset = bar(0);
  const trunk = [stem, inset];
  const sides = pair(0, 8, 4), thinSides = pair(0, 8), wide = pair(-1, 8, 4);
  const crown = [bar(4, 4), bar(2, 7), bar(1, 10)];
  const shoulder = large ? pair(0, 7, 4) : bar(0, 11);
  const arch = [...crown, shoulder, sides];
  const round = [...arch, wide, sides];
  const open = [...crown, pair(0, 7, 4), pair(0, 8), inset, stem];
  const joint = large ? pair(0, 7) : pair(0, 6, 4);
  const loop = [bar(2, 6), bar(0, 9), bar(0, 10), joint, pair(0, 7, 4)];
  const wing = [pair(1, 9, 2), thinSides, sides, thinSides, sides, thinSides];
  const lowEnd = bar(1, 2), lowStem = bar(0);
  const lowCap = [bar(3, 4), bar(1, 7), large ? pair(1, 6) : bar(1, 8)];
  const lowSides = pair(0, 7), lowWide = pair(-1, 7), lowNarrow = pair(0, 6);
  const lowArch = [...lowCap, lowNarrow, lowSides];
  const dot = [bar(0), bar(-1, 4), bar(0), []];
  const rise = [lowEnd, lowStem, lowStem, lowStem];
  const right = bar(7);
  const lowBowl = [[1, 2, 4, 5, 6], bar(0, 8), bar(0, 9), lowNarrow,
    lowSides, lowNarrow, lowSides, lowNarrow, bar(0, 9), bar(0, 8), [1, 2, 4, 5, 6]];
  const reverseBowl = lowBowl.map((row, i) => row.map((x) => 9 - i % 2 - x));
  const tail = [lowNarrow, bar(1, 8), bar(1, 7), bar(3, 4)];
  const oval = [bar(3, 5), bar(1, 8), bar(1, 9), joint, pair(0, 7, 4), pair(-1, 7, 4), pair(0, 7, 4)];
  return {
    A: [bar(5), bar(4, 4), bar(4, 5), bar(3, 6), bar(3, 7), pair(2, 6),
        pair(2, 8), pair(1, 7, 4), bar(1, 11), bar(1, 10), bar(0, 13),
        pair(0, 8, 4), pair(0, 9, 4), pair(0, 9), pair(1, 10, 2)],
    B: mirror([...loop, pair(0, 7), bar(0, 10)], [bar(0, 9)]),
    C: mirror(open, [bar(-1, 4)]),
    D: mirror([bar(1, 6), bar(0, 9), bar(0, 10), [...inset, ...bar(6, 5)],
        sides, thinSides, sides], [thinSides]),
    E: [bar(1, 8), bar(0, 10), bar(0, 10), bar(0, 4), stem, inset, bar(0, 8),
        bar(0, 8), bar(0, 8), inset, stem, bar(0, 4), bar(0, 10), bar(0, 10), bar(1, 8)],
    F: [bar(1, 8), bar(0, 10), bar(0, 10), bar(0, 4), stem, inset, bar(0, 8),
        bar(0, 8), bar(0, 8), inset, ...trunk, ...trunk, end],
    G: [...crown, shoulder, pair(0, 8), bar(-1, 4), [...stem, ...bar(7, 5)],
        [...bar(-1, 4), ...bar(6, 6)], [...stem, ...bar(7, 5)], wide,
        sides, shoulder, bar(1, 10), bar(2, 7), bar(4, 4)],
    H: mirror(wing, [bar(0, 12), bar(0, 11), bar(0, 12)]),
    I: mirror([bar(-1, 6), bar(-2, 7), bar(-1, 6), inset, ...trunk, stem], [inset]),
    J: [bar(8, 2), bar(7), bar(7, 4), bar(7), bar(7, 4), bar(7), bar(7, 4), bar(7),
        [...lowEnd, ...bar(7, 4)], pair(0, 7), pair(0, 7, 4), joint, bar(1, 9), bar(1, 8), bar(3, 5)],
    K: mirror([pair(1, 8, 2), pair(0, 7), pair(0, 6, 4), pair(0, 5),
        pair(0, 4, 4), bar(0, 7), bar(0, 6)], [bar(0, 5)]),
    L: [end, inset, ...trunk, ...trunk, ...trunk, ...trunk, stem,
        bar(0, 4), bar(0, 10), bar(0, 10), bar(1, 8)],
    M: [pair(1, 11), pair(0, 10, 4), pair(0, 10, 5), pair(0, 8, 6),
        bar(0, 15), bar(0, 14), [...stem, ...bar(5, 5), ...bar(11, 4)],
        [...inset, ...bar(5, 4), ...bar(11)], [...stem, ...bar(6), ...bar(11, 4)],
        [...inset, ...bar(6, 2), ...bar(11)], pair(0, 11, 4), pair(0, 11), pair(0, 11, 4), pair(0, 11), pair(1, 12, 2)],
    N: [pair(1, 9, 2), pair(0, 8), [...bar(0, 5), ...bar(8, 4)], [...bar(0, 5), ...bar(8)],
        [...bar(0, 7), ...bar(8, 4)], [...bar(0, 6), ...bar(8)], [...bar(0, 7), ...bar(8, 4)],
        [...inset, ...bar(4), ...bar(8)], [...stem, ...bar(5, 7)], [...inset, ...bar(5, 6)], [...stem, ...bar(5, 7)],
        [...inset, ...bar(6, 5)], [...stem, ...bar(7, 5)], thinSides, pair(1, 9, 2)],
    O: mirror(round, [wide]),
    P: [...loop, pair(0, 7), pair(0, 7, 4), bar(0, 10), bar(0, 10), bar(0, 8),
        ...trunk, ...trunk, end],
    Q: [...round, wide, [...stem, 6, ...bar(8, 4)], [...bar(-1, 4), ...bar(5, 7)],
        [...stem, ...bar(6, 6)], bar(0, 11), bar(1, 12), bar(2, 11), [...bar(4, 4), 11, 12]],
    R: [...loop, pair(0, 7), pair(0, 7, 4), bar(0, 10), bar(0, 10), bar(0, 8),
        pair(0, 5, 4), pair(0, 6), pair(0, 7, 4), pair(0, 7), pair(1, 8, 2)],
    S: [bar(3, 5), bar(1, 8), bar(1, 9), pair(0, 7), [...stem, 8, 9],
        bar(0, 5), bar(1, 7), bar(2, 6), bar(3, 7), bar(5, 5),
        [1, 2, ...bar(7, 4)], pair(0, 7), bar(1, 9), bar(1, 8), bar(3, 5)],
    T: [bar(1, 10), bar(0, 11), bar(0, 12), bar(3, 5), bar(4, 4), bar(4),
        bar(4, 4), bar(4), bar(4, 4), bar(4), bar(4, 4), bar(4), bar(4, 4), bar(4), bar(5, 2)],
    U: [...wing, sides, thinSides, sides, wide, sides, shoulder, bar(1, 10), bar(2, 7), bar(4, 4)],
    V: [pair(1, 10, 2), pair(0, 9), pair(0, 9, 4), pair(0, 8, 4), pair(1, 8, 4),
        pair(1, 7, 4), pair(2, 8), pair(2, 7), pair(2, 7, 4), bar(2, 8), bar(3, 7),
        bar(3, 6), bar(4, 5), bar(4, 4), bar(5)],
    W: [pair(1, 12, 2), pair(0, 11), pair(0, 11, 4), [...inset, 6, 7, ...bar(11)],
        [...stem, ...bar(6), ...bar(11, 4)], [...inset, ...bar(5, 4), ...bar(11)],
        [...stem, ...bar(5, 5), ...bar(11, 4)], [...bar(0, 4), ...bar(5, 4), ...bar(10, 4)],
        bar(1, 13), bar(1, 12), bar(1, 13), pair(1, 8, 5), pair(2, 9, 4), pair(2, 9), pair(3, 10, 2)],
    X: mirror([pair(1, 9, 2), pair(0, 8), pair(0, 8, 4), pair(1, 6, 4), pair(2, 6, 4),
        bar(2, 7), bar(3, 6)], [bar(3, 5)]),
    Y: [pair(1, 9, 2), pair(0, 8), pair(0, 8, 4), pair(1, 6, 4), pair(2, 6, 4),
        bar(2, 7), bar(3, 6), bar(3, 5), bar(4, 4), bar(4), bar(4, 4), bar(4), bar(4, 4), bar(4), bar(5, 2)],
    Z: [bar(1, 9), bar(0, 10), bar(0, 11), bar(6, 4), bar(6, 4), bar(5, 4), bar(4, 5),
        bar(3, 4), bar(2, 5), bar(1, 4), bar(1, 4), bar(0, 4), bar(0, 11), bar(0, 10), bar(1, 9)],

    a: [...reverseBowl.slice(0, 8), bar(1, 9), bar(1, 9), [3, 4, 5, 8, 9]],
    b: [...rise, ...lowBowl],
    c: [...lowCap, lowNarrow, [...lowStem, 7, 8], bar(-1, 4), [...lowStem, 7, 8], lowNarrow,
        lowCap[2], lowCap[1], lowCap[0]],
    d: [bar(7, 2), bar(6), right, bar(6), ...reverseBowl],
    e: [...lowCap, lowNarrow, lowSides, bar(-1, 10), bar(0, 9), lowStem,
        [...bar(1, 4), 7, 8], bar(1, 7), bar(3, 4)],
    f: [bar(4, 4), bar(2, 6), bar(2, 5), bar(2), bar(0, 7), bar(0, 7), bar(1, 5),
        ...repeat(bar(2), 7), bar(3, 2)],
    g: [...reverseBowl.slice(0, 10), [3, 4, 5, 7, 8, 9], ...tail],
    h: [...rise, [0, 1, 2, 4, 5, 6], bar(0, 8), bar(0, 9), lowNarrow, lowSides, lowNarrow,
        lowSides, lowNarrow, lowSides, lowNarrow, pair(1, 7, 2)],
    i: [...dot, lowStem, bar(-1, 4), lowStem, bar(-1, 4), lowStem, bar(-1, 4),
        lowStem, bar(-1, 4), lowStem, bar(-1, 4), lowStem],
    j: [...dot, ...repeat(lowStem, 11), [...bar(-3, 2), ...bar(0)],
        bar(-3, 6), bar(-3, 5), bar(-2)],
    k: [...rise, pair(0, 6), pair(0, 5), pair(0, 4, 4), bar(0, 6), bar(0, 6), bar(0, 5),
        bar(0, 6), bar(0, 6), pair(0, 4, 4), pair(0, 5), pair(1, 6, 2)],
    l: [end, inset, ...trunk, ...trunk, ...trunk, ...trunk, ...trunk, ...trunk, end],
    m: [[1, 2, 4, 5, 6, 9, 10, 11], bar(0, 12), bar(0, 13), ...repeat([0, 1, 2, 5, 6, 7, 10, 11, 12], 7),
        [1, 2, 5, 6, 10, 11]],
    n: [[1, 2, 4, 5, 6], bar(0, 8), bar(0, 9), lowNarrow, lowSides, lowNarrow, lowSides,
        lowNarrow, lowSides, lowNarrow, pair(1, 7, 2)],
    o: mirror(lowArch, [lowWide]),
    p: [...lowBowl, lowStem, lowStem, lowStem, lowEnd],
    q: [...reverseBowl, bar(6), right, bar(6), bar(7, 2)],
    r: [[1, 2, 4, 5, 6], bar(0, 7), bar(0, 8), [...lowStem, 5, 6], lowStem,
        lowStem, lowStem, lowStem, lowStem, lowStem, lowEnd],
    s: [bar(2, 5), bar(1, 7), bar(0, 8), lowStem, bar(0, 6), bar(1, 6), bar(3, 6),
        bar(5), bar(1, 8), bar(0, 7), bar(2, 5)],
    t: [bar(3, 2), bar(2), bar(2), bar(0, 7), bar(0, 8), bar(0, 7), bar(2), bar(2),
        bar(2), bar(2), [...bar(2), 6, 7], bar(2, 6), bar(3, 4)],
    u: [pair(1, 7, 2), lowNarrow, lowSides, lowNarrow, lowSides, lowNarrow, lowSides, lowNarrow,
        bar(1, 9), bar(1, 8), [3, 4, 5, 7, 8]],
    v: [pair(1, 7, 2), lowNarrow, lowSides, lowNarrow, pair(1, 6), pair(1, 5),
        bar(2, 6), bar(2, 5), bar(3, 4), bar(3), bar(4, 2)],
    w: [pair(1, 10, 2), pair(0, 9), [0, 1, 2, 5, 6, 7, 10, 11, 12],
        [0, 1, 2, 4, 5, 6, 7, 9, 10, 11], [0, 1, 2, 4, 5, 6, 7, 8, 10, 11, 12],
        bar(0, 12), bar(1, 11), pair(1, 6, 5), pair(2, 7, 4), pair(2, 7), pair(3, 8, 2)],
    x: mirror([pair(1, 7, 2), lowNarrow, pair(1, 6), pair(1, 5), bar(2, 6)], [bar(2, 5)]),
    y: [pair(1, 7, 2), lowNarrow, lowSides, lowNarrow, lowSides, lowNarrow, lowSides, lowNarrow,
        bar(1, 9), bar(1, 8), [3, 4, 5, 7, 8, 9], ...tail],
    z: [bar(1, 7), bar(0, 8), bar(0, 9), bar(4, 4), bar(3, 4), bar(2, 4), bar(2, 4),
        bar(0, 4), bar(0, 9), bar(0, 8), bar(1, 7)],

    '0': mirror(oval, [pair(-1, 7, 4)]),
    '1': [bar(4, 2), bar(3), bar(2, 5), bar(0, 6), bar(0, 7), [0, 1, 3, 4, 5],
        bar(3, 4), bar(3), bar(3, 4), bar(3), bar(3, 4), bar(3), bar(0, 10), bar(0, 9), bar(1, 8)],
    '2': [...oval.slice(0, 4), pair(0, 7, 4), [0, 1, 6, 7, 8, 9], bar(6, 4), bar(4, 5),
        bar(3, 5), bar(1, 5), bar(1, 4), bar(0, 4), bar(0, 11), bar(0, 10), bar(1, 9)],
    '3': mirror([bar(3, 5), bar(1, 8), bar(0, 10), pair(0, 7), [1, 2, ...bar(7, 4)],
        bar(6, 4), bar(3, 6)], [bar(3, 5)]),
    '4': [bar(6), bar(5, 4), bar(4, 6), bar(3, 6), pair(3, 7), pair(2, 6),
        pair(1, 7), pair(0, 6), bar(0, 11), bar(0, 11), bar(0, 11), bar(6), bar(6, 4), bar(6), bar(7, 2)],
    '5': [bar(2, 7), bar(1, 9), bar(1, 9), bar(0, 4), bar(0, 4), bar(0, 8), bar(0, 10),
        bar(0, 10), [1, 2, ...bar(7, 4)], bar(7), [1, 2, ...bar(7, 4)], joint,
        bar(1, 9), bar(1, 8), bar(3, 5)],
    '6': [bar(5, 4), bar(3, 6), bar(2, 6), bar(1, 4), bar(1, 4), bar(0, 8), bar(0, 10),
        bar(0, 10), pair(0, 7, 4), pair(-1, 7, 4), pair(0, 7, 4), joint,
        bar(1, 9), bar(1, 8), bar(3, 5)],
    '7': [bar(1, 9), bar(0, 10), bar(0, 11), bar(6, 4), bar(6, 4), bar(5, 4), bar(5, 4),
        bar(4, 4), bar(4, 4), bar(3, 4), bar(3, 4), bar(2, 4), bar(2, 4), bar(2), bar(3, 2)],
    '8': mirror([bar(3, 5), bar(1, 8), bar(1, 9), joint, pair(0, 7, 4), joint, bar(1, 9)], [bar(1, 8)]),
    '9': [...oval, bar(0, 10), bar(1, 10), bar(2, 8), bar(6, 4), bar(5, 4),
        bar(3, 6), bar(1, 6), bar(2, 4)],
  };
}

const bubbleFine = bubbel(false), bubbleBold = bubbel(true);
export function bubble(character: string, pitch: number, ss?: string): Point[] {
  return draw(ss === 'SS10' || ss === 'SS12' ? bubbleBold : bubbleFine, character, pitch, true);
}
