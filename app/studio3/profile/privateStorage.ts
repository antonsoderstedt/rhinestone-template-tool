import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import {
  isStudio3Copy, studio3Checksum, studio3Header, validStudio3Copy, type Studio3Copy,
} from '../../../worker/studio3Format';
import { parseProject, restoredProject, type Project } from '../project';

export type { Studio3Copy };
export type PrivateList = { copies: Studio3Copy[]; unreadable: number };

export function privateArchiveEnabled() {
  if (process.env.NEXT_PUBLIC_SYNC_ENABLED !== '1') return false;
  if (typeof location === 'undefined') return true;
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  // Even if the web flag were misconfigured, the Dock ports can only
  // communicate with their local archive. Allow the isolated D1 test host.
  return local ? !['3031', '3033'].includes(location.port) : location.protocol === 'https:';
}

const error = 'Kunde inte kontakta det privata arkivet. Kontrollera anslutningen och inloggningen.';
const invalid = 'Kopian gick inte att verifiera. Välj en annan kopia eller öppna en sparad projektfil.';
const item = (id: string) => '/api/sync/item?kind=studio3&id=' + encodeURIComponent(id);
export const hasProjectPhoto = (p: Project) => p.garment.photo != null || !!Object.keys(p.garment.photos ?? {}).length;

async function request(url: string, options: RequestInit = {}) {
  if (!privateArchiveEnabled()) throw Error('Öppna den privata webbstudion för att använda arkivet.');
  const reply = await fetch(withBasePath(url), {
    ...options, cache: 'no-store', mode: 'same-origin', credentials: 'same-origin', redirect: 'error',
    signal: AbortSignal.timeout(45000),
  }).catch(() => { throw Error(error); });
  if (reply.status === 422)
    throw Error('Kontrollera datorns klocka och projektfilen. Hämta filen om problemet kvarstår.');
  if (!reply.ok || reply.redirected) throw Error(error);
  return reply;
}

export async function listPrivateCopies(): Promise<PrivateList> {
  const reply = await request('/api/sync/studio3');
  const data = await reply.json() as PrivateList;
  if (!Array.isArray(data?.copies) || !data.copies.every(isStudio3Copy) ||
      !Number.isSafeInteger(data.unreadable) || data.unreadable < 0) throw Error(error);
  return data;
}

async function read(copy: Studio3Copy) {
  const reply = await request(item(copy.id));
  if (reply.headers.get('x-sync-updated-at') !== copy.updatedAt || reply.headers.get('x-sync-deleted') !== '0')
    throw Error(invalid);
  const body = await reply.text();
  const header = studio3Header(body, copy.id, copy.updatedAt);
  if (!header || header.sha256 !== copy.sha256 || header.name !== copy.name) throw Error(invalid);
  return body;
}

export async function savePrivateCopy(p: Project): Promise<Studio3Copy> {
  const raw = JSON.stringify(p);
  parseProject(raw);
  if (hasProjectPhoto(p) || /data:image\//i.test(raw))
    throw Error('Använd Spara projektfil för projekt med egna bilder.');
  const copy = { id: crypto.randomUUID(), updatedAt: new Date().toISOString(), name: p.name, sha256: await studio3Checksum(raw) };
  const body = JSON.stringify(copy) + '\n' + raw;
  // Validate locally too. Unknown attachments must not reach the server.
  if (!(await validStudio3Copy(body, copy.id, copy.updatedAt)))
    throw Error('Projektet innehåller okända uppgifter. Använd Spara projektfil för att behålla hela projektet lokalt.');
  await request(item(copy.id) + '&updatedAt=' + encodeURIComponent(copy.updatedAt), {
    method: 'PUT', body, headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'X-Sync-Expected': 'absent' },
  });
  if (await read(copy) !== body) throw Error(invalid);
  return copy;
}

export async function openPrivateCopy(copy: Studio3Copy): Promise<Project> {
  const body = await read(copy);
  if (!(await validStudio3Copy(body, copy.id, copy.updatedAt))) throw Error(invalid);
  const project = parseProject(body.slice(body.indexOf('\n') + 1));
  return restoredProject(project);
}
