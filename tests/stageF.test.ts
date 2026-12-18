import { it, expect } from 'vitest';
import { bank } from '../scripts/evaluation/bank';
import { decision, median, verdict, physicalPass, trialOrder } from '../scripts/evaluation/scoring';
import { autoEnabled } from '../app/editor/auto/availability';
import { autoProject, openProject } from '@/src/lib/rhinestone-engine/project/autoProject';
import { locked } from '../scripts/evaluation/protocol';
import { negative } from '../scripts/evaluation/control';
import { measure } from '../scripts/evaluation/run';
import { sizeLayers } from '../app/editor/sizeComparison';
import { paired } from '../scripts/evaluation/scoring';
import { card } from '../scripts/evaluation/kit';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';

it('freezes distinct inputs in six equally large strata', async () => {
  const jobs = await bank();
  expect(jobs).toHaveLength(60);
  expect(new Set(jobs.map(j => j.source)).size).toBe(60);
  expect(new Set(jobs.map(j => j.group)).size).toBe(6);
  for (const group of new Set(jobs.map(j => j.group))) expect(jobs.filter(j => j.group === group)).toHaveLength(10);
  expect(jobs.filter(j => j.physical)).toHaveLength(12);
}, 20000);
it('does not turn a tie, missing votes or a critical miss into approval', () => {
  expect(median([3, 5, 1, 7])).toBe(4);
  expect(decision(88, 88.9)).toBe('tie');
  expect(decision(88, 89)).toBe('auto');
  expect(decision(89, 88)).toBe('solid');
  const yes = { scores: [4, 4, 5], critical: false }, no = { scores: [5, 5, 3], critical: false };
  expect(verdict([yes, yes])).toBe(null);
  expect(verdict([yes, no, yes])).toBe(true);
  expect(verdict([yes, no, no])).toBe(false);
  expect(verdict([yes, yes, { ...no, critical: true }])).toBe(false);
  expect(verdict([yes, yes, { scores: [4, 4, 0], critical: false }])).toBe(null);
  for (let i = 0; i < 3; i++) {
    const order = trialOrder(60, 79 + i);
    expect(new Set(order.map(x => x.index)).size).toBe(60);
    expect(order.filter(x => x.swap)).toHaveLength(30);
    expect(order).toEqual(trialOrder(60, 79 + i));
  }
});
it('does not accept an unmeasured or damaged physical card', () => {
  expect(physicalPass(120, 118, 117, 0, 30)).toBe(true);
  expect(physicalPass(120, 118, 116, 0, 30)).toBe(false);
  expect(physicalPass(120, 118, 118, 1, 30)).toBe(false);
  expect(physicalPass(0, 0, 0, 0, 0)).toBe(false);
  expect(physicalPass(120, 121, 119, 0, 30)).toBe(false);
});
it('turns the entry point off without rewriting a saved mixed project', () => {
  const p = autoProject({ name: 'Trial', source: '<svg/>', width: 90, pair: ['SS6', 'SS10'], profile: 'magic-flock-cricut-maker', mode: 'both' }, [
    { id: 'a', center: { x: 10, y: 15 }, stoneSize: 'SS6', holeDiameterMm: 2.54 },
    { id: 'b', center: { x: 14, y: 15 }, stoneSize: 'SS10', holeDiameterMm: 3.43 }
  ], 'required');
  p.geometry = ['a'];
  const frozen = JSON.stringify(p);
  expect(autoEnabled('off')).toBe(false);
  expect(autoEnabled('unknown')).toBe(false);
  expect(autoEnabled('pilot')).toBe(true);
  expect(autoEnabled(undefined)).toBe(true);
  expect(openProject(frozen)).toEqual(p);
});
it('rejects exactly twelve impossible jobs for the expected reasons', async () => {
  expect((await locked()).digest).toMatch(/^[a-f0-9]{64}$/);
  const results = negative();
  expect(results).toHaveLength(12);
  expect(results.filter(x => !x.blocked)).toEqual([]);
});
it('penalises wrong colours and overhang without inventing an empty success', async () => {
  const art = await sizeLayers({ type: 'svg', svg: '<svg><circle r="5" fill="#115599"/></svg>', widthMm: 10 });
  expect(measure(art, []).score).toBe(0);
  expect(measure(art, [[15, 15, 10, '#115599']], 0).score).toBeGreaterThan(95);
  expect(measure(art, [[15, 15, 10, '#123456']]).score).toBe(0);
  expect(measure(art, [[10, 15, 10, '#115599']]).spill).toBeGreaterThan(45);
});
it('uses completed pairs and refuses a time win with fewer finished jobs', () => {
  const old = { seconds: 60, edits: 3, done: true }, fresh = { seconds: 30, edits: 0, done: true };
  expect(paired([{ solid: old, auto: fresh }], 1).pass).toBe(true);
  expect(paired([{ solid: old, auto: fresh }], 2).pass).toBe(false);
  const t = paired([{ solid: old, auto: fresh }, { solid: old, auto: { ...fresh, done: false } }], 2);
  expect(t.pairs).toBe(1); expect(t.pass).toBe(false);
});
it('round trips both sizes and all holes on the alignment card', () => {
  const p = card(), pack = proof(p);
  expect(pack.files.map(f => f.ids.length)).toEqual([120, 120]);
  expect(verifyProof(p, pack).count).toBe(240);
  expect(verifyProof(p, pack).gap).toBeGreaterThanOrEqual(.508);
});
