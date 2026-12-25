import { models } from '../../../studio2/wardrobe';
import { lockedFillError } from '../changeGuard';
import { checkEditableProject, nice } from '../project';
import { parseCommand, type Edit } from './commands';
import { propose, type Context, type Proposal } from './propose';
import { findGuide } from './help';
import type { Taste } from './styleMemory';

export type Task = 'canvas' | 'style' | 'eyes' | 'legs' | 'hoodie' | 'memory';
// Preserve UTF-16 offsets so the sequence parser can slice the original lettering.
function maskLettering(text: string, preserveTargets = false) {
  return text.replace(/"[^"]+"|[“”][^”]+”|«[^»]+»|'[^']+'/gu, (s, offset: number) => {
    // Quoted targets ("ögonen") still describe a region. Only actual lettering
    // like "skriv …" should suppress a region in a later step.
    if (
      preserveTargets &&
      !/(?:skriv|lägg till text(?:en)?|skapa text(?:en)?)\s+(?:texten\s+)?$/iu.test(text.slice(0, offset))
    )
      return s;
    return '_'.repeat(s.length);
  });
}
export function studioTask(value: string): Task | undefined {
  const normalized = value.trim().toLowerCase().normalize('NFC');
  const t = maskLettering(normalized);
  if (
    /^(skriv|lägg till text(?:en)?|skapa text(?:en)?|generera|(?:skapa|rita) (en )?(ny )?(ai[- ]?)?bild|ai[- ]?bild)\b/.test(
      t
    )
  )
    return;
  const question = /^(hur |var |visa hur )/.test(t);
  if (question && /behåll|bevar|prioriter|detalj/.test(t) && findGuide(value)) return;
  if (/glöm|kom ihåg|spara|stilminne|minns|lär dig/.test(t) && /stil|smak|palett/.test(t)) return 'memory';
  if (/pinterest|inspirationsbild|stilreferens|i samma stil|analysera.*referens|tolka.*referens/.test(t))
    return 'style';
  // A local target must never fall through to the whole-layer colour command.
  if (
    /(?:^|[^\p{L}])(?:\p{L}*ögon\p{L}*|öga(?:t|ts)?|blicken|pupill(?:en|er|erna)?|iris(?:en|ar|arna)?)(?!\p{L})/u.test(
      maskLettering(normalized, true)
    )
  )
    return 'eyes';
  if (question) return;
  if (/(byxben|båda benen|längs benen|benen på jeans)/.test(t) && !/text|skriv/.test(t)) return 'legs';
  if (/hoodie|huvtröj/.test(t) && /hela|förslag|designa|idéer|stilar|alternativ|varianter|gör om/.test(t))
    return 'hoodie';
  if (
    /titta på|granska (?:min |hela )?design|analysera|förbättra (?:min |hela |det |design|motivet)|vad tycker|vad (?:ser|skulle) du|ser (?:konstigt|bra) ut|passar (?:färgerna|designen)|ge mig (?:råd|feedback)|designråd|min designstil/.test(
      t
    )
  )
    return 'canvas';
}

// Reparse each explicit step independently. Never hand model prose to the command parser.
export function explicitSteps(value: string) {
  const text = value.trim();
  if (/^(generera|ai[- ]?bild|(?:skapa|rita) (?:en )?(?:ny )?(?:ai[- ]?)?bild)/i.test(text)) return;
  const masked = maskLettering(text);
  // Preserve ordinary compound edits ("flytta 5 mm upp och gör den rosa")
  // when adjusting a pending proposal. Split extra verbs inside explicit series.
  const sequence = /[;\n]|\s(?:därefter|sedan|sen)[:,]?\s/iu.test(masked);
  const separator = sequence
    ? /\s*(?:[;\n]+(?:\s*(?:och\s+)?(?:därefter|sedan|sen)[:,]?\s+)?|[,.]?\s+(?:och\s+)?(?:därefter|sedan|sen)[:,]?\s+|,?\s+och\s+(?=(?:lägg till|skriv|skapa|rita|rotera|vrid|gör|flytta|byt|minska|öka|förstora|spegla|spegelvänd|rensa|ta bort)\s))\s*/gi
    : /,?\s+och\s+(?=(?:lägg till|skriv|skapa|rita|rotera|vrid)\s)/gi;
  if (/["”'«»“]/.test(masked)) {
    if (sequence || masked.search(separator) !== -1)
      throw Error('Kontrollera citattecknen runt texten innan du provar stegen igen.');
    return;
  }
  const parts = [];
  let start = 0;
  for (const match of masked.matchAll(separator)) {
    parts.push(text.slice(start, match.index));
    start = match.index + match[0].length;
  }
  if (!parts.length) return;
  parts.push(text.slice(start));
  if (parts.length > 6) throw Error('Välj högst sex steg åt gången.');
  return parts.map((label) => {
    const c = parseCommand(label);
    if (c.kind !== 'edit' || !label.trim() || studioTask(label))
      throw Error('Jag förstod inte steget ”' + label + '”. Dela upp önskemålet. Inget har ändrats.');
    return { label, edit: c.edit };
  });
}
export type Step = { id?: string; label: string; edit: Edit };
export async function composeSteps(ctx: Context, steps: Step[]): Promise<Proposal> {
  if (!steps.length || steps.length > 6 || ctx.region)
    throw Error('Välj hela lagret för en serie ändringar.');
  const notes = new Set<string>();
  let q: Proposal | undefined;
  for (const step of steps) {
    const next: Context = q ? { ...ctx, p: q.p, id: q.id, scene: q.scene } : ctx;
    q = await propose({ ...next, id: step.id ?? next.id }, step.edit);
    if (q.note) notes.add(q.note);
    if (q.blocked) throw Error(step.label + ' · ' + q.blocked);
  }
  if (!q) throw Error('Välj en ändring.');
  checkEditableProject(q.p);
  const blocked = lockedFillError(ctx.p, q.p, ctx.scene, q.scene);
  return {
    ...q,
    blocked,
    change: nice(ctx.scene.dots.length, 0) + ' → ' + nice(q.scene.dots.length, 0) + ' stenar på sidan',
    note: [...notes].join(' '),
  };
}

function distance(a: string, b: string) {
  const rgb = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
  const y = rgb(b);
  return Math.hypot(...rgb(a).map((x, i) => x - y[i]));
}

export function describeCanvas(ctx: Context, taste?: Taste) {
  const g = ctx.p.garment;
  return [
    models[g.model][0],
    g.side,
    g.tone,
    ctx.scene.dots.length + ' stenar',
    ctx.scene.vinyl.length + ' vinylformer',
    ctx.scene.errors.length + ' placeringsfel på den här sidan.',
    taste ? 'Önskad stil: ' + taste.words + ' ' + taste.palette.join(' ') : '',
  ]
    .filter(Boolean)
    .join(', ');
}

// A suggestion is an index into the current scene’s bounded list, never a
// model-created layer ID. Selectable changes are checked by the editor again.
export function canvasOptions(ctx: Context, taste?: Taste) {
  const entries = ctx.scene.entries
    .filter((e) => !e.layer.locked && !e.layer.hidden)
    .sort(
      (a, b) => Number(b.layer.id === ctx.id) - Number(a.layer.id === ctx.id) || b.dots.length - a.dots.length
    )
    .slice(0, 6);
  const choices: { step: Step; title: string; category: string }[] = [];
  const findings: string[] = [];
  for (const [i, e] of entries.entries()) {
    const l = e.layer,
      id = l.id,
      g = ctx.p.garment;
    const ident =
      'L' +
      (i + 1) +
      (id === ctx.id ? ' vald' : '') +
      ' ' +
      l.kind +
      ' ' +
      l.color +
      ' ' +
      Math.round(e.width) +
      'mm ' +
      (l.pair ? 'spegelpar' : l.x < ctx.scene.face.x ? 'vänster' : 'höger');
    const option = (label: string, edit: Edit, category: string) =>
      choices.push({
        step: { id, label: l.name + ' · ' + label, edit },
        title: ident + ' → ' + label,
        category: id + '-' + category,
      });
    const colors = [...(taste?.palette ?? []), '#ecf3ff', '#ff9ed4', '#f8ce77', '#342255'];
    const contrast = distance(l.color, g.tone);
    if (contrast < 95) findings.push(l.name + ' har en färg nära plaggets grundton.');
    const color = colors.find((c) => distance(c, g.tone) > 125 && distance(c, l.color) > 48);
    if (color)
      option((taste?.palette.includes(color) ? 'Min färg ' : 'Kontrast ') + color, { color }, 'color');
    if (l.kind === 'recipe' && l.recipe) {
      if (l.recipe.decoration !== 'none') option('Förenkla dekoren', { decor: 'none' }, 'decor');
      else option('Lägg till små stjärnor', { decor: 'stars' }, 'decor');
      if (l.recipe.detail !== 3) option('Förstärk detaljer', { detail: 3 }, 'detail');
      if (l.recipe.fill !== 'outline') option('Lättare kontur', { style: 'contour' }, 'style');
    } else if (l.material === 'stone' && !l.dots && (l.kind === 'text' || l.kind === 'shape')) {
      if (l.style !== 'flow') option('Följ formen', { style: 'flow' }, 'style');
      option(
        l.style === 'double' ? 'Enkel kontur' : 'Dubbel kontur',
        { style: l.style === 'double' ? 'contour' : 'double' },
        'style'
      );
    } else if (l.dots && e.local.length > 32) option('Ge 10 % mer luft', { keep: 0.9 }, 'density');
    if (l.kind !== 'fabric' && e.width > 50) option('Minska 8 %', { scale: 0.92 }, 'size');
    if (l.kind !== 'fabric' && e.width < 165) option('Öka 8 %', { scale: 1.08 }, 'size');
  }
  return { choices: choices.slice(0, 24), findings };
}

// Keep the explanation aligned with the exact operation the model picked.
// Free-form model prose can describe a different placement, colour or layer.
export function stepAdvice({ edit }: Step) {
  if (edit.decor === 'stars')
    return 'Små stjärnor runt motivet kan ge mer glitter utan att ändra dess placering.';
  if (edit.decor === 'none') return 'Prova utan dekor så att huvudformen syns tydligare.';
  if (edit.detail) return 'Prova fler detaljer för att framhäva linjerna i motivet.';
  if (edit.style === 'double') return 'En dubbel kontur ger silhuetten en tydligare kant.';
  if (edit.style === 'flow') return 'Låt raderna följa formen för att framhäva kurvorna.';
  if (edit.style) return 'En lättare kontur ger mer plats åt plaggets grundfärg.';
  if (edit.keep) return 'Prova ett glesare mönster och jämför de små detaljerna med originalet.';
  if (edit.scale)
    return edit.scale > 1
      ? 'Ett större motiv kan bli lättare att se på avstånd.'
      : 'Ett mindre motiv lämnar mer luft runt kanterna.';
  return 'Jämför den föreslagna färgen med originalet mot plaggets grundfärg.';
}

export function selectedSteps(choices: ReturnType<typeof canvasOptions>['choices'], indices: number[]) {
  const used = new Set<string>();
  const picked: Step[] = [];
  for (const n of indices) {
    const item = Number.isInteger(n) && choices[n - 1];
    if (!item || used.has(item.category)) continue;
    used.add(item.category);
    picked.push(item.step);
  }
  return picked.slice(0, 3);
}
