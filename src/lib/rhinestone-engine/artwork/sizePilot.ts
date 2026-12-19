import { traceRowGaps, type RowTrace } from './rowGap';
import { narrowEnds } from './uploadGuides';
import { pairedDetails } from './featureDetails';
import { lineWeightPlanner } from './lineWeight';
import { fitBetween, interpretPart } from './complexParts';
import { densityPlanner } from './densityRows';
import { flowPlanner } from './flowRows';
import { continuousPlanner } from './continuousRows';
import { regionPlanner } from './regionRows';
import { shapePlanner } from './shapeRows';
import { planRows } from './rowPlan';
import { rankDrawings, type Rating } from './portfolio';
import type { RhinestoneTemplate, Stone, StoneSizeId } from '../types/index';
import type { ArtworkLayers } from './layers';
import { buildRegionField, sampleField } from './regionField';
import { analyseParts, dist } from './partMap';
import { accent, reconcile, type Region } from './sharedBoundary';
import { matchMask, refineStructure } from './structure';
import { findLandmarks, protectCharacter } from './character';
import { planScene, type CompositionRole } from './scenePlan';
import { designChoice, type Design } from './design';
import { balance } from './balance';
import { composeChoice } from './composition';
import { isometry } from './complexLayout';
import { sizeCandidates, type SizeChoice } from './sizeCandidates';
import { counts, assess, probes, spec, fits, type Dot, type Pair } from './sizeQuality';
import { getMinimumEdgeSpacingMm } from '../profiles/materialProfiles';
import { minimumHoleGap } from '../quality/artworkQuality';
import { createRhinestoneTemplate } from '../template/createTemplate';

export interface SizeJob {
  /** Internal single-stock donor. Still evaluate all neighbours, but only
   * finish the requested placement when retries cannot depend on the winner. */
  donorStock?: 'small' | 'large' | 'both';
  artwork: ArtworkLayers;
  /** Opt in to the G planner. Historical comparisons use the original planner. */
  guided?: boolean;
  compose?: boolean;
  balanceRows?: boolean;
  structure?: boolean;
  design?: Design;
  character?: boolean;
  scene?: boolean;
  portfolio?: boolean;
  rowPlan?: boolean;
  adaptive?: boolean;
  shapeAware?: boolean;
  regional?: boolean;
  continuous?: boolean;
  flowing?: boolean;
  visualGapMm?: number;
  fitted?: boolean;
  interpret?: boolean;
  lineWeight?: boolean;
  focusDetails?: boolean;
  small: StoneSizeId;
  large: StoneSizeId;
  profile?: string;
  /** Freeze entire supplied visible components. Their original layer colours identify them. */
  locks?: readonly Stone[];
}

export function recolourLocked(template: RhinestoneTemplate, colours: Record<string, string>): RhinestoneTemplate {
  return {
    ...template, stones: template.stones.map(s => {
      const original = String(s.metadata?.layerColour ?? s.metadata?.fill ?? s.metadata?.stroke);
      return { ...s, center: { ...s.center }, metadata: { ...s.metadata, ...(colours[original] ? { stoneColour: colours[original], ...(s.metadata?.fill ? { fill: colours[original] } : {}) } : {}) } };
    })
  };
}

type Composed = ReturnType<typeof composeChoice> & { feature?: string; roles?: CompositionRole[] };
type State = { choices: Composed[]; dots: Dot[]; worst: number; error: number; key: string; mask: number };
function rank(a: State, b: State) {
  return a.worst - b.worst || a.error - b.error || Number(a.mask === 3) - Number(b.mask === 3) || a.dots.length - b.dots.length ||
    (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
}

// A boundary decision sees both neighbours. Explore both size assignments
// in the beam. A lock is always considered before any unlocked component.
function join(state: State, region: Region, choice: SizeChoice, pair: Pair, guided: boolean, transform?: ReturnType<typeof isometry>, interpret = false) {
  const { part } = region;
  let dots = choice.dots;
  let changed = false;
  if (transform) {
    dots = dots.map(d => ({ ...d, ...transform(d) }));
    changed = true;
  }
  if (dots.some(p => state.dots.some(q => !fits(p, q, pair.gap)))) {
    if (transform || choice.method === 'locked') return;
    if (interpret && (choice.method === 'small' || choice.method === 'large') &&
        (choice.interpretation === 'branch' || part.role === 'band')) {
      const row = fitBetween(part, pair, pair[choice.method], state.dots);
      if (row) {
        dots = row;
        choice = { ...choice, interpretation: 'branch' };
        changed = true;
      }
    }
    const safe: Dot[] = [];
    for (const p of dots) {
      if (state.dots.some(q => !fits(p, q, pair.gap))) {
        if (p.fixed) return;
        changed = true;
      } else safe.push(p);
    }
    dots = safe;
  }
  const grade = changed ? assess(part, pair, probes(part, pair.small.pitchMm), dots) : choice.grade;
  if (grade.reason) return;
  const after = counts(dots, pair);
  if ((choice.after.small && !after.small) || (choice.after.large && !after.large)) return;
  const mask = state.mask | (after.small ? 1 : 0) | (after.large ? 2 : 0);
  return {
    choices: [...state.choices, { ...choice, dots, grade, after }], dots: [...state.dots, ...dots], mask,
    // A single sample should not determine the size of an entire component.
    // Severe holes still dominate, then compare area, continuity and symmetry.
    worst: Math.max(state.worst, Math.max(0, grade.worst - (guided ? 1.95 : 1))),
    error: state.error + (grade.error + (guided ? choice.visual + .095 * Math.max(0,grade.worst - 1) : 0)) * part.peak.area,
    key: state.key + '/' + choice.method
  };
}

function assemble(state: Pick<State, "choices" | "dots" | "key">, regions: Region[], pair: Pair, profile?: string) {
  let bad = -1;
  const intended:RowTrace[]=[];
  const stones: Stone[] = [];
  const selections = state.choices.map((choice, i) => {
    const { part, colour } = regions[i]!;
    bad=Math.max(bad,choice.grade.worst);
    // Area coverage error is not a verified row break. Only narrow terminal
    // strokes have an unambiguous single intended row in this planner.
    for (const {line,...branch} of narrowEnds(part,pair.large.pitchMm)) {
      intended.push({points:line.points,field:part.field,branch,pitch:pair.large.pitchMm});
    }
    choice.dots.forEach((p, k) => stones.push({
      id: p.lockId ?? part.id + '-' + k, center: { x: p.x, y: p.y }, stoneSize: p.size.id, holeDiameterMm: p.size.holeDiameterMm,
      metadata: { ...(choice.feature && choice.roles?.[k] === 'primary' ? {feature:choice.feature} : {}), ...(choice.interpretation ? { interpretation: choice.interpretation } : {}), ...(choice.roles ? { compositionRole: choice.roles[k]! } : {}), layerColour: colour, stoneColour: colour, partId: part.id, locked: p.fixed, placement: choice.method, ...(choice.layout ? { layout: choice.layout } : {}) },
    }));
    return { id: part.id, method: choice.method, ...(choice.layout ? { layout: choice.layout } : {}), counts: choice.after, grade: choice.grade };
  });
  stones.sort((a, b) => a.center.y - b.center.y || a.center.x - b.center.x);
  if (new Set(stones.map(s => s.id)).size !== stones.length) throw new Error('Locked stone ID collides with generated geometry.');
  if (minimumHoleGap(stones) < pair.gap - 1e-8) throw new Error('Unresolved mixed-size spacing');
  const template = createRhinestoneTemplate({
    id: 'size-pilot', name: 'Size comparison', stones, metadata: {
      generatedBy: 'planSizes', pilotStatus: 'sizes', stoneSize: pair.large.id, edgeStoneSize: pair.small.id,
      materialProfileId: profile ?? 'magic-flock-cricut-maker',
    }
  });
  const {focus,branchLoss}=traceRowGaps(intended,stones.map(s=>s.center));
  return { template, selections, focus, branchLoss, worst: bad, counts: counts(state.dots, pair), signature: state.key };
}

// Detect aligned runs by their ink boxes, without assuming that arbitrary
// SVG shapes are letters. Never group accents, locks, different colours or
// distant parts. A ring pair or one isolated component has no style cost.
function alignedRuns(regions: Region[], pitch: number) {
  const runs: number[][] = [];
  const boxes = regions.map(({ part: { field: f } }) => ({
    left: f.originX + 3 * f.cell, right: f.originX + (f.cols - 3) * f.cell,
    bottom: f.originY + (f.rows - 3) * f.cell, height: (f.rows - 6) * f.cell,
  }));
  let run: number[] = [];
  for (const [i, region] of regions.entries()) {
    const b = boxes[i]!, prev = run.at(-1), a = prev === undefined ? undefined : boxes[prev];
    if (region.part.role !== 'fill' || b.height < 6 * pitch || region.options[0]?.method === 'locked') continue;
    if (!a || region.colour !== regions[prev!]!.colour || Math.abs(a.right - b.left) > 2 * pitch ||
      Math.abs(a.bottom - b.bottom) > .25 * Math.min(a.height, b.height) ||
      Math.max(a.height, b.height) > 1.8 * Math.min(a.height, b.height)) {
      run = [];
      runs.push(run);
    }
    run.push(i);
  }
  return runs.filter(indices => indices.length >= 3);
}

export function planSizes(job: SizeJob) {
  const first = propose(job, 0);
  if (!job.guided || first.auto || job.locks?.length || !first.conflicts.length ||
    job.artwork.layers.filter(l=>l.role==='stones').length<2) return first;
  // Retry with a wider shared boundary before discarding an entire colour.
  for (const extra of [.35, .75]) {
    const retry = propose(job, extra);
    if (retry.auto && first.parts.length === retry.parts.length &&
      first.parts.every(p=>retry.parts.some(q=>q.id===p.id&&q.colour===p.colour))) {
      retry.warnings.push('Check the extra clearance between colours (' + extra + ' mm per side).');
      return retry;
    }
  }
  return first;
}
function propose(job: SizeJob, extra: number) {
  const pair = { small: spec(job.small, job.profile), large: spec(job.large, job.profile), gap: getMinimumEdgeSpacingMm(job.profile) };
  const { small, large } = pair;
  if (!(small.holeDiameterMm < large.holeDiameterMm)) throw new Error('Choose two increasing sizes.');
  const locks = job.locks ?? [];
  if (locks.some(s => ![s.center.x, s.center.y, s.holeDiameterMm].every(Number.isFinite) ||
    ![small, large].some(k => k.id === s.stoneSize && k.holeDiameterMm === s.holeDiameterMm)) ||
    new Set(locks.map(s => s.id)).size !== locks.length || minimumHoleGap(locks) < pair.gap - 1e-8) throw new Error('Conflicting or unavailable locked stones.');
  const regions: Region[] = [], warnings = [...job.artwork.warnings];
  const assigned = new Set<string>();
  const active = job.artwork.layers.filter(l => l.role === 'stones');
  if (job.artwork.grid.cols * job.artwork.grid.rows * active.length > 6000000) throw new Error('Size comparison exceeds the analysis budget.');
  // Reserve half of the bridge on either side of every visible shared
  // boundary before placing edge anchors. The source ownership never changes.
  const painted = active.map(l => ({ layer: l, field: buildRegionField(l.mask) }));
  for (const { layer, field } of painted) {
    let layout = field;
    if (painted.length > 1) {
      const data = layer.mask.data.slice();
      const reserve = pair.gap / 2 + field.cell + extra;
      for (const neighbour of painted) {
        if (neighbour.layer === layer) continue;
        for (let i = 0; i < data.length; i++)if (data[i] && neighbour.field.sdf[i]! > -reserve) data[i] = 0;
      }
      layout = buildRegionField({ ...layer.mask, data });
    }
    const parts = analyseParts({
      field: layout, shapes: job.artwork.placedShapes ?? [],
      pitch: small.pitchMm, hole: small.holeDiameterMm, minimum: small.minCentreDistanceMm
    });
    if (!parts.length && layer.areaMm2 > 0) throw new Error('Too many parts for bounded size comparison.');
    for (const part of parts) {
      const fixed = locks.filter(s => s.metadata?.layerColour === layer.colour && sampleField(part.field, s.center.x, s.center.y) > 0);
      if (!fixed.length && part.peak.area < small.visible ** 2 * .18) {
        warnings.push('Sub-stone detail at ' + part.peak.x.toFixed(2) + ', ' + part.peak.y.toFixed(2) + ' mm needs review.');
        continue;
      }
      fixed.forEach(s => assigned.add(s.id));
      const initial = sizeCandidates(part, pair, fixed, job.guided);
      const options = job.interpret && !fixed.length ? interpretPart(part, pair, initial, job.visualGapMm ?? 2.4) : initial;
      if (job.structure && !fixed.length && part.role === 'accent' && options.every(o => o.reason)) {
        const trial = accent(part, pair, field, options[0]!);
        const position = layer.colour + ' vid ' + part.peak.x.toFixed(1) + ', ' + part.peak.y.toFixed(1) + ' mm';
        if (trial) {
          options[0] = trial;
          warnings.push('Förenklad till en liten sten i ursprungsfärgen ' + position + '. Granska kanten.');
        } else if (part.peak.radius < small.visible / 2 && part.peak.area < small.pitchMm ** 2) {
          warnings.push('För liten för en sten. Utelämnad detalj i ' + position + '.');
          continue;
        }
      }
      regions.push({ colour: layer.colour, part, options });
    }
  }
  if (assigned.size !== locks.length) throw new Error('A locked stone is outside its original visible layer.');
  regions.sort((a, b) => Number(b.options[0]?.method === 'locked') - Number(a.options[0]?.method === 'locked') ||
    a.part.field.originX - b.part.field.originX || a.part.field.originY - b.part.field.originY ||
    a.part.peak.x - b.part.peak.x || a.part.peak.y - b.part.peak.y);
  // Identity uses spatial order, independent of the order in which locks are solved.
  const spatial = regions.slice().sort((a, b) => a.part.peak.x - b.part.peak.x || a.part.peak.y - b.part.peak.y);
  spatial.forEach((r, i) => { r.part.id = 'd' + i; });
  const conflicts: string[] = [];
  let beam: State[] = [{ choices: [], dots: [], worst: 0, error: 0, key: '', mask: 0 }];
  for (const [i, r] of regions.entries()) {
    const next: State[] = [];
    const copy = regions.slice(0, i).findIndex(a => a.colour === r.colour && a.options[0]?.method !== 'locked' &&
      r.options[0]?.method !== 'locked' && isometry(a.part, r.part));
    const transform = copy >= 0 ? isometry(regions[copy]!.part, r.part) : undefined;
    for (const state of beam) {
      // Matching source paths can be clipped differently by a later paint layer.
      // Prefer an exact copy, but refit against the visible mask if it fails.
      if (job.guided && transform) {
        const exact = join(state,r,state.choices[copy]!,pair,true,transform);
        if (exact) { next.push(exact); continue; }
      }
      for (const option of transform && !job.guided ? [state.choices[copy]!] : r.options) {
        if (option.reason) continue;
        const joined = join(state, r, option, pair, !!job.guided, job.guided ? undefined : transform, job.interpret);
        if (joined) next.push(joined);
        else conflicts.push(r.part.id + ':' + option.method + ':boundary-or-copy');
      }
    }
    // Retain distinct one-size and mixed prefixes, including both mandatory
    // and optional possibilities. A failed trial never mutates its parent.
    beam = [1, 2, 3].flatMap(mask => next.filter(s => s.mask === mask).sort(rank).slice(0, 4));
    // Keep coherent same-method proposals available for side by side
    // inspection even when the per-part winner is a different combination.
    for (const method of ['core', 'detail'] as const) {
      const uniform = next.filter(s => s.choices.every((c, j) => c.method === method ||
        !regions[j]!.options.some(o => o.method === method && !o.reason))).sort(rank)[0];
      if (uniform && !beam.includes(uniform)) beam.push(uniform);
    }
  }
  if (job.structure && !beam.length && !locks.length && active.length > 1) {
    for (const style of ['small', 'large', 'best', 'mixed'] as const) {
      if (style === 'mixed' && beam.some(s => s.mask === 3)) continue;
      const selected = reconcile(regions, pair, style);
      if (!selected) continue;
      let state: State | undefined = { choices: [], dots: [], worst: 0, error: 0, key: 'joint', mask: 0 };
      for (const [k, choice] of selected.entries()) {
        state = join(state, regions[k]!, choice, pair, true);
        if (!state) break;
      }
      if (state) beam.push(state);
    }
    if (beam.length) warnings.push('Färglagren har justerats tillsammans. Kontrollera passningen vid färggränserna.');
  }
  if (job.structure && active.some(l => !regions.some(r => r.colour === l.colour))) {
    warnings.push('Ett helt färglager saknar placerbara stenar. Öka bredden eller välj mindre stenar.');
    beam = [];
  }
  const states = beam.filter(s => s.dots.length).sort(rank);
  const cache = new Map<Dot[],Composed>();
  // Keep equivalent copies together. A local draft must fit all components
  // already selected, including later colours and locked geometry.
  const repeated = regions.map((r,i) => job.compose && regions.some((a,j) =>
    i!==j && a.colour===r.colour && isometry(r.part,a.part)));
  const balanced = new Map<Dot[], Composed>();
  // The same element can produce distinct components after clipping.
  // Verify repeats against the actual paint even without separate paths.
  const copies = job.structure ? regions.map((r, i) => {
    if (r.options[0]?.method === 'locked') return;
    for (let j = 0; j < i; j++) {
      const earlier = regions[j]!;
      if (earlier.colour !== r.colour || earlier.options[0]?.method === 'locked') continue;
      const transform = isometry(earlier.part, r.part) ?? matchMask(earlier.part, r.part);
      if (transform) return { j, transform };
    }
  }) : [];
  const targets = regions.map(({ part }) => job.character ? findLandmarks(part, small.pitchMm) : []);
  const landmarks = targets.flatMap((marks, i) => marks.map(m => ({ ...m, part: regions[i]!.part.id, colour: regions[i]!.colour })))
    .sort((a, b) => b.weight - a.weight).slice(0, 256);
  const scene = job.scene && active.length ? planScene(active.map(l => l.mask), regions, pair, targets,
    regions.map((_, i) => !!copies[i] || copies.some(c => c?.j === i)), job.design ?? 'balanced') : undefined;
  const protectedChoices = new Map<Dot[], Composed>();
  const inner = job.focusDetails ? lineWeightPlanner(pair, job.visualGapMm ?? 2.4, true) : undefined;
  const pairs = job.focusDetails ? pairedDetails(regions,pair) : undefined;
  const weighted = job.lineWeight ? lineWeightPlanner(pair, job.visualGapMm ?? 2.4) : undefined;
  const fitted = job.fitted && job.visualGapMm !== undefined ? densityPlanner(pair, job.visualGapMm, true) : undefined;
  const density = job.visualGapMm !== undefined ? densityPlanner(pair, job.visualGapMm) : undefined;
  const flow = job.flowing || density ? flowPlanner(pair, job.design ?? 'balanced') : undefined;
  const continuous = job.continuous || flow ? continuousPlanner(pair) : undefined;
  const regional = job.regional || !!continuous;
  const localChoice = regional ? regionPlanner(pair, job.design ?? 'balanced') : undefined;
  const shapeChoice = job.shapeAware || regional ? shapePlanner(pair, job.design ?? 'balanced') : undefined;
  const styled = new Map<Dot[], Composed>();
  function compose(state:State):State {
    const choices=state.choices.slice();
    for(const [i,choice] of choices.entries()){
      if(repeated[i]||choice.method==='locked')continue;
      let trial=cache.get(choice.dots);
      if(!trial){
        trial=composeChoice(regions[i]!.part,pair,choice);
        cache.set(choice.dots,trial);
      }
      if(!trial.layout)continue;
      if(choices.some((other,j)=>i!==j && trial.dots.some(p=>other.dots.some(q=>!fits(p,q,pair.gap+.00001)))))continue;
      choices[i]=trial;
    }
    // Finish H before balancing. An unavailable move must preserve H's row
    // decision and all other colours, including those later in the sequence.
    if (job.balanceRows) for (const [i, choice] of choices.entries()) {
      if (repeated[i] || choice.method === 'locked') continue;
      const { part } = regions[i]!;
      let next = balanced.get(choice.dots);
      if (!next) {
        const dots = balance(part, pair, choice.dots);
        next = dots === choice.dots ? choice : { ...choice, dots,
          layout: choice.layout ? choice.layout + '+balance' : 'balance',
          grade: assess(part, pair, probes(part, small.pitchMm), dots) };
        balanced.set(choice.dots, next);
      }
      if (next.dots === choice.dots) continue;
      const moved = next.dots;
      if (choices.some((other, j) => i !== j && moved.some((p, k) => other.dots.some(q => {
        if (!fits(p, q, pair.gap + .00001)) return true;
        const limit = (p.size.visible + q.size.visible) / 2 + 1.2;
        return dist(p, q) < limit && dist(p, q) + 1e-8 < dist(choice.dots[k]!, q);
      })))) continue;
      choices[i] = next;
    }
    if (job.structure) for (const [i, choice] of choices.entries()) {
      const copy = copies[i];
      const repeat = copy && choices[copy.j]!.dots.map(p => ({ ...p, ...copy.transform(p) }));
      const next = refineStructure(regions[i]!.part, pair, choice, repeat);
      if (next === choice || choices.some((other, j) => i !== j &&
        next.dots.some(p => other.dots.some(q => !fits(p, q, pair.gap + .00001))))) continue;
      choices[i] = next;
    }
    if (job.design) for (const [i, choice] of choices.entries()) {
      // Keep J's repeated components together, including copies that were
      // refitted to clipped borders and no longer have equal counts.
      if (copies[i] || copies.some(c => c?.j === i) || choice.method === 'locked') continue;
      let next = styled.get(choice.dots);
      if (!next) {
        next = designChoice(regions[i]!.part, pair, choice, job.design, job.adaptive || job.shapeAware || regional);
        styled.set(choice.dots, next);
      }
      const moved = next.dots;
      if (next === choice || choices.some((other, j) => i !== j &&
        moved.some(p => other.dots.some(q => !fits(p, q, pair.gap + .00001))))) continue;
      choices[i] = next;
    }
    if (job.character) for (const [i, choice] of choices.entries()) {
      if (copies[i] || copies.some(c => c?.j === i) || choice.method === 'locked') continue;
      let next = protectedChoices.get(choice.dots);
      if (!next) {
        next = protectCharacter(regions[i]!.part, pair, choice, targets[i]!);
        protectedChoices.set(choice.dots, next);
      }
      if (next === choice || choices.some((other, j) => i !== j &&
        next.dots.some(p => other.dots.some(q => !fits(p, q, pair.gap + .00001))))) continue;
      choices[i] = next;
    }
    const arranged = scene ? scene.arrange(choices) : choices;
    for (const refine of [shapeChoice, localChoice, continuous, flow, density, fitted, weighted, inner]) if (refine) for (const [i, choice] of arranged.entries()) {
      if (repeated[i] || copies[i] || copies.some(c => c?.j === i)) continue;
      const next = refine(regions[i]!.part, choice);
      if (next === choice || arranged.some((other, j) => i !== j &&
        next.dots.some(p => other.dots.some(q => !fits(p, q, pair.gap + .00001))))) continue;
      arranged[i] = next;
    }
    pairs?.(arranged);
    return { ...state, choices: arranged, dots: arranged.flatMap(c => c.dots) };
  }
  const finished = new Map<string, ReturnType<typeof assemble>>();
  const drafts = new Map<string, Composed[]>();
  function build(s?: State) {
    if (!s) return;
    if (scene && finished.has(s.key)) return finished.get(s.key);
    const final = job.compose ? compose(s) : s;
    if (job.portfolio) drafts.set(s.key, final.choices);
    const result = assemble(final, regions, pair, job.profile);
    if (scene) finished.set(s.key, result);
    return result;
  }
  const groups = alignedRuns(regions, small.pitchMm);
  const runs = groups.map(group => group.map(i => regions[i]!.part.id));
  // Treat a change in edge treatment within a run as one local style
  // violation. A serious coverage defect can still outweigh it. Preserve
  // the original geometric choice separately for visual comparison.
  const ranked = groups.length ? states.map(s => {
    const switches = groups.reduce((sum, group) => sum + group.filter((i, j) =>
      j > 0 && s.choices[i]!.method !== s.choices[group[j - 1]!]!.method).length, 0);
    return switches ? { ...s, worst: Math.max(s.worst, 1), error: s.error + switches * small.pitchMm ** 2 } : s;
  }).sort(rank) : states;
  // Compare complete, already compatible assignments. Bound the quality
  // loss for each region separately so a large patch cannot hide a lost tip.
  function styledWinner(pool: State[]) {
    const first = pool[0];
    if (!first || !job.design || job.design === 'balanced' || locks.length) return first;
    const open = job.design === 'elegant';
    const area = (s: State) => s.dots.reduce((sum,p) => sum + p.size.visible ** 2, 0);
    const start = area(first);
    let winner = first, best = 0;
    for (const candidate of pool.slice(1)) {
      if (candidate.choices.some((c,i) => {
        const ref = first.choices[i]!.grade;
        return c.grade.coverage < ref.coverage - (open ? .095 : .035) ||
          c.grade.worst > Math.max(1.2, ref.worst + (open ? .20 : .10)) ||
          c.grade.error > ref.error + (open ? .105 : .042);
      })) continue;
      const ratio = area(candidate) / start;
      if (open ? ratio > .975 || ratio < .62 : ratio < 1.025) continue;
      const quality = (candidate.error-first.error) / Math.max(1,regions.reduce((s,r)=>s+r.part.peak.area,0));
      const cost = quality + (open ? .58 : -.55) * (ratio - 1);
      if (cost < best) { best = cost; winner = candidate; }
    }
    return winner;
  }
  function select(pool: State[]) {
    const first = styledWinner(pool);
    return build(first && scene && !locks.length ? scene.prefer(first, pool) : first);
  }
  // Multi-colour boundary retries rely on the full ranking. Keep them intact.
  const only = active.length === 1 && !locks.length ? job.donorStock : undefined;
  let auto = only ? undefined : select(ranked);
  const required = only && only !== 'both' ? undefined : select(ranked.filter(s => s.mask === 3));
  const parts = regions.map(({ part, colour, options }) => ({
    id: part.id, colour, role: part.role, holes: part.holes,
    options: options.map(({ dots, ...record }) => ({ ...record, count: dots.length }))
  }));
  const most = (method: string) => states.filter(s => s.mask === 3 && s.choices.some(c => c.method === method))
    .sort((a, b) => b.choices.filter(c => c.method === method).length - a.choices.filter(c => c.method === method).length || rank(a, b))[0];
  const alternatives = {
    small: !only || only === 'small' ? build(states.find(s => s.mask === 1)) : undefined,
    large: !only || only === 'large' ? build(states.find(s => s.mask === 2)) : undefined,
    local: !only && groups.length ? build(states.find(s => s.mask === 3)) : undefined,
    core: only ? undefined : build(most('core')),
    detail: only ? undefined : build(most('detail'))
  };
  const proposals: Record<string,ReturnType<typeof assemble>> = {};
  const ranking: Rating[] = [];
  if (job.portfolio && scene && job.compose && auto && !locks.length) {
    const others = new Map<string,Composed[]>();
    for (const [key, draft] of Object.entries({required,...alternatives})) {
      if (draft && draft !== auto) others.set(key,drafts.get(draft.signature)!);
    }
    const skip = regions.map((_,i)=>!!copies[i]||copies.some(c=>c?.j===i));
    const previous = rankDrawings(drafts.get(auto.signature)!,others,regions,targets,skip,pair,job.design??'balanced');
    const result = job.rowPlan ? planRows(previous.proposals.get(previous.ranking[0]!.key)!,
      regions,targets,skip,pair,job.design??'balanced',scene.clearance) : previous;
    for (const [key, choices] of result.proposals) {
      proposals[key] = key === 'base' ? auto : assemble({
        choices, dots: choices.flatMap(c=>c.dots), key: 'portfolio/'+key
      }, regions, pair, job.profile);
    }
    ranking.push(...result.ranking);
    auto = proposals[ranking[0]!.key]!;
  }
  return {
    auto, required, alternatives, ranking, proposals, parts, runs, landmarks, spaces: scene?.spaces ?? [], warnings, conflicts: [...new Set(conflicts)],
    reason: !auto ? 'no-valid-candidate' : !required ? 'no-valid-mix' : undefined
  };
}
