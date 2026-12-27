import { boardStorageKey, mergeBoards, parseBoards, type BoardLink } from '../ideas/pinterest';
import { readTechnique, type Technique } from '../ideas/techniques';

export const techniqueKey = 'studio3.manual.techniques.v1';

export function parseTechniques(value: unknown): Technique[] {
  if (!Array.isArray(value) || value.length > 50) throw Error('Välj högst 50 teknikfavoriter.');
  const techniques = value.map(readTechnique);
  return [...new Map(techniques.map((item) => [JSON.stringify(item), item])).values()];
}

function local(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]');
  } catch {
    throw Error('Kontrollera dina lokala tavlor och teknikfavoriter före import.');
  }
}
export const savedBoards = () => parseBoards(local(boardStorageKey), 'local');
export const savedTechniques = () => parseTechniques(local(techniqueKey));

export function combineBoards(incoming: BoardLink[]) {
  return mergeBoards(savedBoards(), incoming);
}
export function combineTechniques(incoming: Technique[]) {
  const unique = new Map<string, Technique>();
  for (const item of [...savedTechniques(), ...parseTechniques(incoming)])
    unique.set(JSON.stringify(item), item);
  return parseTechniques([...unique.values()]);
}
