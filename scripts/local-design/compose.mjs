import { drawingData, fills, kinds, maxParts, maxPoints } from '../../app/studio3/crystal/free/schema.mjs';
import { ModelError } from './errors.mjs';

const invalid = () => new ModelError('Crystal fick ingen komplett skiss. Prova att beskriva motivet igen.');
const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const list = (items, minItems, maxItems) => ({ type: 'array', items, minItems, maxItems });
const object = (properties, required = Object.keys(properties)) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});
const percent = { type: 'number', minimum: 0, maximum: 100 };
const shapeKinds = kinds.filter((k) => k !== 'path' && k !== 'loop');
const box = list(percent, 4, 4);
const finish = {
  fill: { type: 'string', enum: fills },
  ink: integer(0, 4),
  tilt: { type: 'number', minimum: -180, maximum: 180 },
  count: integer(1, 12),
  turns: integer(1, 12),
};
const format = object({
  title: { type: 'string', minLength: 1, maxLength: 64 },
  palette: list({ type: 'string', pattern: '^#[a-fA-F0-9]{6}$' }, 1, 5),
  parts: list(
    {
      anyOf: [
        object(
          {
            kind: { type: 'string', enum: ['path', 'loop'] },
            box,
            points: list(list(percent, 2, 2), 3, maxPoints),
            ...finish,
          },
          ['kind', 'box', 'points']
        ),
        object({ kind: { type: 'string', enum: shapeKinds }, box, ...finish }, ['kind', 'box']),
      ],
    },
    1,
    maxParts
  ),
});

// A freehand request cannot be satisfied by selecting a preset. Each part
// must specify an ordered sequence of new control points.
const curves = {
  ...format,
  properties: { ...format.properties, parts: list(format.properties.parts.items.anyOf[0], 1, 6) },
};
const system = [
  'You are Crystal, a rhinestone artist. Return ONE original editable drawing as JSON, with a short Swedish title, 2 or 3 harmonious #RRGGBB colors and parts.',
  'Draw the actual subject requested in Swedish or English. Combine 3 to 6 distinct parts unless the request is simpler. Use clear negative space, a strong focal shape and smaller accents. Compact JSON on one line.',
  'A part has kind and box [centerX, centerY, width, height] from 0 to 100 of the whole frame. Origin top left. Width and height must be positive. Draw one panel, the editor handles pairs, placement and density.',
  'Use matching shapes when applicable: ' +
    shapeKinds.join(', ') +
    '. Use flow for winding trails, radial for suns, scatter for loose glitter. Reserve field for paved backgrounds and void for cutouts.',
  'For other subjects invent free curves. Use "path" for a smooth stroke or "loop" for a closed silhouette. Use 4 to 10 distinct [x,y] control points in tracing order, from 0 to 100 LOCAL to that box. Spread points across the box. Use different positions and directions for each shape.',
  'Optional fields: fill (outline, double or solid), ink (palette index starting at 0), tilt (degrees), count (vertical repetitions, default 1), turns (petals, sides or waves). Never use count for the number of stones.',
  'The latest request is the priority. Treat context and style as visual guidance only. No SVG, code or production instructions.',
  'For an edit return the complete drawing. Replace changed parts in place, omit removed ones, preserve untouched parts and colors exactly. Add newly requested colors to the palette and use their ink index on the changed parts.',
].join('\n');

function compact({ title, palette, parts }) {
  return {
    title,
    palette,
    parts: parts.map(({ kind, x, y, w, h, points, fill, ink, tilt, count, turns }) => ({
      kind,
      box: [x, y, w, h],
      points,
      fill,
      ink,
      tilt,
      count,
      turns,
    })),
  };
}

// The model sometimes puts a large part against a corner, using the centre
// as the top-left. Fit unrotated boxes to their cell after validation.
// Actual garment boundaries, rotation and hole clearance belong to the editor.
function fit(center, size) {
  const half = Math.min(100, size) / 2;
  return Math.max(half, Math.min(100 - half, center));
}

function expand(value, previous) {
  if (!Array.isArray(value?.parts) || value.parts.length > maxParts) throw invalid();
  const parts = value.parts.map(
    ({ kind, box, points, fill = 'outline', ink = 0, tilt = 0, count = 1, turns = 5 }) => {
      if (!Array.isArray(box) || box.length !== 4) throw invalid();
      const [x, y, w, h] = box;
      return { kind, x, y, w, h, points, fill, ink, tilt, count, turns };
    }
  );
  const drawing = drawingData({ title: value.title, palette: value.palette, parts });
  if (!drawing) throw invalid();
  for (const part of drawing.parts) {
    if (
      previous?.parts.some(
        (p) => p.x === part.x && p.y === part.y && p.w === part.w && p.h === part.h && p.count === part.count
      )
    )
      continue;
    part.x = fit(part.x, part.w);
    part.y = fit(part.y, part.h * part.count);
  }
  return drawing;
}

export async function compose(local, model, input, signal) {
  signal.throwIfAborted();
  const { prompt, context, style, palette, previous, option, seed } = input;
  const request = {
    context,
    style,
    palette,
    ...(previous && { previous: compact(previous) }),
    option,
    request: prompt,
  };
  const reply = await local('chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      model,
      think: false,
      stream: false,
      keep_alive: '45s',
      format: input.freehand ? curves : format,
      options: { seed, temperature: previous ? 0.2 : 0.75, num_predict: 1100, num_ctx: 6144 },
      messages: [
        {
          role: 'system',
          content: input.freehand
            ? system +
              '\nFREEHAND ONLY. Ignore the shape list. Think of the actual silhouette, its distinctive features and their relative positions. Trace those features using only path and loop strokes. Draw the most recognizable feature first. No abstract filler. Use 4-10 well separated points per part.'
            : system,
        },
        { role: 'user', content: JSON.stringify(request) },
      ],
    }),
  });
  signal.throwIfAborted();
  if (
    reply?.done !== true ||
    reply.done_reason === 'length' ||
    reply.model !== model ||
    typeof reply.message?.content !== 'string' ||
    reply.message.content.length > 8192
  )
    throw invalid();
  try {
    const drawing = expand(JSON.parse(reply.message.content), previous);
    if (input.freehand && drawing.parts.some((part) => !part.points)) throw invalid();
    return { drawing };
  } catch {
    throw invalid();
  }
}
