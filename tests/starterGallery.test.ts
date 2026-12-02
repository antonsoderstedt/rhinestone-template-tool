import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import StarterGallery from '../app/components/StarterGallery';
import { STARTER_DESIGNS, garmentPlacementOf, parseGarmentPlacement, starterLaunchUrl } from '../app/lib/starterDesigns';
import { hasAnythingToRecover } from '../app/lib/workspaceRecovery';
import { isKnownOutlineFontId } from '../src/lib/rhinestone-engine/index';

describe('starter designs', () => {
  it('each uses a real font and opens the Rhinestone studio with its words', () => {
    expect(new Set(STARTER_DESIGNS.map((s) => s.id)).size).toBe(STARTER_DESIGNS.length);
    for (const starter of STARTER_DESIGNS) {
      expect(isKnownOutlineFontId(starter.fontId), starter.id).toBe(true);
      const url = starterLaunchUrl(starter);
      expect(url.startsWith('/rhinestone?font=')).toBe(true);
      expect(decodeURIComponent(url)).toContain(starter.text);
    }
  });

  it('renders one link per starter', () => {
    const html = renderToStaticMarkup(createElement(StarterGallery));
    for (const starter of STARTER_DESIGNS) expect(html).toContain(starter.title);
    expect((html.match(/href="\/rhinestone\?font=/g) ?? []).length).toBe(STARTER_DESIGNS.length);
  });
});

describe('home page recovery card', () => {
  it('is only shown when there is a draft or saved work', () => {
    expect(hasAnythingToRecover({ totalSavedDesigns: 0, hasAutosave: false })).toBe(false);
    expect(hasAnythingToRecover({ totalSavedDesigns: 2, hasAutosave: false })).toBe(true);
    expect(hasAnythingToRecover({ totalSavedDesigns: 0, hasAutosave: true })).toBe(true);
  });
});

describe('garment placement of a starter', () => {
  it('a layout made for a place carries it in its link, and the editor reads it back', () => {
    const chest = STARTER_DESIGNS.find((s) => s.id === 'left-chest')!;
    expect(garmentPlacementOf(chest)).toBe('left-chest');
    expect(starterLaunchUrl(chest)).toContain('&placement=left-chest');
    const back = STARTER_DESIGNS.find((s) => s.id === 'back-print')!;
    expect(starterLaunchUrl(back)).toContain('&placement=full-front');
    expect(parseGarmentPlacement('left-chest')).toBe('left-chest');
    expect(parseGarmentPlacement('<script>')).toBeNull();
    expect(parseGarmentPlacement(null)).toBeNull();
  });
  it('a plain starter has no placement in its link', () => {
    const plain = STARTER_DESIGNS.find((s) => !s.placement)!;
    expect(starterLaunchUrl(plain)).not.toContain('placement');
  });
});
