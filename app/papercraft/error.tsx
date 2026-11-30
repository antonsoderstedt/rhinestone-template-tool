'use client';

import StudioError from '../components/StudioError';

export default function PapercraftError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Papercraft Studio" error={error} onRetry={unstable_retry} />;
}
