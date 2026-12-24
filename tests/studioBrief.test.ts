import { expect, it } from 'vitest';
import { cleanRecipe, typeRequest, ideaMode } from '../studio2/atelierRecipes';
const butterfly = cleanRecipe({ kind: 'butterfly' });

it('routes new subjects before interpreting attributes or decoration as edits', () => {
  for (const prompt of [
    'En rosa ballonghund med vingar, 14 cm, utan dekoration',
    '2 rosa ballonghundar med vingar, 14 cm, utan dekoration',
    'En alien utan dekor',
    'En hund i spegelpar',
    'Rosa ballonghund med en fjärils vingar',
  ]) {
    expect(ideaMode(prompt, butterfly)).toBe('image');
  }
  for (const prompt of [
    'Gör vingarna spetsiga',
    'Spetsiga vingar',
    '14 cm',
    '300 stenar',
    '2 fjärilar',
    'Utan dekoration',
    'Två fjärilar med hjärtan',
  ]) {
    expect(ideaMode(prompt, butterfly)).toBe('form');
  }
});

it('retains the free illustration part when lettering also needs exact spelling', () => {
  expect(typeRequest('En ballonghund med vingar med texten ”O’Connor”')?.illustration).toBe(
    'En ballonghund med vingar',
  );
  expect(typeRequest('En ballonghund med ett hjärta och texten ”LUNA” under, 16 cm SS6')).toMatchObject({
    illustration: 'En ballonghund med ett hjärta',
    subject: undefined,
    text: 'LUNA',
    width: 160,
    ss: 'SS6',
  });
  expect(typeRequest('Skriv ”O’Connor” i fetstil')?.illustration).toBeFalsy();
  expect(typeRequest('En fjäril med texten Luna')?.illustration).toBeFalsy();
});

it('keeps apostrophes and internal punctuation including Swedish quotation marks', () => {
  for (const name of ['Rock ’n’ Roll', 'O’Connor', "O'Connor", "Rock 'n' Roll", 'Åsa & Örjan']) {
    for (const phrase of [
      `Text: ${name}`,
      `Skriv ”${name}” i fetstil`,
      `write "${name}"`,
      `text '${name}'`,
    ]) {
      expect(typeRequest(phrase)?.text, phrase).toEqual(name);
    }
  }
});

it('preserves both subjects, placement and measurements without treating quoted words as motifs', () => {
  expect(typeRequest('en fjäril med texten ”LUNA” under, 16 cm SS6')).toMatchObject({
    text: 'LUNA',
    subject: 'butterfly',
    position: 'below',
    width: 160,
    ss: 'SS6',
  });
  expect(typeRequest('Ett hjärta med texten LUNA ovanför, 16 cm')).toMatchObject({
    text: 'LUNA',
    subject: 'heart',
    position: 'above',
  });
  expect(typeRequest('Skriv ”FJÄRIL” i rosa')?.subject).toBeUndefined();
  expect(typeRequest('Skriv "LUNA" under en stjärna')?.subject).toBe('star');
  expect(typeRequest('Text ”1999” över en fjäril')?.position).toBe('above');
});
