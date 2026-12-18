export function median(list: number[]) {
  if (!list.length) return null;
  const x = [...list].sort((a, b) => a - b);
  return (x[Math.floor((x.length - 1) / 2)]! + x[Math.floor(x.length / 2)]!) / 2;
}
export function decision(solid: number, auto: number) {
  return Math.abs(solid - auto) < 1 ? 'tie' : auto > solid ? 'auto' : 'solid';
}
type Vote = { scores: number[]; critical: boolean };
export function verdict(votes: Vote[]) {
  if (votes.some(v => v.critical)) return false;
  if (votes.length !== 3 || votes.some(v => v.scores.length !== 3 || v.scores.some(s => !Number.isInteger(s) || s < 1 || s > 5))) return null;
  return votes.filter(v => v.scores.every(s => s >= 4)).length >= 2;
}
export function physicalPass(count: number, up: number, lift: number, broken: number, seconds: number) {
  return [count, up, lift, broken].every(Number.isInteger) && count >= 100 && up <= count && up >= count * .98 && lift <= up && lift >= up * .99 && broken === 0 && seconds === 30;
}
export function trialOrder(n: number, seed: number) {
  const rows = Array.from({ length: n }, (_, index) => ({ index, swap: index % 2 === 1 }));
  function shuffle<T>(list: T[]) {
    for (let i = n - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (i + 1));[list[i], list[j]] = [list[j]!, list[i]!];
    }
  }
  const sides = rows.map(r => r.swap); shuffle(sides); rows.forEach((v, i) => { v.swap = sides[i]!; }); shuffle(rows); return rows;
}
type Trial = { seconds: number; edits: number; done: boolean };
export function paired(list: { solid: Trial; auto: Trial }[], expected = 60) {
  const done = list.filter(p => p.solid.done && p.auto.done);
  const solid = list.filter(p => p.solid.done).length, auto = list.filter(p => p.auto.done).length;
  const old = median(done.map(p => p.solid.seconds)), fresh = median(done.map(p => p.auto.seconds));
  const edits = median(done.map(p => p.auto.edits));
  const reduction = old && fresh !== null ? 100 * (1 - fresh / old) : null;
  return { pairs: done.length, solid, auto, old, fresh, edits, reduction, pass: list.length === expected && auto >= solid && edits === 0 && reduction !== null && reduction >= 50 };
}
