import type { SvgToolState } from '../EditorState';
import type { Recipe } from '@/src/lib/rhinestone-engine/project/autoProject';

// Keep the comparison engine's two ordered candidates. Only the requested
// candidate can leave the editor when stock is limited to one size.
export function autoInventory(tool: Pick<SvgToolState, 'autoPolicy' | 'autoPair'>): Pick<Recipe, 'pair' | 'mode'> {
  const policy = tool.autoPolicy ?? 'auto';
  const pair = (tool.autoPair ?? 'SS6+SS10').split('+') as Recipe['pair'];
  if (policy === 'auto' || policy === 'both') return { pair, mode: policy };
  if (policy === pair[0]) return { pair, mode: 'small' };
  if (policy === pair[1]) return { pair, mode: 'large' };
  return policy === 'SS6' || policy === 'SS8'
    ? { pair: [policy, 'SS10'], mode: 'small' }
    : { pair: ['SS6', policy], mode: 'large' };
}
