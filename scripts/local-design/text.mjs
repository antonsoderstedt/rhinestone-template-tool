import { dimensions } from '../../studio2/atelierDimensions.mjs';
// Local inference only. Installation and downloads live in setup-text.mjs.
import { spawn } from 'node:child_process';
import { join, resolve } from 'node:path';

export const QWEN_DIGEST = '359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7';
const model = 'qwen3:4b';
const host = '127.0.0.1:11574';
const offline = 'Den lokala textmodellen är inte redo. Starta om den lokala studion.';
const malformed = 'Textmodellen gav ett ofullständigt förslag. Prova en kortare beskrivning.';
let owned;

async function local(path, init) {
  const response = await fetch('http://' + host + '/api/' + path, { ...init, redirect: 'error' });
  if (!response.ok) throw new Error(offline);
  return response.json();
}

export async function textStatus() {
  const child = owned?.child;
  if (!owned?.bound || child.killed) return false;
  try {
    const init = { signal: AbortSignal.timeout(2200) };
    const [status, tags] = await Promise.all([local('status', init), local('tags', init)]);
    return (
      owned?.child === child &&
      !child.killed &&
      status.cloud?.disabled === true &&
      tags.models.some((m) => m.name === model && m.digest === QWEN_DIGEST)
    );
  } catch {
    return false;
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
    if (!(await Promise.race([listening, done])) || owned?.child !== child) throw new Error(offline);
    owned.bound = true;
    if (!(await textStatus())) throw new Error(offline);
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
  style: oneOf('y2k', 'tribal', 'coquette', 'gothic', 'minimal'),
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
    recipe: { type: 'object', additionalProperties: false, properties: controls, required: Object.keys(controls) },
  },
  required: ['imagePrompt', 'recipe'],
};

function cleanRecipe(input, strict = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(malformed);
  const patch = {};
  for (const [key, spec] of Object.entries(fields)) {
    if (!Object.hasOwn(input, key)) continue;
    const value = input[key];
    const valid = spec.enum
      ? spec.enum.includes(value)
      : Number.isInteger(value) && value >= spec.minimum && value <= spec.maximum;
    if (valid) patch[key] = value;
    else if (strict) throw new Error(malformed);
  }
  return patch;
}

// Exact sizes and percentages come from user input, never a model's arithmetic.
// Bind explicit Swedish controls before planning. Small models can otherwise
// prefer the previous subject over a short request such as "Rosett".
const subjects = {
  butterfly: /fjäril|butterfl/,
  heart: /hjärta|heart/,
  bow: /rosett|\bbows?\b/,
  flame: /flamma\b|flammor|låga\b|lågor|flames?\b/,
  star: /stjärna|stars?\b/,
  flower: /blomm|flower|daisy/,
  orbit: /planet|omloppsbana|orbit|saturn/,
  skull: /död?skall|skull/,
  grid: /rutnät|rutmönster|\bgrid/,
  dragon: /\bdrak(?:e|ar)|dragon/,
  zodiac: /stjärntecken|zodiac/,
  pocket: /fickkant|fickbård|pocket trim/,
};
const accents = {
  pink: /rosa|pink/,
  red: /röd|rubin|\bred\b/,
  blue: /blå|safir|blue/,
  silver: /silver|kristall/,
  gold: /guld|gold/,
  black: /svart|black/,
};
const styles = { tribal: /tribal/, y2k: /y2k/, minimal: /minimal/, coquette: /coquette/, gothic: /gotisk|gothic/ };
const signs = [
  'väduren',
  'oxen',
  'tvillingarna',
  'kräftan',
  'lejonet',
  'jungfrun',
  'vågen',
  'skorpionen',
  'skytten',
  'stenbocken',
  'vattumannen',
  'fiskarna',
];

function requestedControls(prompt, current) {
  const request = prompt
    .toLowerCase()
    .split(/\b(?:mot|till en ny|replace with|instead use)\b/)
    .at(-1);
  const fixed = {};
  const first = (table) =>
    Object.keys(table)
      .filter((key) => table[key].test(request))
      .sort((a, b) => request.search(table[a]) - request.search(table[b]))[0];
  const subject = first(subjects);
  const accent = first(accents);
  const style = first(styles);
  if (subject) fixed.kind = subject;
  if (
    /^(?:lägg till|ta bort|inga|utan|add |remove |without )/.test(request) &&
    /hjärtan|stjärnor|glitter|stars|hearts/.test(request)
  )
    fixed.kind = current.kind;
  if (accent) fixed.hue = accent;
  if (style) fixed.style = style;
  const words = request.split(/[^\p{L}]+/u);
  const sign = fields.sign.enum.find((s, i) => words.includes(s) || words.includes(signs[i]));
  if (sign && (fixed.kind === 'zodiac' || current.kind === 'zodiac' || !fixed.kind)) {
    fixed.kind = 'zodiac';
    fixed.sign = sign;
  }
  if ((fixed.kind || current.kind) === 'butterfly') {
    if (/asymmetr/.test(request)) fixed.wing = 'asymmetric';
    else if (/spetsig|pointed|sharp/.test(request)) fixed.wing = 'sharp';
    else if (/runda|round/.test(request)) fixed.wing = 'round';
    else if (/eldving|flamving|flammande|fiery wings/.test(request)) fixed.wing = 'fire';
  }
  if (/(?:utan|inga|ta bort|without)\s+(?:små\s+)?(?:dekor|stjärn|hjärt|glitter)/.test(request))
    fixed.decoration = 'none';
  else if (/stjärnor|stars\b/.test(request)) fixed.decoration = 'stars';
  else if (/hjärtan|hearts\b/.test(request)) fixed.decoration = 'hearts';
  else if (/glitter|sparkles/.test(request)) fixed.decoration = 'sparkles';
  const copies = request.match(
    /\b(två|tre|fyra|fem|two|three|four|five|[2-5])\s+(?:rad|kolumn|row|column|gånger|times)/
  );
  if (copies) {
    const numbers = ['två', 'tre', 'fyra', 'fem', 'two', 'three', 'four', 'five'];
    fixed.repeat = Number(copies[1]) || (numbers.indexOf(copies[1]) % 4) + 2;
  }
  return fixed;
}

const system = [
  'Convert the latest Swedish request to an English icon illustration, then classify the requested design using the JSON controls.',
  'First write a brief English imagePrompt describing ONLY what the person just requested, up to 30 words. For a new motif keep their actual subject even if controls do not have it. Omit measurements, stone counts, text and the item of clothing. For an edit with no subject, use previous motif and apply the requested changes.',
  'Then set the recipe. Preserve previous values where the request does not override them. The request always has priority over the previous design and preferences.',
  'Mapping: rosett=bow, döskalle=skull, fjäril=butterfly, låga=flame, drake=dragon, rutig=grid, hjärta=heart, blomma=flower, ficka=pocket, stjärntecken=zodiac, stjärnor=stars, stjärna=star, minimalistisk=minimal, silver=silver, guld=gold, röd=red, blå=blue, svart=black, rosa=pink. Use sign none except zodiac, wing auto except butterfly.',
  'Detail 1 is simple, 3 intricate. Controls:',
  ...Object.entries(controls).map(([key, spec]) => key + ': ' + spec.enum.join(', ')),
].join('\n');

export async function interpret({ prompt, recipe = {}, profile = '' }, signal) {
  if (
    typeof prompt !== 'string' ||
    !prompt.trim() ||
    prompt.length > 600 ||
    typeof profile !== 'string' ||
    profile.length > 300
  )
    throw new Error('Kontrollera beskrivningen och stilprofilen.');
  signal?.throwIfAborted();
  const current = { ...defaults, ...cleanRecipe(recipe) };
  const fixed = requestedControls(prompt, current);
  const physical = dimensions(prompt, current);
  const context = { ...current, ...fixed };
  const visual = Object.fromEntries(Object.keys(controls).map((k) => [k, context[k]]));
  const user =
    (profile ? 'Preferences: ' + profile + '\n' : '') +
    'Base design: ' +
    JSON.stringify(visual) +
    '\nLatest request (must follow): ' +
    prompt.trim();
  if (!(await textStatus())) throw new Error(offline);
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
      format,
      options: { temperature: 0, num_predict: 300, num_ctx: 4096 },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
  });
  if (
    reply.done !== true ||
    reply.model !== model ||
    typeof reply.message?.content !== 'string' ||
    reply.message.content.length > 4096
  )
    throw new Error(malformed);
  let result;
  try {
    result = JSON.parse(reply.message.content);
  } catch {
    throw new Error(malformed);
  }
  if (typeof result?.imagePrompt !== 'string' || !result.imagePrompt.trim() || result.imagePrompt.length > 320)
    throw new Error(malformed);
  if (result.recipe?.sign === 'none') delete result.recipe.sign;
  const patch = cleanRecipe(result.recipe, true);
  return {
    recipe: { ...current, ...patch, ...fixed, ...physical },
    imagePrompt: result.imagePrompt.trim(),
  };
}
