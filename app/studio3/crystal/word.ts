import { initialDesign, sources } from '../alphabets/data';
import { editLetters, minimumWordWidth, placeLetters, planLetters, wordDots } from '../alphabets/build';
import { nice } from '../project';
import { WidthChoice, type Edit } from './commands';
import type { Context } from './propose';

// Both entry points use the same type source, default tracking, width fit,
// placement checks and editable letterDesign. Never substitute a text face.
export async function proposeWord({ p, id, zone }: Context, e: Edit) {
  const current = p.layers.find((l) => l.id === id && l.side === p.garment.side && !l.hidden);
  const creating = e.lettering !== undefined;
  const own = e.alphabet === 'own';
  const base = own || !creating ? current?.letterDesign : initialDesign;
  if (!base || (own && base.mode !== 'own'))
    throw Error('Markera ett ord med ditt eget alfabet eller läs in det i Text → Strasstypsnitt.');
  if (!creating && current?.locked) throw Error('Lås upp lagret under Lager först.');
  if (base.seam || base.mode === 'warp') throw Error('Justera den formade texten i Text → Strasstypsnitt.');
  if (
    Object.keys(e).some(
      (key) =>
        ![
          'alphabet',
          'lettering',
          'width',
          'scale',
          'budget',
          'ss',
          'color',
          'rotation',
          'moveX',
          'moveY',
          'flip',
          'pair',
          'pockets',
          'pocketAnchor',
        ].includes(key)
    )
  )
    throw Error('Välj först ett ord med bredd, stenstorlek och färg. Fler textval finns i Strasstypsnitt.');
  const source = own || !creating ? base.source : e.alphabet!;
  const font = sources.find((f) => f.id === source);
  const ss = e.ss ?? base.ss;
  if (base.mode === 'registered' && (!font || !font.sizes.includes(ss)))
    throw Error(
      (font?.label ?? 'Alfabetet') +
        ' saknar ' +
        ss +
        '. Välj ' +
        (font?.sizes.join(', ') || 'ett annat alfabet') +
        '.'
    );
  const design = editLetters(base, {
    word: e.lettering ?? base.word,
    source,
    layout: 'word',
    ss,
    color: e.color ?? base.color,
    widthOverride: 0,
    budget: e.budget ?? base.budget,
  });
  const unscaled = await planLetters(design);
  const min = minimumWordWidth(wordDots(unscaled, design));
  const width = e.width ?? (e.scale ? (current?.width ?? 0) * e.scale : creating ? 0 : current!.width);
  const label = base.mode === 'own' ? 'Eget alfabet' : font!.label;
  if ((e.width !== undefined || width) && width < min - 0.00001)
    throw new WidthChoice(
      label + ' i ' + ss + ' behöver minst ' + nice(min) + ' mm. Välj en större bredd eller mindre stenar.',
      min
    );
  design.widthOverride = width;
  const plan = width ? await planLetters(design) : unscaled;
  const placed = await placeLetters(p, creating ? undefined : id, design, plan, zone);
  return {
    ...placed,
    note:
      label +
      ' · ”' +
      design.word +
      '” · ' +
      ss +
      ' · minst ' +
      nice(min) +
      ' mm. Redigera i Text → Strasstypsnitt.',
  };
}
