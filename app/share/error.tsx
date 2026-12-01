'use client';

import StudioError from '../components/StudioError';

export default function ShareError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Shared design" error={error} onRetry={unstable_retry} />;
}
