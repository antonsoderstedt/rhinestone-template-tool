import type { Drawing, Part } from '@/src/lib/rhinestone-engine/studio3/composition';
import { clamp } from '../../project';
import { hues, interpret, marksIn, parametric, type Plan } from './brief';
import { validateDrawing } from './composeClient';
import { alignedVariation } from './original';

function without(t: string) {
  const rule =
    /\b(?:utan |ta bort |inga |ingen |inget |hoppa över )([^.,;]+?)(?= men | med | och (?:ersätt|lägg|byt|sätt)|[.;,]|$)/g;
  const remove = [...t.matchAll(rule)].flatMap((m) => marksIn(m[1]));
  return { remove, rest: t.replace(rule, '') };
}
const finite = (v: number) => Math.round(clamp(v, 1, 100) * 10) / 10;
export function respect(drawing: Drawing, text: string, palette: string[]): Drawing {
  const t = text.toLowerCase(),
    { remove, rest } = without(t);
  const required = marksIn(rest).filter((kind) => !remove.includes(kind));
  const parts = drawing.parts.filter((p) => !remove.includes(p.kind));
  if (!/negativ|tomrum|tomt|lämna.*fri|öppning|utskur|tom yta|hål i/.test(t)) {
    if (parts.every((p) => p.kind === 'void'))
      throw Error('Bilden bestod bara av tomrum. Beskriv också vad som ska ligga runt.');
  } else if (!parts.some((p) => p.kind === 'void')) parts.push({ ...parametric('void'), w: 34, h: 34 });
  for (const kind of required) {
    if (parts.some((p) => p.kind === kind || (kind === 'flow' && p.kind === 'path'))) continue;
    if (parts.length === 10) break;
    parts.push(parametric(kind, parts.length));
  }
  if (!parts.length || parts.length > 10) throw Error('Använd mellan en och tio delar i mönstret.');
  const named = hues(rest.replace(/\S+\s+(?:vinyl|htv)\b/g, ''));
  const colors = named.length ? named : palette.length ? palette : drawing.palette;
  return validateDrawing({
    ...drawing,
    palette: colors,
    parts: parts.map((p, i) => {
      const adjust = { ...p, ink: colors.length === 1 ? 0 : p.ink % colors.length };
      if (named.length > 1 && parts.every((o) => o.ink === p.ink)) adjust.ink = i % colors.length;
      if (p.kind === 'field' && /all[ -]?over|heltäck|fulltäck/.test(t))
        Object.assign(adjust, { x: 50, y: 50, w: 100, h: 100 });
      if (p.kind === 'star' && /små stjärn/.test(t)) {
        adjust.w = Math.min(23, p.w);
        adjust.h = Math.min(22, p.h);
        adjust.count = Math.max(3, p.count);
      }
      if (p.kind === 'butterfly' && /större fjäril|stora fjäril/.test(t)) adjust.w = Math.max(48, p.w);
      if (/dubbel.*kontur/.test(t)) adjust.fill = 'double';
      return adjust;
    }),
  });
}
export function vary(source: Plan, index: number): Plan {
  if (!index) return source;
  const seed = 1 + ((source.seed + index * 7919) % 999997);
  if (source.drawing.parts.length > 1 && source.drawing.parts.every((p) => p.points)) {
    return {
      ...source,
      seed,
      keep: undefined,
      drawing: { ...source.drawing, parts: alignedVariation(source.drawing.parts, index) },
    };
  }
  let state = seed;
  const unit = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const mod = () => unit() * 2 - 1;
  const parts = source.drawing.parts.map((p): Part => {
    const stretch = ['flow', 'scatter', 'field', 'path', 'spiral', 'radial'].includes(p.kind);
    const w = finite(p.w * (1 + mod() * 0.24)),
      h = finite(p.h * (1 + mod() * 0.12));
    const x = clamp(p.x + mod() * 24, w / 2, 100 - w / 2),
      y = clamp(p.y + mod() * 16, h / 2, 100 - h / 2);
    return {
      ...p,
      x,
      y,
      w,
      h,
      turns: clamp(p.turns + Math.round(mod() * 3), 1, 12),
      tilt: clamp(p.tilt + mod() * (stretch ? 7 : 36), -180, 180),
      count: stretch ? 1 : clamp(p.count + Math.round(mod() * 2), 1, 9),
      ...(p.points
        ? {
            points: p.points.map(
              ([a, b]) =>
                [clamp(Math.round(a + mod() * 13), 0, 100), clamp(Math.round(b + mod() * 13), 0, 100)] as [
                  number,
                  number,
                ]
            ),
          }
        : {}),
    };
  });
  return { ...source, keep: undefined, seed, drawing: { ...source.drawing, parts } };
}
// Handle exact edits independently of the language model. Never re-imagine the
// rest of an accepted outline to adjust only the inventory or replace a mark.
export function refine(
  plan: Plan,
  value: string,
  previousCount?: number,
  existingCount = 0
): Plan | undefined {
  const t = value.trim().toLowerCase(),
    settings = interpret(value, plan.settings);
  let parts = plan.drawing.parts;
  let palette = plan.drawing.palette;
  const swap = t.match(
    /(?:byt(?: ut)?|ersätt|ta bort) (.+?) (?:och ersätt (?:dem |den )?med|mot|till|med) (.+)/
  );
  let edited = false;
  if (swap && marksIn(swap[1]).length && marksIn(swap[2]).length) {
    const from = marksIn(swap[1]),
      to = marksIn(swap[2])[0];
    if (!parts.some((p) => from.includes(p.kind)))
      throw Error('Jag hittar inte den delen i skissen. Välj ett motiv som syns.');
    parts = parts.map((p) =>
      from.includes(p.kind)
        ? {
            ...p,
            kind: to,
            points: undefined,
            ...(/små|mindre/.test(swap[2]) ? { w: finite(p.w * 0.55), h: finite(p.h * 0.55) } : {}),
          }
        : p
    );
    edited = true;
  } else {
    const { remove, rest } = without(t);
    if (remove.length) {
      parts = parts.filter((p) => !remove.includes(p.kind));
      edited = true;
      if (!parts.length) throw Error('Alla delar skulle försvinna. Be mig ersätta dem i stället.');
    }
    const add = rest.match(/lägg (?:även )?till (.+)/);
    if (add && !marksIn(add[1]).length) return;
    if (add && marksIn(add[1]).length) {
      parts = [...parts, ...marksIn(add[1]).map((k, i) => parametric(k, parts.length + i))];
      edited = true;
    }
  }
  const percent = t.match(/(\d+)\s*(?:%|procent)\s*(?:färre|mindre antal)/);
  if (percent && previousCount) {
    if (Number(percent[1]) >= 100) throw Error('Välj en minskning under 100 procent.');
    const reduced = Math.max(1, Math.floor(previousCount * (1 - Number(percent[1]) / 100)));
    settings.budget = Math.min(settings.budget, reduced + (settings.total ? existingCount : 0));
  }
  const colors = hues(t.replace(/\S+\s+(?:htv|vinyl)/g, ''));
  const colorGroups = without(t)
    .rest.split(/\s+och\s+|[,.;]/)
    .map((segment) => ({ marks: marksIn(segment), colors: hues(segment) }))
    .filter((g) => g.marks.length && g.colors.length === 1);
  let accents = plan.accents;
  const right = /höger|högra/.test(t),
    left = /vänster|vänstra/.test(t);
  if (colors.length && (right || left) && !edited && plan.settings.hand === 'both') {
    if (right === left || colors.length !== 1)
      throw Error('Ändra färg på en sida i taget, till exempel ”Gör högra benet rosa”.');
    const hand = right ? 'right' : 'left';
    settings.hand = 'both';
    settings.target = plan.settings.target;
    const marks = marksIn(t);
    const targets = parts.filter((p) => !marks.length || marks.includes(p.kind));
    if (!targets.length) throw Error('Den delen finns inte i skissen.');
    const selected = { ...accents?.[hand] };
    for (const part of targets) selected[part.kind] = colors[0];
    accents = { ...accents, [hand]: selected };
    edited = true;
  } else if (colorGroups.length > 1) {
    for (const group of colorGroups) {
      if (!parts.some((p) => group.marks.includes(p.kind))) return;
      const color = group.colors[0];
      if (!palette.includes(color)) palette = [...palette, color];
      if (palette.length > 5) throw Error('Paletten är full. Byt en färg först.');
      parts = parts.map((p) => (group.marks.includes(p.kind) ? { ...p, ink: palette.indexOf(color) } : p));
    }
    edited = true;
  } else if (colors.length) {
    const target = marksIn(without(t).rest);
    const specific = target.length > 0;
    if (specific) {
      if (!parts.some((p) => target.includes(p.kind))) return;
      const index = palette.indexOf(colors[0]);
      if (index < 0 && palette.length === 5) throw Error('Paletten är full. Byt en färg först.');
      if (index < 0) palette = [...palette, colors[0]];
      parts = parts.map((p) => (target.includes(p.kind) ? { ...p, ink: palette.indexOf(colors[0]) } : p));
    } else palette = colors;
    edited = true;
  }
  if (colors.length && accents && accents === plan.accents) {
    const targets = marksIn(without(t).rest);
    if (!targets.length) accents = undefined;
    else {
      const next = { left: { ...accents.left }, right: { ...accents.right } };
      for (const kind of targets) {
        delete next.left[kind];
        delete next.right[kind];
      }
      accents = next;
    }
  }
  if (!edited && JSON.stringify(settings) === JSON.stringify(plan.settings)) return;
  return { ...plan, accents, drawing: validateDrawing({ ...plan.drawing, palette, parts }), settings };
}
