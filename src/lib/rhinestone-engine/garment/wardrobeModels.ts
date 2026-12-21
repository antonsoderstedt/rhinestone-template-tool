// Flat patterns in garment millimetres. Width/height are the drawing's coordinate
// system, including the margins of the original photographs, never a cutting size.
type Kind = 'jeans' | 'tee' | 'hoodie' | 'accessory' | 'bottom';
type Audience = 'Dam' | 'Herr' | 'Barn' | 'Accessoarer' | 'Unisex';
type Section = 'Jeans' | 'T-shirts' | 'Toppar' | 'Hoodies' | 'Sweats' | 'Byxor & kjolar' | 'Väskor' | 'Övrigt';
type Model = [
  name: string,
  kind: Kind,
  width: number,
  height: number,
  color: string,
  audience: Audience,
  section: Section,
  style: string,
];
export const models: Record<string, Model> = {
  jeans: ['Jeans · raka', 'jeans', 1110, 1050, '#365776', 'Unisex', 'Jeans', 'jeans'],
  flare: ['Jeans · utsvängda', 'jeans', 1130, 1100, '#29272a', 'Dam', 'Jeans', 'flare'],
  tee: ['T-shirt · klassisk', 'tee', 870, 742, '#dcd7d0', 'Unisex', 'T-shirts', 'tee'],
  boxy: ['T-shirt · oversize', 'tee', 1060, 800, '#363348', 'Unisex', 'T-shirts', 'tee'],
  baby: ['T-shirt · kort', 'tee', 750, 600, '#e1adc1', 'Dam', 'T-shirts', 'baby'],
  hoodie: ['Hoodie', 'hoodie', 1060, 780, '#39394a', 'Unisex', 'Hoodies', 'hoodie'],
  relaxed: ['Hoodie · oversize', 'hoodie', 1210, 830, '#99897f', 'Unisex', 'Hoodies', 'hoodie'],
  tote: ['Tote bag', 'accessory', 380, 660, '#dfc9ad', 'Accessoarer', 'Väskor', 'tote'],
  wide: ['Jeans · vida', 'jeans', 636, 1060, '#751b37', 'Dam', 'Jeans', 'wide'],
  jogger: ['Joggers', 'bottom', 540, 1020, '#45404c', 'Unisex', 'Sweats', 'jogger'],
  tank: ['Linne · ribbat', 'tee', 406, 560, '#e1d5ce', 'Dam', 'Toppar', 'tank'],
  crew: ['Sweatshirt', 'tee', 938, 690, '#859a94', 'Unisex', 'Sweats', 'crew'],
  zip: ['Hoodie · med dragkedja', 'hoodie', 972, 820, '#5e6d80', 'Unisex', 'Hoodies', 'zip'],
  sport: ['Sporttröja', 'tee', 920, 764, '#205897', 'Herr', 'T-shirts', 'sport'],
  slim: ['Jeans · smala', 'jeans', 506, 1010, '#424862', 'Unisex', 'Jeans', 'slim'],
  cargo: ['Cargobyxor', 'bottom', 616, 1050, '#737459', 'Herr', 'Byxor & kjolar', 'cargo'],
  baggy: ['Jeans · baggy', 'jeans', 694, 1068, '#7896b3', 'Herr', 'Jeans', 'wide'],
  shorts: ['Jeansshorts', 'jeans', 540, 377, '#94b0cb', 'Dam', 'Jeans', 'shorts'],
  skirt: ['Jeanskjol', 'bottom', 540, 421, '#4d617a', 'Dam', 'Byxor & kjolar', 'skirt'],
  rib: ['Topp · långärmad', 'tee', 728, 550, '#593e48', 'Dam', 'Toppar', 'rib'],
  strap: ['Topp · smala band', 'tee', 409, 484, '#d0a6b0', 'Dam', 'Toppar', 'strap'],
  vneck: ['T-shirt · V-ringad', 'tee', 804, 666, '#a98cb6', 'Dam', 'T-shirts', 'vneck'],
  polo: ['Pikétröja', 'tee', 897, 737, '#214638', 'Herr', 'T-shirts', 'polo'],
  vest: ['Linne · basket', 'tee', 560, 733, '#962b3a', 'Herr', 'Toppar', 'tank'],
  cropped: ['Sweatshirt · kort', 'tee', 902, 486, '#c6bbdc', 'Dam', 'Sweats', 'crew'],
  sweat: ['Mjukisbyxor · vida', 'bottom', 639, 1030, '#b6a99f', 'Unisex', 'Sweats', 'sweat'],
  teeKids: ['T-shirt · barn', 'tee', 675, 545, '#f4c578', 'Barn', 'T-shirts', 'tee'],
  sportKids: ['Sporttröja · barn', 'tee', 660, 540, '#397a73', 'Barn', 'T-shirts', 'sport'],
  hoodieKids: ['Hoodie · barn', 'hoodie', 810, 608, '#7587b2', 'Barn', 'Hoodies', 'hoodie'],
  crewKids: ['Sweatshirt · barn', 'tee', 709, 510, '#ce8275', 'Barn', 'Sweats', 'crew'],
  jeansKids: ['Jeans · barn', 'jeans', 846, 786, '#517391', 'Barn', 'Jeans', 'jeans'],
  joggerKids: ['Joggers · barn', 'bottom', 399, 768, '#586572', 'Barn', 'Sweats', 'jogger'],
  shortsKids: ['Jeansshorts · barn', 'jeans', 398, 306, '#7389a0', 'Barn', 'Jeans', 'shorts'],
  miniTote: ['Tote bag · mini', 'accessory', 255, 400, '#cf9ca8', 'Accessoarer', 'Väskor', 'tote'],
  shopper: ['Shoppingväska', 'accessory', 526, 556, '#314658', 'Accessoarer', 'Väskor', 'tote'],
  pouch: ['Necessär', 'accessory', 245, 163, '#6d4762', 'Accessoarer', 'Väskor', 'pouch'],
  backpack: ['Gympapåse', 'accessory', 346, 425, '#9d4c32', 'Accessoarer', 'Väskor', 'sack'],
  cap: ['Keps', 'accessory', 211, 182, '#466272', 'Accessoarer', 'Övrigt', 'cap'],
  beanie: ['Mössa', 'accessory', 229, 244, '#a48269', 'Accessoarer', 'Övrigt', 'beanie'],
};
export function validNewKind(id: string, kind: string): boolean {
  return ['bottom', 'accessory'].includes(kind) && Object.hasOwn(models, id) && models[id][1] === kind;
}
