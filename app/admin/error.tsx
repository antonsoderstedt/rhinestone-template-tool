'use client';

import StudioError from '../components/StudioError';

export default function AdminError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Admin panel" error={error} onRetry={unstable_retry} />;
}
