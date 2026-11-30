'use client';

import StudioError from '../components/StudioError';

export default function SettingsError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return <StudioError studioName="Settings" error={error} onRetry={unstable_retry} />;
}
