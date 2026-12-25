import * as opentype from 'opentype.js';
import { withBasePath } from '@/src/lib/rhinestone-engine/deploy/basePath';
import { arabicFont, fontName, localDefinition, localId, scripts } from './fonts';

const cache = new Map<string, Promise<opentype.Font>>();
const maxBytes = 12 * 1024 * 1024;

async function load(source: string, local: boolean) {
  let data: ArrayBuffer;
  if (source.startsWith('data:')) {
    if (source.length > maxBytes * 1.4) throw Error();
    data = Uint8Array.from(atob(source.slice(source.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer;
  } else if (typeof window === 'undefined' && !local) {
    const { readFile } = await import('node:fs/promises');
    data = Uint8Array.from(await readFile('public' + source)).buffer;
  } else {
    const response = await fetch(local ? source : withBasePath(source), {
      mode: 'same-origin',
      redirect: 'error',
    });
    if (!response.ok || Number(response.headers?.get('Content-Length')) > maxBytes) throw Error();
    data = await response.arrayBuffer();
  }
  if (!data.byteLength || data.byteLength > maxBytes) throw Error();
  return opentype.parse(data);
}

export async function letterFace(id: string) {
  const local = localId(id);
  let source: string;
  if (local) source = localDefinition(id).assetUrl!;
  else if (id === arabicFont) source = '/studio3-fonts/Tajawal-Bold.ttf';
  else if (Object.hasOwn(scripts, id))
    source = '/studio3-fonts/' + id + '/' + scripts[id as keyof typeof scripts].file;
  else throw Error('Okänt typsnitt.');
  let pending = cache.get(source);
  if (!pending) {
    pending = load(source, local);
    cache.set(source, pending);
    if (cache.size > 10) cache.delete(cache.keys().next().value!);
  }
  try {
    return await pending;
  } catch {
    if (cache.get(source) === pending) cache.delete(source);
    throw Error('Kunde inte läsa ' + fontName(id) + ' lokalt. Prova igen eller välj ett annat typsnitt.');
  }
}
