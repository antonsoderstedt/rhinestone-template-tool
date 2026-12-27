import { describe, expect, it } from 'vitest';
import { combineInStudio3, isStudioSurface, needsProjectRecovery, privateStudioTarget } from '../app/lib/studioRoutes';

describe('Studio launch routes', () => {
  it.each(['/', '/rhinestone', '/rhinestone/', '/rhinestone/studio', '/rhinestone/studio/'])('uses a full-screen launch surface at %s', (path) => {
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

describe('private Studio 3 launches', () => {
  it.each([
    ['', '/studio3/'],
    ['?project=', '/studio3/'],
    ['?tool=projects', '/studio3/?tool=projects'],
    ['?tool=atelier', '/studio3/?tool=motif'],
    ['?tool=atelier&mode=form', '/studio3/?tool=motif'],
    ['?tool=atelier&mode=text', '/studio3/?tool=text'],
    ['?tool=atelier&mode=image', '/studio3/?tool=image'],
    ['?tool=atelier&mode=saved', '/rhinestone/studio/?tool=atelier&mode=saved'],
    ['?tool=text', '/studio3/?tool=text'],
    ['?tool=library', '/studio3/?tool=library'],
    ['?tool=svg', '/studio3/?tool=reference'],
    ['?tool=wardrobe', '/studio3/?tool=garment'],
    ['?tool=fitting', '/studio3/?tool=preview'],
    ['?tool=unknown', '/rhinestone/recover/?tool=unknown'],
    ['?htv=vinyl%2B42&tool=wardrobe', '/studio3/?htv=vinyl%2B42&tool=garment'],
  ])('maps %s to %s', (search, expected) => {
    expect(privateStudioTarget(search, '')).toBe(expected);
  });
  it.each(['?designId=a%2Bb', '?asset=A%20B', '?font=foo&text=A%2BB', '?tool=svg&placement=full-front'])(
    'keeps the original recovery payload of %s unchanged', (search) => {
      expect(privateStudioTarget(search, '')).toBe('/rhinestone/recover/' + search);
    }
  );
  it('sends shares to recovery and gives an explicit archive ID precedence over a tool or share', () => {
    const hash = '#share=doc%2Bv1';
    expect(privateStudioTarget('?tool=text', hash)).toBe('/rhinestone/recover/?tool=text' + hash);
    const project = '?project=earlier%2B1&tool=atelier&mode=image';
    expect(privateStudioTarget(project, hash)).toBe('/rhinestone/studio/' + project + hash);
  });
  it('starts new vinyl work in Studio 3 without reinterpreting saved transfers', () => {
    for (const query of ['', '?htv=vinyl']) {
      expect(combineInStudio3(new URLSearchParams(query), true)).toBe(true);
      expect(combineInStudio3(new URLSearchParams(query), false)).toBe(false);
    }
    for (const query of ['?stone=old&htv=name', '?layout=combined', '?archive=2']) {
      expect(combineInStudio3(new URLSearchParams(query), true)).toBe(false);
    }
    expect(combineInStudio3(new URLSearchParams('?studio3=project&revision=1'), false)).toBe(true);
  });
});
