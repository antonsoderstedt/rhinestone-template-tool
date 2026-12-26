import {
  artworkDescription,
  AtelierInputError,
  validateDimensions,
} from '../../studio2/atelierDimensions.mjs';
import { requestedInstructions } from '../../studio2/atelierInstructions.mjs';
import { ModelError } from './errors.mjs';
import { compose } from './compose.mjs';
import { VISION_DIGEST, visionModel, analyse } from './vision.mjs';
import { suggestions, instruction } from '../../app/studio3/crystal/intents.mjs';
// Local inference only. Installation and downloads live in setup-text.mjs.
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';

export const QWEN_DIGEST = '359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7';
const model = 'qwen3:4b';
// A prototype owns its own process even if the 2.0 app is open.
const host = process.argv.includes('--studio3') ? '127.0.0.1:11575' : '127.0.0.1:11574';
const offline = 'Den lokala textmodellen är inte redo. Starta om den lokala studion.';
const malformed = 'Textmodellen gav ett ofullständigt förslag. Prova en kortare beskrivning.';
let owned;

async function local(path, init) {
  let response;
  try {
    response = await fetch('http://' + host + '/api/' + path, { ...init, redirect: 'error' });
  } catch (error) {
    init.signal.throwIfAborted();
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') throw error;
    if (path === 'chat') throw new ModelError('Kontakten med Ollama bröts under tolkningen. Försök igen.');
    throw new ModelError(offline, 'unavailable');
  }
  if ([408, 504].includes(response.status)) throw new DOMException('Timeout', 'TimeoutError');
  if (!response.ok) throw new ModelError(offline, 'unavailable');
  try {
    return await response.json();
  } catch {
    init.signal.throwIfAborted();
    throw new ModelError(malformed);
  }
}

async function checkText(signal, vision = false) {
  const child = owned?.child;
  if (!owned?.bound || child.killed) return false;
  const timeout = AbortSignal.timeout(2200);
  const init = { signal: signal ? AbortSignal.any([signal, timeout]) : timeout };
  const [status, tags] = await Promise.all([local('status', init), local('tags', init)]);
  return (
    owned?.child === child &&
    !child.killed &&
    status?.cloud?.disabled === true &&
    Array.isArray(tags?.models) &&
    tags.models.some(
      (m) =>
        m?.name === (vision ? visionModel : model) &&
        m.digest === (vision ? VISION_DIGEST : QWEN_DIGEST) &&
        (!vision || m.capabilities?.includes('vision'))
    )
  );
}

export async function visionStatus() {
  return checkText(undefined, true).catch(() => false);
}
export async function crystalVision(input, signal) {
  if (!(await checkText(signal, true)))
    throw new ModelError('Bildanalysen är inte installerad eller redo på den här datorn.', 'unavailable');
  return analyse(local, input, signal);
}

export async function crystalCompose(input, signal) {
  if (!(await checkText(signal))) throw new ModelError(offline, 'unavailable');
  return compose(local, model, input, signal);
}

export async function textStatus() {
  try {
    return await checkText();
  } catch {
    return false;
  }
}

// A fresh local model directory may still be initialising, or a previous
// instance may be releasing its port. Each attempt starts our own process
// and verifies the local-only policy and pinned model in startText.
export async function startTextAtBoot(root, running) {
  const delays = [0, 500, 1800];
  for (const [index, delay] of delays.entries()) {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    if (!running()) return;
    try {
      return await startText(root);
    } catch (error) {
      if (owned || index === delays.length - 1 || !running()) throw error;
    }
  }
}

// Wait for our own pinned binary to bind. Never send prompts to another service
// that happens to be listening on that port. Do not inherit proxy, token or cloud settings.
export async function startText(root) {
  if (owned) throw new Error('Textmotorn är redan igång.');
  root = resolve(root);
  const child = spawn(join(root, 'bin', 'ollama'), ['serve'], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      PATH: '/usr/bin:/bin',
      HOME: join(root, 'home'),
      TMPDIR: join(root, 'temp'),
      OLLAMA_MODELS: join(root, 'models'),
      OLLAMA_HOST: host,
      OLLAMA_NO_CLOUD: '1',
      OLLAMA_NOHISTORY: '1',
      OLLAMA_NOPRUNE: '1',
      OLLAMA_MAX_QUEUE: '1',
      OLLAMA_MAX_LOADED_MODELS: '1',
      OLLAMA_NUM_PARALLEL: '1',
    },
  });
  const done = new Promise((resolve) => {
    const finish = () => {
      if (owned?.child === child) owned = undefined;
      resolve();
    };
    child.once('error', finish);
    child.once('exit', finish);
  });
  const stop = async () => {
    if (owned?.child !== child) return;
    owned.bound = false;
    child.kill('SIGTERM');
    const watchdog = setTimeout(() => child.kill('SIGKILL'), 2500);
    watchdog.unref();
    await done;
    clearTimeout(watchdog);
  };
  owned = { child, bound: false };
  let timer;
  try {
    const listening = new Promise((resolve) => {
      let tail = '';
      child.stderr.on('data', function ready(data) {
        tail = (tail + data).slice(-4096);
        if (tail.includes('Listening on ' + host)) {
          child.stderr.off('data', ready);
          child.stderr.resume();
          resolve(true);
        }
      });
      timer = setTimeout(() => resolve(false), 12_000);
    });
    if (!(await Promise.race([listening, done])) || owned?.child !== child)
      throw new ModelError(offline, 'unavailable');
    owned.bound = true;
    if (!(await textStatus())) throw new ModelError(offline, 'unavailable');
    return { stop };
  } catch (error) {
    await stop();
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

const oneOf = (...values) => ({ type: typeof values[0] === 'number' ? 'integer' : 'string', enum: values });
const fields = {
  kind: oneOf(
    'butterfly',
    'heart',
    'bow',
    'flame',
    'star',
    'flower',
    'orbit',
    'skull',
    'pocket',
    'dragon',
    'grid',
    'zodiac'
  ),
  style: oneOf('none', 'y2k', 'tribal', 'coquette', 'gothic', 'minimal'),
  detail: oneOf(1, 2, 3),
  decoration: oneOf('none', 'stars', 'hearts', 'sparkles'),
  fill: oneOf('outline', 'solid', 'fade'),
  hue: oneOf('pink', 'red', 'blue', 'silver', 'gold', 'black'),
  wing: oneOf('auto', 'round', 'sharp', 'fire', 'asymmetric'),
  repeat: oneOf(2, 3, 4, 5),
  sign: oneOf(
    'aries',
    'taurus',
    'gemini',
    'cancer',
    'leo',
    'virgo',
    'libra',
    'scorpio',
    'sagittarius',
    'capricorn',
    'aquarius',
    'pisces'
  ),
  width: { type: 'integer', minimum: 40, maximum: 220 },
  budget: { type: 'integer', minimum: 40, maximum: 1500 },
  ss: oneOf('SS6', 'SS10', 'SS16'),
};
const defaults = {
  kind: 'butterfly',
  style: 'y2k',
  detail: 2,
  decoration: 'none',
  fill: 'outline',
  width: 106,
  budget: 300,
  ss: 'SS10',
  hue: 'silver',
};
const controls = Object.fromEntries(
  ['kind', 'style', 'detail', 'decoration', 'fill', 'hue', 'wing', 'sign'].map((key) => [key, fields[key]])
);
controls.sign = oneOf('none', ...fields.sign.enum);
const format = {
  type: 'object',
  additionalProperties: false,
  properties: {
    imagePrompt: { type: 'string', minLength: 1, maxLength: 320 },
    recipe: {
      type: 'object',
      additionalProperties: false,
      properties: controls,
      required: Object.keys(controls),
    },
  },
  required: ['imagePrompt', 'recipe'],
};

// Translation has no list of subjects or design defaults. In particular a
// previous form or favorite must not leak into unrelated free prompts.
const translationFormat = {
  type: 'object',
  additionalProperties: false,
  properties: { imagePrompt: format.properties.imagePrompt },
  required: ['imagePrompt'],
};
// The local translator confuses e.g. rosett with a flower. Include only
// relevant senses so the glossary cannot steer unrelated image requests.
function vocabulary(prompt) {
  const words = new Set(
    prompt
      .replace(/["“”«»'].*?["“”«»']/gu, ' ')
      .toLowerCase()
      .match(/\p{L}+/gu)
  );
  const terms = [
    ['rosett', 'ribbon bow'],
    ['rosetter', 'ribbon bows'],
    ['hårrosett', 'hair bow'],
    ['ballonghund', 'balloon dog'],
    ['ballonghundar', 'balloon dogs'],
    ['bakficka', 'back pocket'],
    ['bakfickor', 'back pockets'],
    ['byxben', 'trouser leg'],
    ['strass', 'rhinestones'],
    ['döskalle', 'skull'],
    ['enhörning', 'unicorn'],
    ['eldslågor', 'flames'],
    ['stjärntecken', 'zodiac sign'],
    ['fjäril', 'butterfly'],
    ['fjärilar', 'butterflies'],
    ['hjärtan', 'hearts'],
    ['stjärnor', 'stars'],
  ].filter(([word]) => words.has(word));
  if (!terms.length) return '';
  return (
    'Use these translations in this request: ' + terms.map((pair) => pair.join(' = ')).join(', ') + '.\n'
  );
}

const translationExamples = [
  {
    role: 'system',
    content: [
      'You translate Swedish into English. Respond in English, using up to 45 words.',
      'Keep the actual subjects, counts, colors, style, exclusions and quoted words as requested.',
      'Do not invent visual details. Use optional preferences only when compatible with the request.',
    ].join(' '),
  },
  { role: 'user', content: 'Translate to English: Ett ensamt fyrtorn i stormen' },
  { role: 'assistant', content: JSON.stringify({ imagePrompt: 'A lone lighthouse in a storm' }) },
];

function cleanRecipe(input, strict = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new ModelError(malformed);
  const patch = {};
  for (const [key, spec] of Object.entries(fields)) {
    if (!Object.hasOwn(input, key)) continue;
    const value = input[key];
    const valid = spec.enum
      ? spec.enum.includes(value)
      : Number.isInteger(value) && value >= spec.minimum && value <= spec.maximum;
    if (valid) patch[key] = value;
    else if (strict) throw new ModelError(malformed);
  }
  return patch;
}

const system = [
  'Convert the latest Swedish request to an English icon illustration, then classify the requested design using the JSON controls.',
  'First write a brief English imagePrompt describing ONLY what the person just requested, up to 30 words. For a new motif keep their actual subject even if controls do not have it. Omit measurements, stone counts, text and the item of clothing. For an edit with no subject, use previous motif and apply the requested changes.',
  'Then set the recipe. Preserve previous values where the request does not override them. The request always has priority over the previous design and preferences.',
  'Use a mirrored pair when pair is true. Do not describe removed decorations in the image prompt.',
  'Mapping: rosett=bow, döskalle=skull, fjäril=butterfly, låga=flame, drake=dragon, rutig=grid, hjärta=heart, blomma=flower, ficka=pocket, stjärntecken=zodiac, stjärnor=stars, stjärna=star, minimalistisk=minimal, silver=silver, guld=gold, röd=red, blå=blue, svart=black, rosa=pink. Use sign none except zodiac, wing auto except butterfly.',
  'Detail 1 is simple, 3 intricate. Controls:',
  ...Object.entries(controls).map(([key, spec]) => key + ': ' + spec.enum.join(', ')),
].join('\n');

export async function interpret({ prompt, recipe = {}, profile = '', imageOnly = false }, signal) {
  if (
    typeof prompt !== 'string' ||
    !prompt.trim() ||
    prompt.length > 600 ||
    !recipe ||
    typeof recipe !== 'object' ||
    Array.isArray(recipe) ||
    typeof profile !== 'string' ||
    profile.length > 300
  )
    throw new AtelierInputError('Kontrollera beskrivningen och stilprofilen.');
  signal?.throwIfAborted();
  validateDimensions({ ...defaults, ...recipe, pair: recipe.pair === true }, imageOnly === true);
  if (['width', 'budget'].some((key) => Object.hasOwn(recipe, key) && !Number.isInteger(recipe[key])))
    throw new AtelierInputError('Ange bredd och stenbudget som heltal.');
  const current = { ...defaults, ...cleanRecipe(recipe) };
  if (imageOnly === true) {
    current.width = recipe.width ?? current.width;
    current.budget = recipe.budget ?? current.budget;
  }
  if (typeof recipe.pair === 'boolean') current.pair = recipe.pair;
  const fixed = requestedInstructions(prompt, current, imageOnly);
  const context = { ...current, ...fixed };
  const visual = Object.fromEntries([...Object.keys(controls), 'pair'].map((k) => [k, context[k]]));
  const user =
    (profile ? 'Preferences: ' + profile + '\n' : '') +
    (imageOnly ? '' : 'Base design: ' + JSON.stringify(visual)) +
    '\nLatest request (must follow): ' +
    prompt.trim();
  if (!(await checkText(signal))) throw new ModelError(offline, 'unavailable');
  signal?.throwIfAborted();
  const timeout = AbortSignal.timeout(60_000);
  const reply = await local('chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    body: JSON.stringify({
      model,
      stream: false,
      think: false,
      keep_alive: '45s',
      format: imageOnly ? translationFormat : format,
      options: { temperature: 0, num_predict: 300, num_ctx: 4096 },
      messages: imageOnly
        ? [
            ...translationExamples,
            {
              role: 'user',
              content:
                (profile ? 'Preferences: ' + profile + '\n' : '') +
                vocabulary(prompt) +
                'Translate to English: ' +
                artworkDescription(prompt),
            },
          ]
        : [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
    }),
  });
  if (
    reply?.done !== true ||
    reply.model !== model ||
    typeof reply.message?.content !== 'string' ||
    reply.message.content.length > 4096
  )
    throw new ModelError(malformed);
  let result;
  try {
    result = JSON.parse(reply.message.content);
  } catch {
    throw new ModelError(malformed);
  }
  if (
    typeof result?.imagePrompt !== 'string' ||
    !result.imagePrompt.trim() ||
    result.imagePrompt.length > 320
  )
    throw new ModelError(malformed);
  if (result.recipe?.sign === 'none') delete result.recipe.sign;
  const patch = imageOnly ? {} : cleanRecipe(result.recipe, true);
  const imagePrompt = artworkDescription(result.imagePrompt);
  if (!imagePrompt) throw new ModelError(malformed);
  return {
    recipe: { ...current, ...patch, ...fixed, ...(imageOnly ? { pair: false } : {}) },
    imagePrompt,
  };
}

// Keep the vocabulary in the user's language. The model chooses a single
// action and receives only the typed request, never an image or the project.
const crystalInstructions = `Välj den åtgärd i Rhinestone Studio som bäst uppfyller användarens önskemål. Förstå svenska och engelska. Svara med ett JSON-objekt {"intent":"kod"}. Koderna betyder följande.
airy = Glesa ut. För många stenar, mer luft, för tät, rörig, plottrig eller trång.
dense = Tät fyllning. Mer glitter, fyll tomrum, fler stenar.
rings = Koncentriska ringar eller radiella cirklar.
spiral = Fyll i spiral.
outline = Enbart ytterkanten.
double = Dubbla konturer.
flowing = Låt raderna följa formen.
mixed = Blanda små och stora stenar.
fade = Tona ut från topp till botten.
halo = Tona från centrum.
bigger = Öka motivets storlek.
smaller = Minska motivets storlek.
mirror = En likadan till på motsatta sidan, två matchande fickor.
sharp = Fler detaljer i motivet.
clean = Ta bort enstaka stenar som ligger ensamma.
plain = Ta bort dekorationer.
compare = Jämför flera förslag eller varianter.
dots = Gör mall av ett befintligt foto eller en bild som användaren har.
newImage = Skapa ny bild från en idé eller fri beskrivning.
text = Skapa text, namn eller initialer.
preview = Se färdigt resultat på plagget, foto eller 3D.
produce = Räkna stenar, pris, kostnad, material, skärning eller export.
help = Oklart, orelaterat, frågor som inte gäller design eller om ingen kod passar.`;

export async function crystalIntent({ prompt }, signal) {
  if (!(await checkText(signal))) throw new ModelError(offline, 'unavailable');
  const reply = await local('chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
    body: JSON.stringify({
      model,
      stream: false,
      think: false,
      keep_alive: '45s',
      format: {
        type: 'object',
        required: ['intent'],
        additionalProperties: false,
        properties: { intent: { type: 'string', enum: Object.keys(suggestions) } },
      },
      options: { temperature: 0, num_predict: 48, num_ctx: 2048 },
      messages: [
        { role: 'system', content: crystalInstructions },
        { role: 'user', content: prompt },
      ],
    }),
  });
  if (
    reply?.done !== true ||
    reply.model !== model ||
    typeof reply.message?.content !== 'string' ||
    reply.message.content.length > 256
  )
    throw new ModelError(malformed);
  try {
    const { intent } = JSON.parse(reply.message.content);
    if (instruction(intent)) return { intent };
  } catch {
    /* Normalise a malformed model response. */
  }
  throw new ModelError(malformed);
}
