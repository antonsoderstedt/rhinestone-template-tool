// Only errors constructed from our own messages may be shown by the local bridge.
export class AtelierInputError extends Error {
  code = 'invalid_input';
}

// A percentage belongs to a local instruction. In particular, "behåll bredden"
// must not change the target of "minska antalet stenar med 20 %".
function relativeChanges(text, current) {
  const values = {};
  const clauses = text.split(
    /[,;!\n]|\.(?!\d)|\b(?:men|och|samt|but|and)\b|\s+(?=(?:minska|sänk|öka|höj|behåll|reduce|increase|keep)\b)/u
  );
  for (const clause of clauses) {
    const percent = clause.match(/([+-]?\d+(?:\.\d+)?)\s*(?:procent|percent|%)/);
    if (!percent) continue;
    const smaller =
      /mindre|minska|sänk|färre|smalare|billigare|lägre|smaller|narrower|reduce|fewer|less/.test(clause);
    const change = Number(percent[1]) / 100;
    const stones =
      /färre|fler|billigare|fewer/.test(clause) ||
      (/stenar|antalet|stones|budget/.test(clause) &&
        !/smalare|bredare|wider|narrower|vingar|bredd|wings|width/.test(clause));
    const target = stones ? 'budget' : 'width';
    const amount = current[target] * (1 + (smaller ? -Math.abs(change) : change));
    // Treat tiny floating-point errors at the 40/220/1500 boundaries as
    // integer results. Explicit out-of-range values are still rejected.
    values[target] = Math.abs(amount - Math.round(amount)) < 1e-8 ? Math.round(amount) : amount;
  }
  return values;
}

// Production settings belong to the recipe. A model can echo them even if
// asked to omit them, which gives SDXL numbers and lettering to draw.
export function artworkDescription(text) {
  return text
    .replace(
      /\b(?:(?:up to|at most|maximum of|max(?:imum|imalt)?|högst|upp till|width of|bredd på)\s+)?\d+(?:[.,\u00a0\u202f ]\d+)?\s*(?:rhinestones?|stones?|stenar|mm|cm|millimet(?:er|re)s?|centimet(?:er|re)s?)\b(?:\s+(?:wide|bred))?/gi,
      ''
    )
    .replace(/\b(?:up to|at most|högst|max(?:imum|imalt)?)\s+\d+\s*(?=ss\s*-?\s*\d)/gi, '')
    .replace(/\bss\s*-?\s*\d+\b/gi, '')
    .replace(
      /\b(?:with\s+)?\d+(?:[.,]\d+)?\s*(?:%|percent|procent)\s+(?:fewer|more|less|färre|fler)\s+(?:rhinestones?|stones?|stenar)\b/gi,
      ''
    )
    .replace(/\s+/g, ' ')
    .replace(/\s*[,;]\s*(?:[,;]\s*)*/g, ', ')
    .replace(/^[ .,]+|[ .,]+$/g, '')
    .replace(/\s+(?:with|med|and|och)$/i, '')
    .trim();
}

// Explicit limits take precedence over relative changes and model suggestions.
export function dimensionChanges(prompt, current) {
  const size = prompt.match(/\bss\s*-?\s*(\d+)\b/i);
  const text = prompt
    .toLowerCase()
    // Keep "200 SS6" as a count and "SS6 100 stenar" as two distinct numbers.
    .replace(/\bss\s*-?\s*\d+\b/g, 'ss')
    .replace(/\b(\d{1,3})(?:[ \u00a0\u202f]\d{3})+\b/g, (value) => value.replace(/\s/g, ''))
    .replace(/(\d),(?=\d)/g, '$1.');
  const length = text.match(/(?<![\w.])(-?\d+(?:\.\d+)?)\s*(cm|mm|centimeter|millimeter)\b/);
  const limit = text.match(
    /\b(?:max(?:imalt)?|högst|upp till|(?:sten)?budget(?:en)?|under)\s*(?:på\s*|:\s*)?(-?\d+)\b(?!\.\d|\s*(?:mm|cm|millimeter|centimeter|%|procent|percent))/
  );
  // "2 st fjärilar" counts motifs. A trailing "300 st" can be a stone count.
  const count = text.match(
    /(?<![\w.])(-?\d+(?:\.\d+)?)\s*(?:stenar|stones?|strass|st(?=\s*(?:[,;.!?]|$))|ss)\b/
  );
  const changes = relativeChanges(text, current);
  if (length) changes.width = Number(length[1]) * (length[2].startsWith('c') ? 10 : 1);
  if (limit) changes.budget = Number(limit[1]) - (limit[0].startsWith('under') ? 1 : 0);
  else if (count) changes.budget = Number(count[1]);
  if (size) changes.ss = 'SS' + size[1];
  return changes;
}

export const imageLimits = { width: 1200, budget: 40000 };

export function dimensions(prompt, current, imageOnly = false) {
  const { width, budget, ss } = { ...current, ...dimensionChanges(prompt, current) };
  validateDimensions({ width, budget, ss, pair: current.pair }, imageOnly);
  return { width: Math.floor(width + 1e-8), budget: Math.floor(budget + 1e-8), ss };
}

export function validateDimensions({ width, budget, ss, pair }, imageOnly = false) {
  if (!['SS6', 'SS10', 'SS16'].includes(ss))
    throw new AtelierInputError('Välj stenstorlek SS6, SS10 eller SS16.');
  if (imageOnly === true) {
    if (!Number.isFinite(width) || width < 40 || width > imageLimits.width)
      throw new AtelierInputError('Välj en bildbredd mellan 40 och 1 200 mm.');
    if (!Number.isFinite(budget) || budget < 40 || budget > imageLimits.budget)
      throw new AtelierInputError('Välj en stenbudget mellan 40 och 40 000.');
    return;
  }
  const min = pair ? 86 : 40;
  if (!Number.isFinite(width) || width < min || width > 220)
    throw new AtelierInputError(
      pair ? 'Välj en bredd mellan 86 och 220 mm för ett spegelpar.' : 'Välj en bredd mellan 40 och 220 mm.'
    );
  if (!Number.isFinite(budget) || budget < 40 || budget > 1500)
    throw new AtelierInputError('Välj en stenbudget mellan 40 och 1 500.');
}
