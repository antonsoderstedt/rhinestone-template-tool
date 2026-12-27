import { describe, expect, it } from 'vitest';
import { renderPages } from '../src/lib/papercraft-engine';
import { checkPaper, drawingFits, largestFittingSize } from '../app/papercraft/papercraftPreflight';
import { initialPapercraftState } from '../app/papercraft/papercraftState';
import { computePapercraft } from '../app/papercraft/papercraftCompute';
import { buildCricutDownload, buildPdfDownload, buildSilhouetteDownload } from '../app/papercraft/papercraftExport';

const cube = (mm: number, preset: 'a4' | 'a3' = 'a4') => {
  const state = initialPapercraftState();
  state.size.mm = mm;
  state.paper.preset = preset;
  const result = computePapercraft(state);
  if (!result.ok) throw new Error(result.reason);
  return { state, run: result.run };
};
const builders = [buildCricutDownload, buildSilhouetteDownload, buildPdfDownload];

describe('Papercraft production geometry', () => {
  it('blocks all formats for 240 mm on A4, reruns A3 and computes a verified size on A4', () => {
    const { state, run } = cube(240);
    expect(checkPaper(run)).toMatchObject({ kind: 'outside', count: 6, page: 0 });
    for (const build of builders) expect(() => build(run, 'Large')).toThrow(/Unsafe/);
    expect(checkPaper(cube(240, 'a3').run)).toBeNull();
    const mm = largestFittingSize(state)!;
    expect(mm).toBeGreaterThan(100);
    expect(checkPaper(cube(mm).run)).toBeNull();
    expect(checkPaper(cube(mm + 1).run)).not.toBeNull();
  });

  it('fits every cut, fold and number on all the 60 mm sheets', () => {
    const { run } = cube(60);
    expect(checkPaper(run)).toBeNull();
    for (const page of renderPages(run.layout.pages, run.pattern.parts, { pageNumbers: true })) {
      expect(drawingFits(page)).toBe(true);
      expect(page.cut.length).toBeGreaterThan(0);
    }
    for (const build of builders) expect(build(run, 'Mini').data.length).toBeGreaterThan(0);
  });

  it('guards hand-pinned parts, margins, test squares and invalid final strokes', () => {
    const { run } = cube(120);
    const first = run.layout.pages[0];
    first.placements.push(run.layout.pages[1].placements.pop()!);
    expect(checkPaper(run)?.kind).toBe('overlap');
    const mini = cube(60).run;
    const page = mini.layout.pages[0];
    page.placements[0].tx -= 1;
    expect(checkPaper(mini)?.kind).toBe('outside');
    page.placements[0].tx += 1;
    page.marks = [{ kind: 'square', x: 10, y: 10, sizeMm: 100 }];
    expect(checkPaper(mini)?.kind).toBe('overlap');
    page.marks = [];
    mini.pattern.parts[0].cutPaths[0].points[0] = [Number.NaN, 2];
    expect(checkPaper(mini)?.kind).toBe('invalid');
  });
});
