import { buildArtworkLayers } from '@/src/lib/rhinestone-engine/artwork/layers';
import { planSizes } from '@/src/lib/rhinestone-engine/artwork/sizePilot';
import { importSvgArtwork } from '@/src/lib/rhinestone-engine/svg/svgImport';
import { autoProject, type Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';
import { proof, verifyProof } from '@/src/lib/rhinestone-engine/exportQa/autoProof';
import { rules } from './protocol';

export function negative(guided = false, compose = false, balanceRows = false, structure = false, design?: Recipe['design'], character = false, scene = false, portfolio = false, rowPlan = false) {
  const rows: { name: string; blocked: boolean; reason: string }[] = [];
  function check(name: string, expected: RegExp, fn: () => void) {
    try { fn(); rows.push({ name, blocked: false, reason: 'Inget stopp' }); }
    catch (e) { const reason = String(e); rows.push({ name, blocked: expected.test(reason), reason }); }
  }
  for (const [i, width] of [2.7, 3, 3.3].entries()) {
    const source = '<svg><circle r="1.5"/></svg>';
    const job = { guided, compose, balanceRows, structure, design, character, scene, portfolio, rowPlan, artwork: buildArtworkLayers(importSvgArtwork(source).shapes, { widthMm: width }), small: 'SS6', large: 'SS10', profile: rules.profile } as const;
    const recipe: Recipe = { name: 'N' + i, source, width, pair: ['SS6', 'SS10'], mode: 'auto', profile: rules.profile };
    const plan = planSizes(job);
    if (plan.auto?.template.stones.length !== 1) throw Error('Control has to support one stone');
    const stone = plan.auto.template.stones[0]!;
    const p = autoProject(recipe, [stone], 'auto');
    verifyProof(p, proof(p));
    const locked = { ...p, geometry: [stone.id] };
    check('Båda storlekar på ' + width + ' mm', /storlekskravet/, () => {
      if (plan.required) return;
      proof({ ...locked, recipe: { ...recipe, mode: 'both' } });
    });
    const twin = { ...stone, id: 'second', center: { ...stone.center, x: stone.center.x + i * .4 } };
    check('Låsta hål med avstånd ' + (i * .4) + ' mm', /Conflicting or unavailable locked stones/, () => {
      planSizes({ ...job, locks: [stone, twin] });
    });
    check('Otillåten låst storlek ' + (i + 1), /storlekskravet/, () => {
      proof({ ...locked, recipe: { ...recipe, pair: [(['SS12', 'SS16', 'SS8'] as const)[i]!, 'SS20'] } });
    });
    check('Skyddad öppning ' + (i + 1), /skyddad öppning/, () => {
      proof({ ...locked, openings: [{ ...stone.center, part: '1', radius: .5 + i }] });
    });
  }
  return rows;
}
