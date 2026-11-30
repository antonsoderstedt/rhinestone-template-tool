'use client';

import StudioError from '../components/StudioError';

export default function SetupError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Setup" error={error} onRetry={unstable_retry} />;
}
