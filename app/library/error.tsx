'use client';

import StudioError from '../components/StudioError';

export default function LibraryError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Library" error={error} onRetry={unstable_retry} />;
}
