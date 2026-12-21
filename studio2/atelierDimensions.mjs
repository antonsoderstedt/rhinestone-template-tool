// Only explicit instructions may override the physical settings, even if an AI response disagrees.
export function dimensions(prompt, current) {
  let { width, budget, ss } = current;
  const length = prompt.match(/\b(\d+(?:[.,]\d+)?)\s*(cm|mm|centimeter|millimeter)\b/i);
  const limit = prompt.match(
    /\b(?:max(?:imalt)?|högst|upp till|budget|under)\s*(?:på\s*)?(\d+)\b(?![.,]\d|\s*(?:mm|cm|millimeter|centimeter|%|procent|percent))/i
  );
  const size = prompt.match(/\bss\s*-?\s*(\d+)\b/i);
  const count = prompt.replace(/\bss\s*-?\s*\d+\b/gi, 'SS').match(/\b(\d+)\s*(?:stenar|stones?|strass|st|ss)\b/i);
  const percent = prompt.match(/(\d+(?:[.,]\d+)?)\s*(?:procent|percent|%)/i);
  if (percent) {
    const change = Number(percent[1].replace(',', '.')) / 100;
    const smaller = /mindre|minska|färre|smalare|billigare|lägre|smaller|narrower|reduce|fewer|less/i.test(prompt);
    const factor = 1 + (smaller ? -change : change);
    if (/stenar|stones|budget|billigare/i.test(prompt) && !/vingar|bredd|wings|width/i.test(prompt))
      budget *= factor;
    else width *= factor;
  }
  if (length) width = Number(length[1].replace(',', '.')) * (/^c/i.test(length[2]) ? 10 : 1);
  if (limit) budget = Number(limit[1]) - (/^under/i.test(limit[0]) ? 1 : 0);
  else if (count) budget = Number(count[1]);
  if (size) ss = 'SS' + size[1];
  if (
    !['SS6', 'SS10', 'SS16'].includes(ss) ||
    !Number.isFinite(width) ||
    !Number.isFinite(budget) ||
    width < 40 ||
    width > 220 ||
    budget < 40 ||
    budget > 1500
  )
    throw new Error('Kontrollera mått, stenstorlek och stenbudget.');
  return { width: Math.floor(width + 1e-8), budget: Math.floor(budget + 1e-8), ss };
}
