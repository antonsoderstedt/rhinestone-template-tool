import { layoutProblems, renderPages, type PageDrawing, type PapercraftResult } from '@/src/lib/papercraft-engine';
import { computePapercraft, type PapercraftInputState } from './papercraftCompute';
import { boxesOf } from './papercraftLayout';

const EPS = 1e-6;

export function drawingFits(drawing: PageDrawing) {
  const { widthMm: w, heightMm: h } = drawing;
  const inside = ([x, y]: readonly number[]) => x >= -EPS && y >= -EPS && x <= w + EPS && y <= h + EPS;
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0
    && drawing.cut.every(c => c.points.every(inside))
    && drawing.folds.every(f => inside(f.a) && inside(f.b))
    && drawing.text.every(path => path.every(inside));
}

export type PaperIssue = { kind: 'outside' | 'overlap' | 'invalid'; page: number; partId?: number; count: number };

/** Check the same transformed outlines (including glue tabs), marks and actual strokes that the exporters will use. */
export function checkPaper(run: PapercraftResult, drawings?: readonly PageDrawing[]): PaperIssue | null {
  const { layout, pattern, pageSettings: { marginMm: margin } } = run;
  const boxes = boxesOf(layout, pattern.parts);
  const invalid: PaperIssue = { kind: 'invalid', page: 0, count: 0 };
  if (!boxes.length || boxes.length !== pattern.parts.length || new Set(boxes.map(b => b.partId)).size !== boxes.length) return invalid;
  const outside = boxes.filter(b => {
    const page = layout.pages[b.page];
    return !page || b.x < margin - EPS || b.y < margin - EPS
      || b.x + b.w > page.widthMm - margin + EPS || b.y + b.h > page.heightMm - margin + EPS;
  });
  if (outside.length) return { kind: 'outside', page: outside[0].page, partId: outside[0].partId, count: outside.length };
  const problems = layoutProblems(layout, pattern.parts);
  if (problems.length) return { ...problems[0], count: new Set(problems.map(p => p.partId)).size };
  for (const b of boxes) {
    const marks = layout.pages[b.page].marks ?? [];
    if (marks.some(m => b.x < m.x + m.sizeMm - EPS && b.y < m.y + m.sizeMm - EPS
      && b.x + b.w > m.x + EPS && b.y + b.h > m.y + EPS)) {
      return { kind: 'overlap', page: b.page, partId: b.partId, count: 1 };
    }
  }
  const pages = drawings ?? renderPages(layout.pages, pattern.parts);
  const bad = pages.findIndex(d => !drawingFits(d));
  if (bad >= 0) return { ...invalid, page: bad };
  return null;
}

/** Re-unfold and re-pack on demand. Tabs keep a fixed physical width, so a linear rescale of the bad layout is unsafe. */
export function largestFittingSize(input: PapercraftInputState): number | null {
  let lo = 4;
  let hi = Math.min(3000, Math.ceil(input.size.mm) - 1);
  while (lo < hi) {
    const mm = Math.ceil((lo + hi) / 2);
    const result = computePapercraft({ ...input, size: { ...input.size, mm }, layout: { ...input.layout, pins: {} } });
    if (result.ok && !checkPaper(result.run)) lo = mm;
    else hi = mm - 1;
  }
  return lo >= 5 ? lo : null;
}
