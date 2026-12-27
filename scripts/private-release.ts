import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';

export async function verifyAccess(worker: string, origin: string, team: string, audience: string, request = fetch) {
  const target = new URL(origin);
  const login = new URL(team);
  if (
    target.protocol !== 'https:' || target.origin !== origin || target.hostname.split('.')[0] !== worker ||
    !/^[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(target.host) ||
    login.protocol !== 'https:' || login.origin !== team || !login.host.endsWith('.cloudflareaccess.com')
  ) throw Error('Check the private Worker origin and Cloudflare Access team.');
  for (const path of ['/', '/studio3/', '/workspace/', '/studio-version.txt', '/api/sync/manifest',
    '/api/sync/studio3', '/api/sync/item', '/design-library/studio2/catalog.json',
    '/design-library/index.json', '/design-library/studio2/pack.json', '/font-library/catalog.json']) {
    const response = await request(origin + path, {
      redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(15000),
    });
    await response.body?.cancel();
    const location = response.headers.get('location');
    const redirect = location && new URL(location, origin);
    if (response.status !== 302 || !redirect || redirect.origin !== team ||
        !audience || redirect.searchParams.get('kid') !== audience ||
        redirect.pathname !== '/cdn-cgi/access/login/' + target.hostname)
      throw Error('Expected Cloudflare Access sign-in for ' + path);
  }
}

export function verifyStudio3(root: string, privateBuild: boolean, base = '') {
  const read = (path: string) => {
    const file = resolve(root, path);
    if (!lstatSync(file).isFile() || !lstatSync(file).size) throw Error('Missing asset: ' + path);
    return readFileSync(file);
  };
  for (const path of ['index.html', 'rhinestone/index.html', 'studio3/index.html', 'workspace/index.html']) {
    const html = read(path).toString('utf8');
    const chunks = Array.from(html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)(?:\?[^"]*)?"/g), m => m[1]);
    if (!chunks.some(src => src.startsWith(base + '/_next/static/'))) throw Error('Missing Next bundle for ' + path);
    for (const src of chunks) {
      if (src.startsWith(base + '/_next/static/')) read(src.slice(base.length + 1));
    }
    if (path === 'studio3/index.html' || (privateBuild && path !== 'workspace/index.html')) {
      if (!html.includes('Rhinestone Studio 3.0')) throw Error('Wrong editor for ' + path);
      if (path !== 'studio3/index.html' && !html.includes('href="' + base + '/studio3'))
        throw Error('Missing Studio 3 entry link: ' + path);
    }
  }
  for (const dir of ['studio3-cloth', 'studio3-fabric', 'studio3-fonts']) {
    const source = resolve('public', dir);
    const files = readdirSync(source, { recursive: true, encoding: 'utf8' })
      .filter(file => !lstatSync(resolve(source, file)).isDirectory() && !file.startsWith('.'));
    if (!files.length) throw Error('No source assets: ' + dir);
    for (const file of files) {
      if (!read(dir + '/' + file).equals(readFileSync(resolve(source, file))))
        throw Error('Stale Studio 3 asset: ' + file);
    }
  }
  for (const filename of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (/(^|\/)(\.env(?:\..*)?|boards\.json|pinterest-tavlor\.json|backups|\.git|\.wrangler|.*\.(?:sql|studio3(-profile)?\.json|sqlite3?|gguf|safetensors|ckpt|onnx|zip))$/i.test(filename))
      throw Error('Local data in staged site: ' + filename);
  }
}
