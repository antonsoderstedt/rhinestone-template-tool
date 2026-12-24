// Both sides use the same closed vocabulary. A model can only suggest a known action.
export const suggestions = Object.freeze({
  airy: '20 % färre stenar',
  dense: 'Tät fyllning',
  rings: 'Fyll med ringar',
  spiral: 'Fyll i spiral',
  outline: 'Bara kontur',
  double: 'Dubbel kontur',
  flowing: 'Följ formen',
  mixed: 'Fyll luckor',
  fade: 'Tona nedåt',
  halo: 'Tona radiellt',
  bigger: 'Gör 15 % större',
  smaller: 'Gör 15 % mindre',
  mirror: 'Gör ett spegelpar',
  sharp: 'Mer detaljer',
  clean: 'Rensa ensamma stenar',
  plain: 'Utan dekor',
  compare: 'Visa fem varianter',
  dots: 'Omvandla egen bild',
  newImage: 'Skapa en ny AI-bild',
  text: 'Öppna strasstext',
  preview: 'Visa plagget i 3D',
  produce: 'Kontrollera produktionen',
  help: 'Visa tips',
});

export function instruction(value) {
  return typeof value === 'string' && Object.hasOwn(suggestions, value) ? suggestions[value] : undefined;
}
