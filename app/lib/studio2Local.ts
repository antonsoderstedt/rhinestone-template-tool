import { isStudio2Design, restoresStudio2Photo, type Studio2Design } from './studio2Project';

export interface Studio2Local {
  entry: Studio2Design;
  baseToken: string | null;
  /** Browser thumbnail only. Never copied to a project, sync or backup. */
  preview?: string;
}

/** Read the editor's last committed IndexedDB version, including work that
 * couldn't fit in the workspace. Do not create or upgrade a database here. */
export function readStudio2Local(): Promise<{ projects: Studio2Local[]; unreadable: boolean }> {
  return new Promise((resolve, reject) => {
    let missing = false;
    const request = indexedDB.open('rhinestone-studio-2');
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction?.abort();
    };
    request.onerror = () => {
      if (missing) resolve({ projects: [], unreadable: false });
      else reject(request.error);
    };
    request.onsuccess = () => {
      const db = request.result;
      try {
        const tx = db.transaction('projects', 'readonly');
        const rows = tx.objectStore('projects').getAll();
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => {
          const projects: Studio2Local[] = [];
          for (const row of rows.result) {
            if (!Number.isFinite(row?.time) || !Number.isFinite(new Date(row.time).getTime()) ||
                (row.baseToken !== null && typeof row.baseToken !== 'string')) continue;
            const entry = {
              designId: row.id, revision: row.rev, revisionId: row.token,
              updatedAt: new Date(row.time).toISOString(), snapshot: row.data,
            };
            if (isStudio2Design(entry)) {
              const preview = typeof row.image === 'string' && row.image.length <= 512_000 &&
                /^data:image\/png;base64,[a-zA-Z0-9+/]+={0,2}$/.test(row.image) ? row.image : undefined;
              projects.push({ entry, baseToken: row.baseToken, preview });
            }
          }
          resolve({ projects, unreadable: projects.length !== rows.result.length });
        };
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

/** The same id can have two independent revisions. Keep both downloadable. */
export function studio2Versions(workspace: Studio2Design[], local: Studio2Local[]) {
  const versions = workspace.map(entry => ({ entry, inBackup: true, retry: false }));
  const saved = new Map(versions.map(item => [item.entry.designId, item]));
  for (const { entry, baseToken } of local) {
    const shared = saved.get(entry.designId);
    if (shared?.entry.revisionId === entry.revisionId) {
      // The vault can be repopulated by sync after localStorage was cleared.
      // Offer the full IndexedDB version, not its photo-free projection.
      if (restoresStudio2Photo(shared.entry, entry)) Object.assign(shared, { entry, inBackup: false, retry: true });
      continue;
    }
    versions.push({ entry, inBackup: false, retry: (shared?.entry.revisionId ?? null) === baseToken });
  }
  return versions;
}
