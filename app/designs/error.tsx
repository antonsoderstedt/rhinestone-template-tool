'use client';

import StudioError from '../components/StudioError';

export default function DesignsError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Designs" error={error} onRetry={unstable_retry} />;
}
