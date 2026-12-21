import { GARMENT_PRINTS, printDefaults, garmentPrint } from '../src/lib/rhinestone-engine/allOver/garmentPrints';
import { PATTERN_PRESETS, resolvePatternPreset } from '../src/lib/rhinestone-engine/allOver/patternLibrary';
import { createAllOverTemplate } from '../src/lib/rhinestone-engine/allOver/allOverTemplate';
import { getRecommendedHoleDiameter } from '../src/lib/rhinestone-engine/profiles/materialProfiles';
import { measureCatalog } from './catalogMetrics';
window.measureCatalog = measureCatalog;
const manual = {
  grid: 'Rutnät',
  offset: 'Förskjutna prickar',
  diagonal: 'Diagonal',
  diamond: 'Rutor',
  'stripes-across': 'Vågrätt',
  'stripes-down': 'Lodrätt',
  'stripes-diagonal': 'Sneda ränder',
  waves: 'Vågor',
  'border-1': 'Enkel ram',
  'border-2': 'Dubbel ram',
  'border-3': 'Trippelram',
  'fade-up': 'Toning uppåt',
  'fade-right': 'Toning åt höger',
  'rings-out': 'Ringar',
  vignette: 'Vinjettering',
  scatter: 'Strössel',
};
window.sizes = Object.fromEntries(
  ['SS6', 'SS8', 'SS10', 'SS12', 'SS16', 'SS20'].map((s) => [s, getRecommendedHoleDiameter(s)])
);
const art = {};
for (let design of [...GARMENT_PRINTS, ...PATTERN_PRESETS.filter((d) => manual[d.id])]) {
  const { id, group = 'basic', sv = manual[id], en = design.label, keywords = '' } = design;
  const size = id === 'heart-net' ? 'SS6' : 'SS10';
  let w, h, pitch;
  const accent = (ss) => printDefaults(design, ss).accentSize;
  function make(width, height, ss, step, uniform = false) {
    let result;
    if (group === 'basic') {
      const settings = resolvePatternPreset(design, ss, 'standard');
      result = createAllOverTemplate({
        id,
        name: sv,
        widthMm: width,
        heightMm: height,
        stoneSize: ss,
        pattern: settings.pattern,
        style: settings.style,
        densityPreset: 'custom',
        customSpacingMm: step,
        seed: 1,
      });
    } else
      result = garmentPrint({
        design,
        widthMm: width,
        heightMm: height,
        stoneSize: ss,
        accentSize: uniform ? undefined : accent(ss),
        pitch: step,
        seed: 1,
      });
    const points = result.stones.map((s) => [
      s.center.x - 10 - width / 2,
      s.center.y - 10 - height / 2,
      s.metadata?.stoneColour,
      s.stoneSize,
      // Recommended diameters follow the active cutting profile by size.
      // Reserve fixed overrides for actual non-standard holes.
      s.holeDiameterMm === getRecommendedHoleDiameter(s.stoneSize) ? undefined : s.holeDiameterMm,
    ]);
    if (result.stepX || result.stepY) Object.assign(points, { stepX: result.stepX, stepY: result.stepY });
    return points;
  }
  if (group === 'basic') {
    w = h = 140;
    pitch = resolvePatternPreset(design, size, 'standard').customSpacingMm;
  } else {
    const o = printDefaults(design, size);
    w = o.widthMm;
    h = o.heightMm;
    pitch = o.pitch;
  }
  const pts = make(w, h, size, pitch);
  art[id] = {
    id,
    group,
    name: sv,
    keywords: en + ' ' + keywords,
    w,
    h,
    ss: size,
    pitch,
    pts,
    make,
    accent: group !== 'basic' && accent(size) ? accent : null,
    stepX: pts.stepX,
    stepY: pts.stepY,
    period: design.w ? [design.w, group === 'trim' ? 0 : design.h] : null,
  };
}
window.lib = art;
