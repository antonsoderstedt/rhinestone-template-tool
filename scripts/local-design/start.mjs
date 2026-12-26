import { createServer } from 'node:http';
import path from 'node:path';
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
const handle = app.getRequestHandler();
const imageRoot = path.join(root, 'image');
const bridge = createLocalBridge({
  port,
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
const server = createServer(async (req, res) => {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (!localHost(req.headers.host, port)) return res.writeHead(403).end();
  if (prototype && req.url === '/_studio3/ready') {
    res.setHeader('Cache-Control', 'no-store');
    return res.end(booting ? 'starting' : 'studio3');
  }
  try {
    if (req.url.startsWith('/_atelier/')) return await bridge(req, res);
    return await handle(req, res);
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
});
server.requestTimeout = 30000;
await app.prepare();
let closing = false;
const finish = async () => {
  if (closing) return;
  closing = true;
  server.close();
  server.closeAllConnections();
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
