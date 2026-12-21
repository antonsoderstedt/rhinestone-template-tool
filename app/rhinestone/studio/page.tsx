import type { Metadata } from 'next';
import StudioSurface from './StudioSurface';

export const metadata: Metadata = { title: 'Rhinestone Studio 2.0' };

export default function StudioPage() {
  return <StudioSurface />;
}
