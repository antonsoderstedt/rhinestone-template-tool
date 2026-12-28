import { initialDesign, sources } from '../alphabets/data';
import { editLetters, placeLetters, planLetters, wordDots } from '../alphabets/build';
import { fitBend } from '../alphabets/bendFit';
import {
  familyDesign,
  familyFaces,
  familyId,
  sameFamilyGeometry,
  sportExtra,
  sportWord,
  withSportExtra,
} from '../alphabets/families';
import { nice } from '../project';
import { dotBounds } from '../scene';
import { WidthChoice, type Edit } from './commands';
import type { Context } from './propose';

// Both entry points use the same type source, default tracking, width fit,
// placement checks and editable letterDesign. Never substitute a text face.
export async function proposeWord({ p, id, zone }: Context, e: Edit) {
  const current = p.layers.find((l) => l.id === id && l.side === p.garment.side && !l.hidden);
  const creating = e.lettering !== undefined;
  const own = e.alphabet === 'own';
  const previous = own || !creating ? current?.letterDesign : initialDesign;
  if (own && previous?.mode !== 'own')
    throw Error('Markera ett ord med ditt eget alfabet eller läs in det i Text → Strasstypsnitt.');
  if (!previous) throw Error('Markera en redigerbar strasstext på plagget eller välj Text → Strasstypsnitt.');
  if (!creating && current?.locked) throw Error('Lås upp lagret under Lager först.');
  if (previous.mode === 'warp') throw Error('Justera den formade texten i Text → Strasstypsnitt.');
  if (previous.seam && !creating) {
    if (e.bend !== undefined)
      throw Error('Texten följer en söm. Välj Räta ut i Text → Strasstypsnitt innan du ändrar böjningen.');
    if (e.width !== undefined || e.scale !== undefined)
      throw Error('Texten följer en söm. Justera bredden i verktygsraden ovanför arbetsytan.');
  }
  if (
    Object.keys(e).some(
      (key) =>
        ![
          'alphabet',
          'lettering',
          'replacement',
          'letterSpacing',
          'letterShift',
          'bend',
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
  const requested = familyFaces.find((f) => f.id === e.alphabet);
  if (!requested && (e.alphabet === 'queen' || e.alphabet?.startsWith('sport-')))
    throw Error('Det här alfabetet saknas här. Öppna Studio 3 på datorn med de lokala SS10-alfabeten.');
  const base = requested ? familyDesign(previous, requested.id) : previous;
  const family = requested?.id ?? familyId(base);
  const face = familyFaces.find((f) => f.id === family);
  const source = base.mode === 'own' || !creating ? base.source : e.alphabet!;
  const font = sources.find((f) => f.id === source);
  const ss = e.ss ?? base.ss;
  if (face && ss !== 'SS10')
    throw Error(face.family + ' är gjort för SS10. Ändra bredden eller välj ett annat alfabet.');
  if (base.mode === 'registered' && (!font || !font.sizes.includes(ss)))
    throw Error(
      (font?.label ?? 'Alfabetet') +
        ' saknar ' +
        ss +
        '. Välj ' +
        (font?.sizes.join(', ') || 'ett annat alfabet') +
        '.'
    );
  const word = e.lettering ?? e.replacement ?? base.word;
  const bend = e.bend ?? base.bend;
  if (!Number.isFinite(bend) || Math.abs(bend) > 55) throw Error('Välj en böjning mellan −55° och 55°.');
  const extra = sportExtra(base);
  let design = editLetters(base, {
    word: extra === undefined ? word : sportWord(word),
    bend,
    source,
    layout: 'word',
    ss,
    color: e.color ?? base.color,
    widthOverride: 0,
    budget: e.budget ?? base.budget,
  });
  const spacing = e.letterSpacing !== undefined || e.letterShift !== undefined;
  if (spacing) {
    const value = e.letterSpacing ?? (extra ?? design.tracking) + e.letterShift!;
    if (!Number.isFinite(value) || value < 0 || value > 50)
      throw Error(
        extra === undefined
          ? 'Välj ett bokstavsavstånd mellan 0 och 50 mm.'
          : 'Välj 0–15 mm i steg om 0,5 mm.'
      );
    design = extra === undefined ? { ...design, tracking: value } : withSportExtra(design, value);
  }
  const resetWidth =
    creating ||
    spacing ||
    (requested && !sameFamilyGeometry(familyId(previous), requested.id)) ||
    e.replacement !== undefined;
  if (previous.seam && !creating) {
    // Use the toolbar's path reflow, including its original scale and collision
    // checks. placeLetters alone would detach the word from its seam.
    const { applyEdit } = await import('../toolbar/edits');
    const { project } = await applyEdit(p, [id], {
      kind: 'letters',
      design: { ...design, widthOverride: resetWidth ? 0 : previous.widthOverride },
    });
    return { project, id, note: '”' + design.word + '” följer den sparade sömmen.' };
  }
  const resized = current?.dots && Math.abs(dotBounds(current.dots).w - current.width) > 0.01;
  const savedWidth = current && (resized || e.ss) ? current.width : base.widthOverride;
  const explicitSize = e.width !== undefined || e.scale !== undefined;
  const fit = await fitBend({
    ...design,
    widthOverride: bend && !resetWidth && !explicitSize ? savedWidth : 0,
  });
  const min = fit.minimum;
  const width =
    e.width ??
    (e.scale !== undefined
      ? (resetWidth ? dotBounds(wordDots(fit.plan, fit.design)).w : current!.width) * e.scale
      : resetWidth || bend
        ? fit.design.widthOverride
        : savedWidth);
  const label = face
    ? face.family + ' · ' + face.variant
    : base.mode === 'own'
      ? 'Eget alfabet'
      : font!.label;
  if ((explicitSize || (width && !bend)) && width < min - 0.00001)
    throw new WidthChoice(
      label + ' i ' + ss + ' behöver minst ' + nice(min) + ' mm. Välj en större bredd.',
      min
    );
  design = { ...fit.design, widthOverride: width };
  const plan = width !== fit.design.widthOverride ? await planLetters(design) : fit.plan;
  const placed = await placeLetters(p, creating ? undefined : id, design, plan, zone);
  const tracking = sportExtra(design);
  return {
    ...placed,
    note:
      [
        label,
        '”' + design.word + '”',
        ss,
        tracking !== undefined
          ? '+' + nice(tracking) + ' mm mellan bokstäverna'
          : spacing
            ? 'bokstavsavstånd ' + nice(design.tracking) + ' mm'
            : '',
        design.bend ? 'böjning ' + nice(design.bend) + '°' : '',
        'minst ' + nice(min) + ' mm',
      ]
        .filter(Boolean)
        .join(' · ') +
      (fit.widened && !explicitSize
        ? '. För att hålen ska hållas isär blir texten ' +
          nice(dotBounds(wordDots(plan, design)).w) +
          ' mm bred. Hålstorleken är oförändrad.'
        : '. Redigera i Text → Strasstypsnitt.'),
  };
}
