import { parseProject, type Project } from './project';

export type Draft = { key: string; revision: string; changed: number; project: Project };
export function readableDraft(d:Draft) {
  try {
    if(!d?.key || !d.revision || !Number.isFinite(d.changed)) return false;
    parseProject(JSON.stringify(d.project));
    return true;
  } catch {return false;}
}
export const keyOf = () => crypto.randomUUID();
const dbName = 'rhinestone-studio3';
const store = 'looks';
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store, { keyPath: 'key' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Stäng andra flikar med prototypen.'));
  });

export async function listDrafts(): Promise<Draft[]> {
  const db = await open();
  try {
    return await new Promise<Draft[]>((resolve, reject) => {
      const request = db.transaction(store).objectStore(store).getAll();
      request.onsuccess = () => resolve((request.result as Draft[]).sort((a, b) => b.changed - a.changed));
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

// Compare revisions in the same write transaction. A stale tab gets a new copy.
export async function saveDraft(key: string, revision: string, project: Project): Promise<Draft> {
  parseProject(JSON.stringify(project));
  const db = await open();
  try {
    return await new Promise<Draft>((resolve, reject) => {
      const tx = db.transaction(store, 'readwrite');
      const table = tx.objectStore(store);
      const read = table.get(key);
      let saved: Draft;
      read.onsuccess = () => {
        const conflict = read.result && read.result.revision !== revision;
        const previous=Number.isSafeInteger(read.result?.changed) ? read.result.changed : 0;
        saved = { key: conflict ? keyOf() : key, revision: keyOf(), changed: Math.max(Date.now(), previous+1), project };
        table.put(saved);
      };
      tx.oncomplete = () => resolve(saved);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
// A profile adds independent copies. Validate and allocate all keys before
// opening the transaction so a malformed project cannot leave a partial list.
export async function restoreDrafts(projects:Project[]) {
  if (!projects.length) return;
  const time=Date.now();
  const rows=projects.map((project,index)=>({
    key:keyOf(), revision:keyOf(), changed:time-index, project:parseProject(JSON.stringify(project)),
  }));
  const db=await open();
  try {
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction(store,'readwrite');
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error ?? Error('Kunde inte spara projektkopiorna.'));
      const table=tx.objectStore(store);
      try { for (const row of rows) table.add(row); }
      catch (error) { tx.abort(); reject(error); }
    });
  } finally {
    db.close();
  }
}
export function download(data: string | Uint8Array, type: string, name: string) {
  const blob = new Blob([typeof data === 'string' ? data : new Uint8Array(data)], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export const filename = (name: string) =>
  name
    .replace(/[^\p{L}\p{N} ._-]/gu, '')
    .trim()
    .slice(0, 60) || 'Studio 3';
