'use client';

import StudioError from '../components/StudioError';

export default function CombineError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return <StudioError studioName="Vinyl + strass" error={error} onRetry={unstable_retry} />;
}
