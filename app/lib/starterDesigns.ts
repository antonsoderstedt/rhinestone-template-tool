/**
 * Starting points on the home page: a real word in a real font that opens the studio with the design already made.
 * They are the things people cut most (a name, a number, a monogram), so nobody starts from a blank canvas.
 */

import { buildFontLaunchUrl } from './fontLaunch';

export interface StarterDesign {
  id: string;
  title: string;
  /** One short line of what it is for. */
  note: string;
  fontId: string;
  /** The words shown on the card and put in the studio. */
  text: string;
  /** Where on a garment it usually goes, for the layouts that are made for one place. */
  placement?: 'Back' | 'Left chest' | 'Front';
}

export const STARTER_DESIGNS: readonly StarterDesign[] = [
  { id: 'name', title: 'A name', note: 'Bold, easy to cut', fontId: 'archivo-black', text: 'YOUR\nNAME' },
  { id: 'jersey-number', title: 'Jersey number', note: 'Tall and narrow', fontId: 'anton-condensed', text: '23' },
  { id: 'team', title: 'Team name', note: 'Varsity style', fontId: 'black-ops-varsity', text: 'TIGERS' },
  { id: 'monogram', title: 'Monogram', note: 'Three initials', fontId: 'bitter-slab', text: 'ABC' },
  { id: 'bubble', title: 'Soft word', note: 'Round and friendly', fontId: 'lilita-bubble', text: 'Love' },
  { id: 'name-number', title: 'Name + number', note: 'Jersey back, two lines', fontId: 'anton-condensed', text: 'SMITH\n23', placement: 'Back' },
  { id: 'team-year', title: 'Team + year', note: 'Team shirt, front or back', fontId: 'black-ops-varsity', text: 'TIGERS\n2026', placement: 'Front' },
  { id: 'left-chest', title: 'Left chest', note: 'Small name or logo word', fontId: 'bebas-neue', text: 'ACME CO', placement: 'Left chest' },
  { id: 'back-print', title: 'Back print', note: 'Large two-line statement', fontId: 'archivo-black', text: 'TEAM\nSPIRIT', placement: 'Back' },
  { id: 'slim', title: 'Slim name', note: 'Clean and light', fontId: 'bebas-neue', text: 'MIA' },
];

export function starterLaunchUrl(starter: StarterDesign): string {
  return buildFontLaunchUrl('rhinestone', starter.fontId, starter.text);
}
