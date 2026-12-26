import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { homedir } from 'node:os';
import { localArchive } from './archive.mjs';
import next from 'next';
import { createLocalBridge, localHost } from './bridge.mjs';
import {
  startTextAtBoot,
  textStatus,
  interpret,
  crystalIntent,
  crystalCompose,
  crystalVision,
  visionStatus,
} from './text.mjs';
import { findLandmarks } from './landmarks.mjs';
import { imageStatus, generateImage } from './image.mjs';

// No secret, model or inference routes go in the public build. The editor
// only calls this same-origin server on loopback. Keep weights outside Git.
const root = path.resolve(process.env.STUDIO_MODEL_DIR || '../work/local-design');
const prototype = process.argv.includes('--studio3');
const port = prototype ? 3033 : 3031,
  hostname = '127.0.0.1';
const app = next({ dev: false, hostname, port });
const release = (await readFile('.next/BUILD_ID', 'utf8')).trim();
const handle = app.getRequestHandler();
const imageRoot = path.join(root, 'image');
const support = path.join(homedir(), 'Library', 'Application Support', 'Rhinestone Studio');
const archive = localArchive(
  port,
  process.env.STUDIO_ARCHIVE_DIR || path.join(support, 'Projektkopior'),
  process.env.STUDIO_ARCHIVE_DIR ? undefined : path.join(support, 'Extra.json')
);
const bridge = createLocalBridge({
  port,
  unified: true,
  imageRoot,
  textStatus,
  imageStatus,
  interpret,
  generateImage,
  crystalIntent,
  crystalCompose,
  crystalVision,
  visionStatus,
  findLandmarks,
});
let text;
let booting = true;
function listenOn(listener) {
  const localServer = createServer(async (req, res) => {
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (!localHost(req.headers.host, listener)) return res.writeHead(403).end();
    if (req.url === '/_atelier/status' || req.url === '/_studio3/ready') {
      res.setHeader('X-Studio-Archive', '1');
      res.setHeader('X-Studio-Build', release);
    }
    if (req.url === '/_studio3/ready') {
      res.setHeader('Cache-Control', 'no-store');
      return res.end(booting ? 'starting' : 'studio3');
    }
    try {
      if (req.url === '/_studio3/archive') return await archive(req, res, listener);
      if (req.url.startsWith('/_atelier/')) return await bridge(req, res, listener);
      return await handle(req, res);
    } catch {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  localServer.requestTimeout = 30000;
  return localServer;
}
// One build and inference queue for both origins. Browser storage stays
// separate. The second port lets existing local users export their drafts.
const server = listenOn(port);
const previous = prototype ? undefined : listenOn(3033);
await app.prepare();
let closing = false;
const finish = async () => {
  if (closing) return;
  closing = true;
  server.close();
  server.closeAllConnections();
  previous?.close();
  previous?.closeAllConnections();
  await text?.stop();
  await app.close();
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, finish);
server.once('error', async (error) => {
  console.error(error.code === 'EADDRINUSE' ? 'Port ' + port + ' används redan.' : error.message);
  process.exitCode = 1;
  await finish();
});
server.listen(port, hostname, async () => {
  previous?.on('error', () => console.warn('Tidigare adress på 3033 är upptagen. Dock fungerar på 3031.'));
  previous?.listen(3033, hostname);
  console.log('Rhinestone Studio · http://localhost:' + port + (prototype ? '/studio3' : '/workspace'));
  try {
    text = await startTextAtBoot(path.join(root, 'text'), () => server.listening && !closing);
    if (!text) return;
    if (!server.listening || closing) return text.stop();
    console.log('Ollama lokalt · redo');
  } catch {
    console.warn('Ollama är avstängt. Formverktygen fungerar fortfarande.');
  } finally {
    booting = false;
  }
  console.log('Draw Things lokalt · ' + ((await imageStatus(imageRoot)) ? 'redo' : 'avstängt'));
});
