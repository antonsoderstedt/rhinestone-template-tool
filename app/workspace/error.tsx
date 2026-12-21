'use client';

import StudioError from '../components/StudioError';
import { useT } from '../lib/i18n';

export default function WorkspaceError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useT();
  return <StudioError studioName={t('Start page')} error={error} onRetry={retry} />;
}
