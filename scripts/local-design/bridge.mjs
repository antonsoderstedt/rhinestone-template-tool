import { failure } from './errors.mjs';
import { visionInput } from './vision.mjs';
import { composeInput } from '../../app/studio3/crystal/free/schema.mjs';

// Deliberately separate from Next routes and the deployed Worker. Only the
// local launcher mounts these commands, and never proxies arbitrary URLs.
export function localHost(host, port) {
  return host === '127.0.0.1:' + port || host === 'localhost:' + port;
}

function validReference(input) {
  if (input === undefined || input === null || input === '') return true;
  if (typeof input !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(input)) return false;
  const header = Buffer.from(input.slice(22, 62), 'base64');
  return (
    header.length >= 24 &&
    header.toString('hex', 0, 8) === '89504e470d0a1a0a' &&
    header.toString('ascii', 12, 16) === 'IHDR' &&
    header.readUInt32BE(16) === 512 &&
    header.readUInt32BE(20) === 512
  );
}

export function createLocalBridge({
  port,
  unified = false,
  imageRoot,
  textStatus,
  imageStatus,
  interpret,
  generateImage,
  findLandmarks = /** @type {typeof import('./landmarks.mjs').findLandmarks | undefined} */ (undefined),
  visionStatus = /** @type {typeof import('./text.mjs').visionStatus | undefined} */ (undefined),
  crystalVision = /** @type {typeof import('./text.mjs').crystalVision | undefined} */ (undefined),
  crystalIntent = /** @type {typeof import('./text.mjs').crystalIntent | undefined} */ (undefined),
  crystalCompose = /** @type {typeof import('./text.mjs').crystalCompose | undefined} */ (undefined),
}) {
  const studio3 = port === 3033 || (unified && port === 3031);
  let active;
  return async function localBridge(req, res, listener = port) {
    const reply = (status, data) => {
      if (res.destroyed || res.writableEnded) return;
      res.statusCode = status;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.setHeader('cache-control', 'no-store');
      res.setHeader('x-content-type-options', 'nosniff');
      res.end(JSON.stringify(data));
    };
    const error = (status, message, code = 'invalid_input') => reply(status, { error: message, code });
    const { host, origin } = req.headers;
    if (
      (listener !== port && !(unified && port === 3031 && listener === 3033)) ||
      !localHost(host, listener) ||
      req.headers['x-studio-local'] !== '1' ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
      (origin && origin !== 'http://' + host)
    )
      return error(403, 'Öppna studion på den här datorn.', 'forbidden');
    if (req.url === '/_atelier/status' && req.method === 'GET') {
      const ready = async (check) => {
        try {
          return !!(await check());
        } catch {
          return false;
        }
      };
      return reply(200, {
        text: await ready(textStatus),
        image: await ready(() => imageStatus(imageRoot)),
        ...(studio3 && visionStatus ? { vision: await ready(visionStatus) } : {}),
      });
    }
    const image = req.url === '/_atelier/image';
    const crystal = req.url === '/_atelier/crystal' && studio3 && typeof crystalIntent === 'function';
    const compose = req.url === '/_atelier/compose' && studio3 && typeof crystalCompose === 'function';
    const face = req.url === '/_atelier/landmarks' && studio3 && typeof findLandmarks === 'function';
    const vision = req.url === '/_atelier/vision' && studio3 && typeof crystalVision === 'function';
    if (!vision && !image && !crystal && !compose && !face && req.url !== '/_atelier/text')
      return error(404, 'Okänt kommando.', 'not_found');
    if (
      req.method !== 'POST' ||
      origin !== 'http://' + host ||
      req.headers['content-type']?.split(';')[0] !== 'application/json'
    )
      return error(403, 'Öppna studion på den här datorn.', 'forbidden');
    const chunks = [];
    const limit = image || face || vision ? 1800000 : 16384;
    if (Number(req.headers['content-length']) > limit) {
      req.resume();
      return error(413, 'Välj en mindre bild eller kortare text.');
    }
    let length = 0,
      input;
    try {
      for await (const bytes of req) {
        length += bytes.length;
        if (length > limit) return error(413, 'Välj en mindre bild eller kortare text.');
        chunks.push(bytes);
      }
      input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return error(400, 'Kunde inte läsa förslaget.');
    }
    if (!input || typeof input !== 'object' || Array.isArray(input)) return error(400, 'Ogiltigt förslag.');
    const { prompt, recipe = {}, profile = '', imagePrompt, reference, seed } = input;
    const valid = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
    const visionData = vision ? visionInput(input) : undefined;
    const composeData = compose ? composeInput(input) : undefined;
    if (vision && !visionData) return error(400, 'Kontrollera frågan och välj bilden igen.');
    if (compose) {
      if (!composeData) return error(400, 'Kontrollera din beskrivning, stil och tidigare skiss.');
    } else if (face || vision) {
      if (!reference || !validReference(reference)) return error(400, 'Välj en bild i studion.');
    } else if (image) {
      if (
        !valid(imagePrompt, 1000) ||
        !Number.isInteger(seed) ||
        seed < 0 ||
        seed > 0xffffffff ||
        !validReference(reference)
      )
        return error(400, 'Kontrollera bildbeskrivningen och referensen.');
    } else if (
      !valid(prompt, 600) ||
      typeof profile !== 'string' ||
      profile.length > 300 ||
      !recipe ||
      typeof recipe !== 'object' ||
      Array.isArray(recipe) ||
      JSON.stringify(recipe).length > 1200
    ) {
      return error(400, 'Skriv en kort beskrivning på högst 600 tecken.');
    }
    if (crystal && !['shape', 'stroke', 'recipe', 'text', 'fabric', 'dots', 'none'].includes(input.kind))
      return error(400, 'Välj ett lager eller beskriv din idé.');
    if (res.destroyed) return;
    if (active) return error(409, 'En annan generering pågår på datorn. Försök igen om en stund.', 'busy');
    const controller = new AbortController();
    active = controller;
    const cancel = () => controller.abort();
    res.once('close', cancel);
    const timeout = setTimeout(
      () => controller.abort(new DOMException('Timeout', 'TimeoutError')),
      image ? 240000 : 90000
    );
    try {
      if (compose) {
        const data = await crystalCompose(composeData, controller.signal);
        controller.signal.throwIfAborted();
        return reply(200, data);
      }
      if (vision) {
        const data = await crystalVision(visionData, controller.signal);
        controller.signal.throwIfAborted();
        return reply(200, data);
      }
      if (face) {
        const areas = await findLandmarks(Buffer.from(reference.slice(22), 'base64'), controller.signal);
        controller.signal.throwIfAborted();
        return reply(200, { areas });
      }
      const data = image
        ? {
            image: await generateImage(
              imageRoot,
              {
                imagePrompt,
                seed,
                reference: reference || undefined,
                render: input.render,
                strength: input.strength,
              },
              controller.signal
            ),
          }
        : crystal
          ? await crystalIntent({ prompt }, controller.signal)
          : await interpret(
              { prompt, recipe, profile, imageOnly: input.imageOnly === true },
              controller.signal
            );
      controller.signal.throwIfAborted();
      return reply(200, data);
    } catch (reason) {
      return error(...failure(controller.signal.reason ?? reason, image));
    } finally {
      active = undefined;
      res.off('close', cancel);
      clearTimeout(timeout);
    }
  };
}
