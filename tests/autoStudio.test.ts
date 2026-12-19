import { describe, it, expect } from 'vitest';
import { accentLine,autoProject, localChoice, change, openProject, protect, assertValid, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
import { studioClient } from '@/app/editor/auto/client';
import { compute } from '@/app/editor/auto/compute';

const recipe: Recipe = { name: 'Rad', source: '<svg/>', width: 80, pair: ['SS6', 'SS10'], mode: 'both', profile: 'magic-flock-cricut-maker' };
function sample() {
  return autoProject(recipe, [2, 6, 11, 45, 65].map((x, i) => ({
    id: 's' + i, stoneSize: i === 3 ? 'SS10' : 'SS6', holeDiameterMm: i === 3 ? 3.43 : 2.54,
    center: { x, y: 5 }, metadata: { partId: i < 3 ? 'a' : 'b', stoneColour: i < 3 ? '#336699' : '#ff6600' }
  })), 'auto');
}
describe('Auto pilot', () => {
  it('serialises a frozen list, recipe, edit history and locks', () => {
    const before = protect(sample(), 's3', 'part');
    const moved = change(before, 's1', 'smooth');
    expect(moved.stones[1]!.center.x).toBe(6.5);
    expect(before.stones[1]!.center.x).toBe(6);
    expect(moved.stones[3]).toEqual(before.stones[3]);
    expect(() => change(moved, 's3', 'size')).toThrow();
    expect(openProject(JSON.stringify(moved))).toEqual(moved);
    expect(() => openProject(JSON.stringify({ ...moved, schemaVersion: 9 }))).toThrow();
  });
  it('leaves other parts untouched and rolls back an invalid replacement', () => {
    const p = protect(sample(), 's0', 'rest');
    const before = JSON.stringify(p);
    const alt = change(sample(), 's1', 'smooth');
    const changed = localChoice(p, alt, 's1');
    expect(changed.stones.find(s => s.id === 's1')!.center.x).toBe(6.5);
    expect(changed.stones.find(s => s.id === 's4')).toEqual(p.stones[4]);
    expect(() => localChoice(p, alt, 's4')).toThrow();
    alt.stones[1]!.center.x = 3;
    expect(() => localChoice(p, alt, 's1')).toThrow();
    expect(JSON.stringify(p)).toBe(before);
  });
  it('guards openings and rejects a wrong material or reassembly transform', () => {
    const p = sample();
    p.candidateHoles = [{ part: 'a', x: 6, y: 6.25, radius: .2 }];
    const protectedPart = change(p, 's1', 'opening');
    expect(() => change(protectedPart, 's1', 'size')).toThrow(/öppning/);
    const pack = proof(p);
    expect(() => verifyProof(p, { ...pack, profile: 'unknown' })).toThrow();
    pack.files[0]!.originX += 1;
    expect(() => verifyProof(p, pack)).toThrow();
  });
  it('keeps a legacy manual design frozen and separate', () => {
    const original = JSON.stringify({
      schemaVersion: 1, savedAt: '2026-01-01T00:00:00Z', projectName: 'old', generatorState: {
        generatorId: 'manual-editor', includeGuideBox: false, paddingMm: 2,
        stones: sample().stones.map(s => ({ ...s, ...s.center }))
      }
    });
    const file = openProject(original);
    expect(file.legacy).toBe(original);
    expect(file.stones.map(s => s.id)).toEqual(sample().stones.map(s => s.id));
    expect(openProject(JSON.stringify(file))).toEqual(file);
  });
  it('rejects broken spacing, colour locks and an absent required size', () => {
    const p = sample(); p.stones[1]!.center.x = 4;
    expect(() => assertValid(p)).toThrow();
    expect(() => change(protect(sample(), 's0', 'colour'), 's2', 'colour', '#000000')).toThrow();
    expect(() => change(sample(), 's3', 'size')).toThrow();
    expect(() => change(protect(sample(), 's1', 'row'), 's1', 'smooth')).toThrow();
  });
  it('splits, mirrors and verifies one copy of each hole even across mats', () => {
    const p = sample(), pack = proof(p, 18, true);
    expect(pack.files.length).toBeGreaterThan(2);
    expect(verifyProof(p, pack).count).toBe(5);
    for (const alter of [(s: string) => s.replace(/<circle[^>]+>/, ''), (s: string) => s.replace(/<circle[^>]+>/, '$&$&'),
    (s: string) => s.replace(/ cx="[^"]+"/, ' cx="6"'), (s: string) => s.replace(/ r="[^"]+"/, ' r="0.9"'), (s: string) => s.replace('mm"', 'cm"'),
    (s: string) => s.replace('<circle', '<circle transform="scale(2)"'), (s: string) => s.replace('</svg>', '<use/></svg>')]) {
      const bad = structuredClone(pack);
      bad.files[0]!.svg = alter(bad.files[0]!.svg);
      expect(() => verifyProof(p, bad)).toThrow();
    }
    expect(() => verifyProof(p, { ...pack, files: [...pack.files, pack.files[0]!] })).toThrow();
  });
  it('ignores a late worker, cancels and invalidates cache for width', async () => {
    const workers: { onmessage?: (e: { data: unknown }) => void; postMessage: () => void; terminate: () => void }[] = [];
    const client = studioClient(() => { const w = { postMessage() { }, terminate() { } }; workers.push(w); return w as unknown as Worker; });
    const stale = client.run(recipe).catch(e => e.name);
    const current = client.run({ ...recipe, width: 77 });
    workers[0]!.onmessage!({ data: { value: 'old' } });
    workers[1]!.onmessage!({ data: { value: 'new' } });
    expect(await stale).toBe('AbortError');
    expect(await current).toBe('new');
    expect(await client.run({ ...recipe, width: 77 })).toBe('new');
    expect(workers).toHaveLength(2);
    const cancel = client.run(recipe).catch(e => e.name);
    client.cancel();
    expect(await cancel).toBe('AbortError');
  });
  it('passes T14 from the editor to the final readback', async () => {
    const source = (await import('node:fs')).readFileSync('tests/fixtures/placement/T14.svg', 'utf8');
    const result = await compute({ ...recipe, source, width: 160 });
    const p = result.choices.required!;
    expect(new Set(p.stones.map(s => s.stoneSize)).size).toBe(2);
    const a = protect(p, p.stones[0]!.id, 'part');
    const b = openProject(JSON.stringify(a));
    expect(verifyProof(b, proof(b, 105)).count).toBe(p.stones.length);
  }, 20000);
});

it('replaces twice even if a candidate reuses a locked neighbour ID',()=>{
  const p=protect(sample(),'s3','part');
  const q=sample();
  q.stones[0]!.id='s3';
  const a=localChoice(p,q,'s1');
  const b=localChoice(a,q,'s1');
  expect(a.stones).toEqual(b.stones);
  expect(b.stones.find(s=>s.id==='s3')).toEqual(p.stones[3]);
  expect(openProject(JSON.stringify(b))).toEqual(b);
});
it('keeps reference on the same single size as Auto',async()=>{
  const source='<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" stroke="black" stroke-width="16" fill="none"/></svg>';
  const r=await compute({...recipe,source,mode:'small',autoRows:'curves'});
  expect(new Set(r.reference.stones.map(s=>s.stoneSize))).toEqual(new Set(['SS6']));
  expect(r.reference.recipe.mode).toBe('small');
});
it('uses a long mat for one long part and retains every ID',()=>{
 const p=sample();
 p.stones=Array.from({length:75},(_,i)=>({...p.stones[0]!,id:'k'+i,center:{x:4*i,y:3}}));
 p.recipe={...recipe,mode:'small'};
 expect(proof(p,280).files.length).toBeGreaterThan(1);
 const pack=proof(p,292.1,false,596.9,5);
 expect(pack.files.length).toBe(1);
 expect(verifyProof(p,pack).count).toBe(75);
});

it('locally fits a marked line, pins endpoints, preserves neighbours and refuses locked edits',()=>{
 const original=sample();
 const next=accentLine(original,'s0','s2');
 expect(next.stones.find(s=>s.id==='s1')!.center.x).toBe(6.5);
 expect(next.stones.find(s=>s.id==='s4')).toEqual(original.stones[4]);
 expect(next.geometry).toContain('s1');
 expect(()=>accentLine(protect(original,'s1','stone'),'s0','s2')).toThrow();
 expect(()=>accentLine(original,'s0','s4')).toThrow();
 expect(openProject(JSON.stringify(next))).toEqual(next);
});
