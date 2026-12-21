'use client';

import StudioError from '../../components/StudioError';

export default function RhinestoneError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <StudioError studioName="Rhinestone Studio" error={error} onRetry={retry} hasAutosave />;
}
