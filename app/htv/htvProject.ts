import { buildHtvDesignEntry, isHtvDesignEntry, readWorkspaceVault, writeWorkspaceVault, type HtvDesignEntry } from '../lib/workspaceVault';
import { htvName, type HtvState } from './HtvState';

export function htvRevision(entry: HtvDesignEntry) {
  // A timestamp alone cannot distinguish two updates in the same millisecond.
  return { id: entry.designId, version: JSON.stringify(entry) };
}

export function saveHtvProject(state: HtvState, opened: ReturnType<typeof htvRevision> | null, sv: boolean) {
  const vault = readWorkspaceVault();
  const latest = opened ? vault.htvDesigns.find(d => d.designId === opened.id) : undefined;
  const conflict = !!opened && (!latest || opened.version !== JSON.stringify(latest));
  const projectName = state.projectName.trim() || (sv ? 'HTV-design utan namn' : 'Untitled HTV Design');
  const name = htvName(projectName, conflict ? sv ? ' · kopia' : ' · copy' : '');
  const entry = buildHtvDesignEntry({ ...state, projectName: name }, conflict ? null : latest);
  if (!isHtvDesignEntry(entry)) return null;
  const htvDesigns = [entry, ...vault.htvDesigns.filter(item => item.designId !== entry.designId)];
  return writeWorkspaceVault({ ...vault, htvDesigns }, vault) ? { entry, conflict } : null;
}
