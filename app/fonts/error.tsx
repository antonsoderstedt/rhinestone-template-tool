'use client';

import StudioError from '../components/StudioError';

export default function FontsError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Fonts" error={error} onRetry={unstable_retry} />;
}
