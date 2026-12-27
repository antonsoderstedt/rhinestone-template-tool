'use client';
import StudioError from '../components/StudioError';

export default function DesignError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return <StudioError studioName="Rhinestone Studio 3.0" error={error} onRetry={retry} />;
}
