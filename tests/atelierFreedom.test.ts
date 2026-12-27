import { describe, expect, it } from 'vitest';
import { applyIdea, cleanRecipe, descriptionFor, ideaMode, typeRequest } from '../studio2/atelierRecipes';

const start = cleanRecipe({ kind: 'butterfly', style: 'y2k' });

describe('choose the right studio without changing an active canvas', () => {
  it('types the requested spelling, including the original Swedish request', () => {
    for (const [phrase, text] of [
      ['en text där det står Habibi i ett bold typsnitt', 'Habibi'],
      ["A bold modern y2k-style text 'Habibi' with vibrant pink", 'Habibi'],
      ['Skriv ”Åsa & Örjan” med feta bokstäver, SS6', 'Åsa & Örjan'],
      ['Text: Ice Queen i fetstil', 'Ice Queen'],
    ]) {
      expect(typeRequest(phrase)).toMatchObject({ text, bold: true });
      expect(ideaMode(phrase, start)).toBe('text');
    }
    expect(typeRequest('Skriv "SS10 & 1999" med SS6')).toMatchObject({ text: 'SS10 & 1999', ss: 'SS6' });
    expect(typeRequest('Skriv "Habibi" i fetstil, max 195 stenar och 17 cm')).toMatchObject({
      text: 'Habibi',
      bold: true,
      budget: 195,
      width: 170,
    });
    expect(typeRequest('utan text eller ram')).toBeNull();
    expect(typeRequest('a heart, no text')).toBeNull();
  });
  it('keeps new subjects free, preserves instructions for existing shapes', () => {
    for (const idea of [
      'En ballonghund i neon',
      'En alien med stjärnor och hjärtan',
      'Katt med rosa hjärta',
    ]) {
      expect(ideaMode(idea, start)).toBe('image');
    }
    for (const idea of [
      'En rosett med glitter',
      'Färre stenar',
      'Ta bort stjärnorna',
      '20 % bredare',
      'Spetsiga vingar',
      'Fjäril med SS8',
    ]) {
      expect(ideaMode(idea, start)).toBe('form');
    }
    expect(ideaMode('En drake med hjärtan och stjärnor', start)).toBe('image');
    expect(applyIdea(start, {}, 'utan stil och utan dekoration')).toMatchObject({
      style: 'none',
      decoration: 'none',
    });
    expect(descriptionFor(cleanRecipe({ style: 'none', decoration: 'none' }))).not.toMatch(
      /y2k|none|fashion/i
    );
  });
  it('free pictures do not enforce a single subject, copy count or accent, but preserve real dimensions', () => {
    expect(
      applyIdea(start, {}, 'En eller två planeter med hjärtan och glitter, 7 cm, SS6', true)
    ).toMatchObject({ pair: false, width: 70, ss: 'SS6' });
    expect(() => applyIdea(start, {}, 'En planet med hjärtan och glitter, SS8', true)).toThrow('SS6');
  });
});
