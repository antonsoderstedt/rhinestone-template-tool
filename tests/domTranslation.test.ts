import { describe, expect, it } from 'vitest';
import { shouldSkip, translateExact } from '../app/lib/domTranslation';

describe('translating text that is not written through t() (plan A9)', () => {
  it('translates a whole text and keeps the whitespace around it', () => {
    expect(translateExact('sv', '  Zoom in  ')).toBe('  Zooma in  ');
    expect(translateExact('sv', '\n   Settings\n')).toBe('\n   Inställningar\n');
  });

  it('leaves English alone, and anything that is not exactly a known text', () => {
    expect(translateExact('en', 'Zoom in')).toBe('Zoom in');
    expect(translateExact('sv', 'Zoom in a little')).toBe('Zoom in a little');
    expect(translateExact('sv', 'x')).toBe('x');
    expect(translateExact('sv', 'Mia Rose design')).toBe('Mia Rose design');
  });

  it('translates the sentences with numbers in them that are made in code', () => {
    expect(translateExact('sv', '1 layer · full front')).toBe('1 lager · hela framsidan');
    expect(translateExact('sv', '3 layers · left chest')).toBe('3 lager · vänster bröst');
    expect(translateExact('sv', '127 stones · grid on')).toBe('127 stenar · rutnät på');
    expect(translateExact('sv', 'Design canvas. 127 stones, about 126 by 41 millimetres. 2 selected.')).toBe('Designyta. 127 stenar, ungefär 126 gånger 41 millimeter. 2 markerade.');
    expect(translateExact('sv', 'Design canvas. Nothing here yet.')).toBe('Designyta. Inget här än.');
    expect(translateExact('sv', '2 layers elsewhere, not exported')).toBe('2 lager på andra platser, exporteras inte');
    expect(translateExact('en', '1 layer · full front')).toBe('1 layer · full front');
  });

  it('translates favourites, storage and time sentences', () => {
    expect(translateExact('sv', 'Add Mia design to favorites')).toBe('Lägg till Mia design som favorit');
    expect(translateExact('sv', "9% of this browser's storage is used")).toBe('9 % av den här webbläsarens lagring används');
    expect(translateExact('sv', '2 days ago')).toBe('för 2 dagar sedan');
    expect(translateExact('sv', '127 stones · SS10')).toBe('127 stenar · SS10');
  });

  it('never touches fields the user types in, or marked parts', () => {
    expect(shouldSkip({ tagName: 'TEXTAREA' })).toBe(true);
    expect(shouldSkip({ tagName: 'INPUT' })).toBe(true);
    expect(shouldSkip({ tagName: 'DIV', isContentEditable: true })).toBe(true);
    expect(shouldSkip({ tagName: 'DIV', closest: (selector: string) => (selector.includes('data-no-translate') ? {} : null) })).toBe(true);
    expect(shouldSkip({ tagName: 'DIV', closest: () => null })).toBe(false);
    expect(shouldSkip(null)).toBe(true);
  });

  it('translates the messages the engine and the calibration status make in English (Swedish mode showed them untranslated)', () => {
    expect(translateExact('sv', 'Estimated output: 212.8 × 41.9 mm, 184 stone(s). Values are provisional until calibrated.')).toBe('Beräknad storlek: 212.8 × 41.9 mm, 184 sten(ar). Värdena är preliminära tills kalibrering är gjord.');
    expect(translateExact('sv', 'SS10: the standard value for this material (3.43 mm). Not measured on yours; a test patch is worth cutting.')).toContain('standardvärdet');
    expect(translateExact('sv', 'SS6: measured on your material (2.5 mm), in "My profile".')).toBe('SS6: uppmätt på ditt material (2.5 mm), i "My profile".');
    expect(translateExact('sv', 'SS12: only a starting value. Calibrate it before you cut for real.')).toContain('startvärde');
    expect(translateExact('sv', 'Fits a 12 × 12 in mat.')).toBe('Ryms på en 12 × 12 tum-matta.');
  });

  it('translates the export-time fixes and their toasts', () => {
    expect(translateExact('sv', '27 % of the artwork is thinner than SS10 stones')).toBe('27 % av bilden är tunnare än SS10-stenar');
    expect(translateExact('sv', 'Make it 230 mm wide')).toBe('Gör den 230 mm bred');
    expect(translateExact('sv', 'Use SS6 stones')).toBe('Använd SS6-stenar');
    expect(translateExact('sv', '2 stone sizes in this design: SS6 and SS10')).toBe('2 stenstorlekar i den här designen: SS6 och SS10');
    expect(translateExact('sv', 'Made the artwork 230 mm wide so its thin parts get stones.')).toContain('230 mm bred');
    expect(translateExact('sv', 'Using SS12 stones: fewer stones to cut, weed and set.')).toContain('SS12-stenar');
  });

  it('translates the cutting checks of the export', () => {
    expect(translateExact('sv', 'Stones "a-1" and "b-2" are 0.120 mm apart (minimum 0.300 mm).')).toBe('Stenarna "a-1" och "b-2" ligger 0.120 mm ifrån varandra (minst 0.300 mm).');
    expect(translateExact('sv', 'Stones "a" and "b" are -0.500 mm apart (minimum 0.00 mm). Overlapping holes will tear the material.')).toContain('river sönder');
    expect(translateExact('sv', 'This design has 4,200 stones (more than 2000). It will take a long time to cut and weed, and a lot of stones to set.')).toContain('4,200 stenar');
    expect(translateExact('sv', 'The design is 400.0 × 90.0 mm. Fits a 12 × 12 in mat.')).toBe('Designen är 400.0 × 90.0 mm. Ryms på en 12 × 12 tum-matta.');
    expect(translateExact('sv', 'Separate overlapping stones or increase the spacing between them.')).toContain('Flytta isär');
    expect(translateExact('sv', 'Template width (500.0 mm) exceeds maximum allowed (292 mm).')).toContain('överstiger');
  });
});

