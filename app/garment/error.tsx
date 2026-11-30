'use client';

import StudioError from '../components/StudioError';

export default function GarmentError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Garment" error={error} onRetry={unstable_retry} />;
}
