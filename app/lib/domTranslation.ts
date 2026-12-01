/**
 * The safety net under `t()`: text that is not written through `the t function` (labels in data tables, messages made far from a
 * component) is still translated when it is shown, by looking the exact text up in the dictionary. Only whole-text matches
 * are changed, so nothing the user typed is touched unless it is exactly a known interface text.
 *
 * Pure parts (`shouldSkip`, `translateExact`) are separate from the DOM walking so they can be tested.
 */

import { SV } from './i18n/sv';
import type { Language } from './i18n';

export const TRANSLATED_ATTRIBUTES = ['title', 'aria-label', 'placeholder', 'alt'] as const;

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
/** A name that is written in lower case in a sentence ("full front"), looked up in the dictionary by its capitalised form. */
const word = (text: string) => lowerFirst(SV[cap(text)] ?? text);
const layers = (n: string) => `${n} ${Number(n) === 1 ? 'lager' : 'lager'}`;

/**
 * Sentences with a number or a name in them that are made in code far from a component (the status chips, the screen reader
 * description of the canvas). Each pattern maps one English shape to its Swedish.
 */
export const SENTENCE_PATTERNS: ReadonlyArray<{ pattern: RegExp; to: (m: RegExpExecArray) => string }> = [
  { pattern: /^(\d+) layers? · (.+)$/, to: (m) => `${layers(m[1]!)} · ${word(m[2]!)}` },
  { pattern: /^(\d+) layers? elsewhere, not exported$/, to: (m) => `${layers(m[1]!)} på andra platser, exporteras inte` },
  { pattern: /^Empty (.+) placement$/, to: (m) => `Tom placering: ${word(m[1]!)}` },
  { pattern: /^(\d+) stones? · grid (on|off)$/, to: (m) => `${m[1]} stenar · rutnät ${m[2] === 'on' ? 'på' : 'av'}` },
  {
    pattern: /^Design canvas\. (\d+) stones?, about (\d+) by (\d+) millimetres\.(?: (\d+) selected\.)?$/,
    to: (m) => `Designyta. ${m[1]} stenar, ungefär ${m[2]} gånger ${m[3]} millimeter.${m[4] ? ` ${m[4]} markerade.` : ''}`,
  },
  { pattern: /^Design canvas\. Nothing here yet\.$/, to: () => 'Designyta. Inget här än.' },
  { pattern: /^Add (.+) to favorites$/, to: (m) => `Lägg till ${m[1]} som favorit` },
  { pattern: /^Remove (.+) from favorites$/, to: (m) => `Ta bort ${m[1]} som favorit` },
  { pattern: /^(\d+)% of this browser's storage is used$/, to: (m) => `${m[1]} % av den här webbläsarens lagring används` },
  { pattern: /^(\d+) stones · (SS\d+)$/, to: (m) => `${m[1]} stenar · ${m[2]}` },
  { pattern: /^Last backed up (.+)$/, to: (m) => `Senast säkerhetskopierad ${m[1]}` },
  { pattern: /^(\d+) minutes? ago$/, to: (m) => `för ${m[1]} min sedan` },
  { pattern: /^(\d+) hours? ago$/, to: (m) => `för ${m[1]} h sedan` },
  { pattern: /^(\d+) days? ago$/, to: (m) => `för ${m[1]} dagar sedan` },
  { pattern: /^(\d+) stones$/, to: (m) => `${m[1]} stenar` },
  { pattern: /^(\d+) stone$/, to: () => '1 sten' },
  { pattern: /^(.+) \((.+)\) requires physical calibration before production use\. Cut a calibration sheet first\.$/, to: (m) => `${m[1]} (${m[2]}) kräver fysisk kalibrering innan produktion. Skär ett kalibreringsark först.` },
  { pattern: /^(.+) requires an approved calibration profile before production export\.$/, to: (m) => `${m[1]} kräver en godkänd kalibreringsprofil innan produktionsexport.` },
  { pattern: /^(\d+) % of the artwork is thinner than (SS\d+) stones$/, to: (m) => `${m[1]} % av bilden är tunnare än ${m[2]}-stenar` },
  { pattern: /^Make it (\d+) mm wide$/, to: (m) => `Gör den ${m[1]} mm bred` },
  { pattern: /^Use (SS\d+) stones$/, to: (m) => `Använd ${m[1]}-stenar` },
  { pattern: /^(\d+) stone sizes in this design: (.+)$/, to: (m) => `${m[1]} stenstorlekar i den här designen: ${m[2].replace(/ and /g, ' och ')}` },
  { pattern: /^Made the artwork (\d+) mm wide so its thin parts get stones\.$/, to: (m) => `Gjorde bilden ${m[1]} mm bred så att de tunna delarna får stenar.` },
  { pattern: /^Using (SS\d+) stones so the thin parts get stones\.$/, to: (m) => `Använder ${m[1]}-stenar så att de tunna delarna får stenar.` },
  { pattern: /^Using (SS\d+) stones: fewer stones to cut, weed and set\.$/, to: (m) => `Använder ${m[1]}-stenar: färre stenar att skära, rensa och sätta.` },
  { pattern: /^This calibration is (\d+) months old\. A worn blade changes the holes: cut a new test patch before a big job\.$/, to: (m) => `Den här kalibreringen är ${m[1]} månader gammal. En sliten kniv ändrar hålen: skär en ny testbit före ett stort jobb.` },
  { pattern: /^This calibration is (\d+) months old\. Plan a new test patch soon\.$/, to: (m) => `Den här kalibreringen är ${m[1]} månader gammal. Planera en ny testbit snart.` },
  { pattern: /^Stones "(.+)" and "(.+)" are (-?[\d.]+) mm apart \(minimum ([\d.]+) mm\)\.(?: Overlapping holes will tear the material\.)?$/, to: (m) => `Stenarna "${m[1]}" och "${m[2]}" ligger ${m[3]} mm ifrån varandra (minst ${m[4]} mm).${m[0].includes('tear') ? ' Hål som överlappar river sönder materialet.' : ''}` },
  { pattern: /^This design has ([\d,]+) stones \(more than ([\d,]+)\)\. It will take a long time to cut and weed, and a lot of stones to set\.$/, to: (m) => `Den här designen har ${m[1]} stenar (mer än ${m[2]}). Det tar lång tid att skära och rensa, och många stenar att sätta.` },
  { pattern: /^Template width \(([\d.]+) mm\) exceeds maximum allowed \((\d+) mm\)\.$/, to: (m) => `Mallens bredd (${m[1]} mm) överstiger det tillåtna (${m[2]} mm).` },
  { pattern: /^Template height \(([\d.]+) mm\) exceeds maximum allowed \((\d+) mm\)\.$/, to: (m) => `Mallens höjd (${m[1]} mm) överstiger det tillåtna (${m[2]} mm).` },
  { pattern: /^Template width \(([\d.]+) mm\) is below minimum \((\d+) mm\)\.$/, to: (m) => `Mallens bredd (${m[1]} mm) är under minimum (${m[2]} mm).` },
  { pattern: /^Template height \(([\d.]+) mm\) is below minimum \((\d+) mm\)\.$/, to: (m) => `Mallens höjd (${m[1]} mm) är under minimum (${m[2]} mm).` },
  { pattern: /^The design is ([\d.]+) × ([\d.]+) mm\. (.+)$/, to: (m) => `Designen är ${m[1]} × ${m[2]} mm. ${SV[m[3]!] ?? m[3]}` },
  { pattern: /^Stone size (SS\d+) is not listed as supported by (.+)\. Verify compatibility before cutting\.$/, to: (m) => `Stenstorlek ${m[1]} står inte som stödd av ${m[2]}. Kontrollera att den passar innan du skär.` },
  { pattern: /^Template has (\d+) stone\(s\) but minimum required is (\d+)\.$/, to: (m) => `Mallen har ${m[1]} sten(ar) men minimum är ${m[2]}.` },
  { pattern: /^View link copied\. It works until (.+)\.$/, to: (m) => `Visningslänken är kopierad. Den gäller till ${m[1]}.` },
  { pattern: /^View link made: (.+)$/, to: (m) => `Visningslänk skapad: ${m[1]}` },
  { pattern: /^Estimated output: ([\d.]+) × ([\d.]+) mm, (\d+) stone\(s\)\. Values are provisional until calibrated\.$/, to: (m) => `Beräknad storlek: ${m[1]} × ${m[2]} mm, ${m[3]} sten(ar). Värdena är preliminära tills kalibrering är gjord.` },
  { pattern: /^(SS\d+): the standard value for this material \(([\d.]+) mm\)\. Not measured on yours; a test patch is worth cutting\.$/, to: (m) => `${m[1]}: standardvärdet för det här materialet (${m[2]} mm). Inte uppmätt på ditt; en testbit är värd att skära.` },
  { pattern: /^(SS\d+): measured on your material \(([\d.]+) mm\), in "(.+)"\.$/, to: (m) => `${m[1]}: uppmätt på ditt material (${m[2]} mm), i "${m[3]}".` },
  { pattern: /^(SS\d+): only a starting value\. Calibrate it before you cut for real\.$/, to: (m) => `${m[1]}: bara ett startvärde. Kalibrera det innan du skär på riktigt.` },
];

/** The text with its surrounding whitespace kept, translated when the whole trimmed text is a known string. */
export function translateExact(language: Language, text: string): string {
  if (language !== 'sv') return text;
  const trimmed = text.trim();
  if (trimmed.length < 2) return text;
  let hit: string | undefined = SV[trimmed];
  if (hit === undefined) {
    for (const rule of SENTENCE_PATTERNS) {
      const match = rule.pattern.exec(trimmed);
      if (match) {
        hit = rule.to(match);
        break;
      }
    }
  }
  if (hit === undefined || hit === trimmed) return text;
  const start = text.indexOf(trimmed);
  return text.slice(0, start) + hit + text.slice(start + trimmed.length);
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'CODE', 'PRE']);

/** Parts of the page whose text is never interface text. */
export function shouldSkip(element: { tagName?: string; isContentEditable?: boolean; closest?: (selector: string) => unknown } | null): boolean {
  if (!element) return true;
  if (element.tagName && SKIP_TAGS.has(element.tagName.toUpperCase())) return true;
  if (element.isContentEditable) return true;
  return Boolean(element.closest?.('[data-no-translate], textarea, [contenteditable="true"]'));
}
