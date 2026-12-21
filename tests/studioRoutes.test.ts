import { describe, expect, it } from 'vitest';
import { isStudioSurface, needsProjectRecovery } from '../app/lib/studioRoutes';

describe('Studio launch routes', () => {
  it.each(['/', '/rhinestone', '/rhinestone/', '/rhinestone/studio', '/rhinestone/studio/'])('uses Studio 2 at %s', (path) => {
    expect(isStudioSurface(path)).toBe(true);
  });
  it.each(['/workspace/', '/rhinestone/recover/', '/rhinestone-other', '/designs/'])('retains the workspace shell at %s', (path) => {
    expect(isStudioSurface(path)).toBe(false);
  });
  it.each(['', '?utm_source=favorites', '?tool=svg', '?tool=atelier', '?tool=fitting', '?tool=text', '?project=abc&designId=earlier'])('opens %s in Studio 2', (query) => {
    expect(needsProjectRecovery(query, '')).toBe(false);
  });
  it.each(['?designId=a%2Bb', '?asset=123', '?text=YES', '?font=foo&text=YES', '?placement=pocket', '?tool=grid'])('preserves %s', (query) => {
    expect(needsProjectRecovery(query, '')).toBe(true);
  });
  it('respects older share links without superseding explicit Studio 2 links', () => {
    expect(needsProjectRecovery('', '#share=foo')).toBe(true);
    expect(needsProjectRecovery('?project=123', '#share=foo')).toBe(false);
  });
});
