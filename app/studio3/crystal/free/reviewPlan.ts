import { onMac } from '../../ideas/ideas';
import { garmentView, reviewImage } from '../visionClient';
import { markNames } from './brief';
import type { Result } from './compose';

const choices = {
  fewer: { group: 'density', text: '20 % färre stenar', label: 'Prova 20 % färre stenar' },
  denser: { group: 'density', text: 'Gör mönstret tätare', label: 'Prova tätare mönster' },
  up: { group: 'fade', text: 'Glesare uppåt', label: 'Prova glesare uppåt' },
  down: { group: 'fade', text: 'Glesare nedåt', label: 'Prova glesare nedåt' },
  centre: { group: 'fade', text: 'Tona från mitten', label: 'Prova toning från mitten' },
} as const;
type Option = (typeof choices)[keyof typeof choices];

// Only additions on the pictured side can justify suggesting a change.
// Keep the local parser's exact wording separate from model-generated prose.
function optionsFor(result: Result) {
  const layers = result.added.filter(
    (l) => l.side === result.p.garment.side && l.kind === 'dots' && !l.hidden && !l.locked && l.dots?.length
  );
  const options: Option[] = [];
  if (!layers.length) return options;
  if (result.count > 1) options.push(choices.fewer);
  if (layers.some((l) => !l.name.startsWith('Illustration · '))) options.push(choices.denser);
  const broad = [markNames.flow, markNames.path, markNames.field, markNames.scatter];
  if (layers.some((l) => broad.some((name) => l.name.startsWith(name + ' · '))))
    options.push(choices.up, choices.down, choices.centre);
  return options;
}

function sentence(value: unknown) {
  if (typeof value !== 'string') return '';
  return value
    .slice(0, 260)
    .replace(/[\p{Cc}\p{Cf}<>]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function reviewPlan(result: Result, signal: AbortSignal) {
  signal.throwIfAborted();
  if (!onMac()) throw Error('Bildgranskning kräver den lokala studion.');
  const options = optionsFor(result);
  const reference = await garmentView(result.p, result.scene, signal);
  signal.throwIfAborted();
  const answer = await reviewImage(
    {
      mode: 'canvas',
      reference,
      prompt: 'Beskriv hur motivet är placerat och ge ett råd om balans, kontrast eller fria ytor i förslaget.',
      context: result.p.garment.side === 'front' ? 'Förslag på framsidan.' : 'Förslag på baksidan.',
      choices: options.map((option) => option.text),
    },
    signal
  );
  signal.throwIfAborted();
  const observation = sentence(answer?.observation);
  const advice = sentence(answer?.advice);
  if (!observation || !advice) throw Error('Bildgranskningen saknade ett tydligt svar.');

  // Bind one-based choices to this request, dropping conflicting alternatives.
  const selected: Option[] = [];
  if (Array.isArray(answer.picks)) {
    for (const pick of answer.picks) {
      if (!Number.isInteger(pick) || pick < 1 || pick > options.length) continue;
      const option = options[pick - 1];
      if (!selected.some((s) => s.group === option.group)) selected.push(option);
    }
  }
  return { observation, advice, options: selected };
}
