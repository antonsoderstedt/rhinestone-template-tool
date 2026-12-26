import { assemble } from '../../scene';
import type { Project, Point } from '../../project';
import { models } from '../../../../studio2/wardrobe';
import { base, localCall } from '../../ideas/ideas';
import { generate } from '../../ideas/pictures';
import { productionPlan } from '../../export';
import type { Context } from '../propose';
import type { Taste } from '../styleMemory';
import { resolveAreas } from './areas';
import { composeDrawing } from './composeClient';
import { interpret, manualDrawing, marksIn, hues, parametric, type Settings, type Plan } from './brief';
import { refine, respect, vary } from './revise';
import { createDesign, guardFor } from './compose';
import { needsContour, petalDrawing, petalRequest } from './original';

export type Engine = 'local' | 'manual' | 'picture' | 'curves';
type Side = Project['garment']['side'];
export type Step = {
  base: Plan;
  index: number;
  label: string;
  idea: string;
  engine: Engine;
  sourceSide?: Side;
};
export type Journey = { source: Context; steps: Step[] };
// Only the exact, unmodified project may continue a committed proposal. Never
// overwrite edits made since acceptance, even after a tool or project switch.
const saved = new WeakMap<Project, Journey>();
export const lastDrawing = (p: Project) => saved.get(p);
function fromSide(ctx: Context, side?: Side) {
  if (!side || ctx.p.garment.side === side) return ctx;
  const p = { ...ctx.p, garment: { ...ctx.p.garment, side } };
  return { ...ctx, p, scene: assemble(p) };
}
export function saveDrawing(p: Project, journey: Journey) {
  const { source } = journey;
  if (source.p.garment.side === p.garment.side) {
    saved.set(p, journey);
    return;
  }
  // New strokes start on the approved side. Existing steps keep the face on
  // which "current", a hand-drawn trace or a two-sided allocation was resolved.
  const steps = journey.steps.map((s) =>
    s.sourceSide ? s : { ...s, sourceSide: source.p.garment.side }
  );
  saved.set(p, { steps, source: fromSide(source, p.garment.side) });
}
export function proposeDrawing(ctx: Context, step: Step) {
  const plan = vary(step.base, step.index);
  const q = createDesign(fromSide(ctx, step.sourceSide), plan);
  const output = productionPlan(q.p);
  if (output.errors.length && !q.blocked) q.blocked = output.errors[0];
  return { q, plan, step, sheets: output.sheets.length };
}
export type Preview = ReturnType<typeof proposeDrawing>;
export function record(steps: Step[], next: Step, variant = false) {
  // A raster includes raw pixels. Keep just two distinct illustrations in the session.
  const kept = variant ? steps.slice(0, -1) : steps;
  const seen = new Set<Plan['art']>();
  return [...kept, next]
    .reverse()
    .filter((s) => {
      if (!s.base.art) return true;
      seen.add(s.base.art);
      return seen.size <= 2;
    })
    .slice(0, 12)
    .reverse();
}
type Input = {
  prompt: string;
  ctx: Context;
  settings: Settings;
  trace?: Point[];
  zone?: string;
  taste?: Taste;
  previous?: Preview;
  engine: Engine;
  translate?: boolean;
  fresh?: boolean;
  exactOnly?: boolean;
  seed: number;
};
export async function sketch(input: Input, signal: AbortSignal): Promise<Step> {
  const prior = input.previous;
  const side = prior?.step.sourceSide;
  if (!side || input.trace || input.settings.side !== prior.plan.settings.side || (input.fresh && !prior.plan.trace))
    return makeStep(input, signal);
  // A refinement inherits the geometry of its source, including the original
  // order of sides for a shared stone budget. A new trace uses the current face.
  const step = await makeStep({ ...input, ctx: fromSide(input.ctx, side) }, signal);
  return { ...step, sourceSide: side };
}
async function makeStep(input: Input, signal: AbortSignal): Promise<Step> {
  const { ctx, taste, engine, seed, zone, fresh } = input;
  const prompt = input.prompt.trim(),
    prior = input.previous;
  const previous = fresh ? undefined : prior;
  const target = input.settings.target;
  const trace = input.trace ?? (target === prior?.plan.settings.target ? prior.plan.trace : undefined);
  const prev = previous?.plan;
  const structuralFreehand = engine === 'curves' && /lägg (?:även )?till |ersätt |byt (?:ut )?/i.test(prompt);
  const edited =
    prev && prompt && !structuralFreehand
      ? refine(
          { ...prev, settings: input.settings },
          prompt,
          previous.q.count,
          previous.q.stats.total - previous.q.count
        )
      : undefined;
  const settings = edited?.settings ?? interpret(prompt, input.settings);
  // A hand-drawn boundary takes precedence over garment nouns in the prompt.
  if (trace && (target === 'lasso' || target === 'sketch')) {
    if (settings.side !== 'current' && settings.side !== ctx.p.garment.side)
      throw Error('Markeringen gäller bara den sida du ritade på.');
    settings.target = target;
    settings.hand = 'both';
    settings.side = 'current';
  }
  if (
    prev?.art &&
    prompt &&
    (!edited ||
      settings.fade !== prev.settings.fade ||
      settings.density !== prev.settings.density ||
      /ta bort|ersätt|lägg till|byt ut/i.test(prompt))
  )
    throw Error(
      'Illustrationen är en bild. Ändra bredd, färg, storlek, antal eller placering. Välj Ny skiss för ett annat motiv.'
    );
  const area = settings.target === 'lasso' || settings.target === 'sketch';
  const coordinates = { settings, trace: area ? trace : undefined, zone };
  if (prev && (!prompt || edited)) {
    const plan = edited ?? prev;
    if (plan.art && edited && JSON.stringify(plan.drawing.parts) !== JSON.stringify(prev.drawing.parts))
      throw Error('En illustration är ett enda bildmotiv. Välj Ny skiss för att rita om den.');
    const drawing =
      !prompt && taste?.palette.length ? { ...plan.drawing, palette: taste.palette } : plan.drawing;
    return {
      base: {
        ...plan,
        ...coordinates,
        accents: !prompt && taste?.palette.length ? undefined : plan.accents,
        drawing,
        keep:
          !prev.art &&
          settings.material === 'stone' &&
          !input.trace &&
          (settings.total ? previous.q.stats.total : previous.q.count) <= settings.budget &&
          JSON.stringify({
            ...prev.settings,
            asym: settings.asym,
            budget: settings.budget,
            total: settings.total,
          }) === JSON.stringify(settings)
            ? previous.q.positions?.filter((o) => !o.right || prev.settings.asym === settings.asym)
            : undefined,
      },
      index: 0,
      label: prompt || 'Ändrade inställningar',
      idea: previous.step.idea,
      engine: previous.step.engine,
    };
  }
  if (input.exactOnly) throw Error('Skissen har redan den inställningen. Prova ett annat råd.');
  if (!prompt) throw Error('Beskriv vad du vill skapa först.');
  if (prompt.length > 600) throw Error('Använd högst 600 tecken.');
  const palette = taste?.palette ?? [];
  signal.throwIfAborted();
  // Catch missing garment areas before translation, diffusion or a language
  // model call. Validate both requested sides even when one is off screen.
  const garment = ctx.p.garment;
  const side = settings.side === 'both' || settings.side === 'current' ? garment.side : settings.side;
  const panel = (face: typeof side) =>
    resolveAreas(
      { ...ctx, zone, p: { ...ctx.p, garment: { ...garment, side: face } } },
      { target: settings.target, hand: settings.hand, trace, guard: guardFor(settings, zone) }
    );
  const areas = panel(side);
  if (settings.side === 'both') panel(side === 'front' ? 'back' : 'front');
  if (engine === 'picture') {
    if (settings.material !== 'stone' || settings.sizes.length !== 1)
      throw Error('För illustrationer, välj strass och en stenstorlek.');
    let subject = prompt;
    if (input.translate) {
      const response = await localCall('text', signal, { prompt, imageOnly: true, recipe: base });
      if (!response.imagePrompt?.trim())
        throw Error('Kunde inte översätta. Avmarkera Översätt eller försök igen.');
      subject = response.imagePrompt;
    }
    signal.throwIfAborted();
    const picture = await generate(
      signal,
      (subject + (taste?.words ? ', ' + taste.words : '')).slice(0, 600),
      'line',
      55
    );
    signal.throwIfAborted();
    const color =
      hues(
        prompt
          .toLowerCase()
          .replace(/(?:svart|vit|black|white)\w*\s+(?:bakgrund|linj\w*|kontur\w*|background|line\w*)/g, '')
      )[0] ??
      palette[0] ??
      '#ecf3ff';
    return {
      base: {
        ...coordinates,
        seed,
        art: picture.image,
        tone: picture.initial && { invert: picture.initial.invert, threshold: picture.initial.threshold },
        drawing: { title: 'Illustration', palette: [color], parts: [parametric('field')] },
      },
      engine,
      index: 0,
      label: prompt,
      idea: prompt,
    };
  }
  if (engine === 'manual' && !prev && petalRequest(prompt) && areas.length) {
    const named = hues(prompt.toLowerCase());
    const drawing = petalDrawing(
      prompt,
      seed,
      named.length ? named : palette,
      (settings.width ?? areas[0].w) / areas[0].h
    );
    return {
      base: { ...coordinates, seed, drawing, manual: 'regular' },
      engine,
      index: 0,
      label: prompt,
      idea: prompt,
    };
  }
  const context = [
    'Motivord: ' + marksIn(prompt.toLowerCase()).join(', '),
    models[garment.model][0] + ' ' + garment.size + ' ' + settings.side + ' ' + side,
    'One composition per panel, repeated automatically. ' +
      areas
        .map(
          (a) =>
            a.label +
            ' ' +
            Math.round(settings.width ?? a.w) +
            ' x ' +
            Math.round(a.h) +
            'mm' +
            (a.guide ? ' along guide' : '')
        )
        .join(', '),
    settings.material === 'stone'
      ? ''
      : settings.material === 'hybrid'
        ? 'Include a closed focal shape for vinyl plus crystals.'
        : 'Closed shapes only for vinyl.',
    settings.sizes.join('/') + ' ' + settings.budget + ' stones. Fade: ' + settings.fade,
    ctx.scene.dots.length + ' existing stones, protected automatically.',
  ]
    .join(' ')
    .slice(0, 1500);
  if (engine === 'manual' && prev)
    throw Error('Jag kan ändra färg, form och antal lokalt. Välj Ny skiss om du vill börja om.');
  const addition = prev && /lägg (?:även )?till /i.test(prompt);
  const nouns = marksIn(prompt.toLowerCase());
  // Unknown subjects require original contours. Also offer an explicit
  // pen-only mode for requests that contain familiar decoration words.
  const freehand =
    engine === 'curves' ||
    (engine === 'local' && (!prev || addition) && (!nouns.length || needsContour(prompt)));
  const drawing =
    engine === 'manual'
      ? manualDrawing(prompt, palette)
      : await composeDrawing(
          {
            prompt,
            context,
            seed,
            option: fresh ? ((prior?.step.index ?? 0) % 4) + 2 : 1,
            style: taste?.words,
            palette,
            previous: addition ? undefined : prev?.drawing,
            freehand,
          },
          signal
        );
  signal.throwIfAborted();
  let adjusted = freehand
    ? {
        ...drawing,
        palette: hues(prompt.toLowerCase()).length
          ? hues(prompt.toLowerCase())
          : palette.length
            ? palette
            : drawing.palette,
      }
    : respect(drawing, prompt, palette);
  if (addition) {
    const colors = [...new Set([...prev.drawing.palette, ...adjusted.palette])];
    if (colors.length > 5 || prev.drawing.parts.length + adjusted.parts.length > 10)
      throw Error('För många färger eller delar. Godkänn den första skissen och skapa tillägget separat.');
    const added = adjusted.parts.map((part) => ({
      ...part,
      ink: colors.indexOf(adjusted.palette[part.ink % adjusted.palette.length]),
    }));
    const original = prev.drawing.parts.map((part) => ({
      ...part,
      ink: colors.indexOf(prev.drawing.palette[part.ink % prev.drawing.palette.length]),
    }));
    adjusted = { ...adjusted, palette: colors, parts: [...original, ...added] };
  }
  return {
    base: {
      ...coordinates,
      drawing: adjusted,
      seed: addition ? prev.seed : seed,
      accents: addition ? prev.accents : undefined,
      keep:
        addition && JSON.stringify(prev.settings) === JSON.stringify(settings) && !input.trace
          ? previous.q.positions
          : undefined,
    },
    engine,
    index: 0,
    label: prompt,
    idea: prompt,
  };
}
