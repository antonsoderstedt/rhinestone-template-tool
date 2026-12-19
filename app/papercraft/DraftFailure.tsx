import { useT } from '../lib/i18n';

export default function DraftFailure({ download }: { download?: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="shrink-0 bg-amber-100 px-3 py-2 text-sm text-amber-950">
      {download ? t('Draft not saved. Keep this page open or download a copy.') : t('This model is too big to save in the browser. Keep the model file.')}
      {download && <button type="button" className="ml-2 underline" onClick={download}>{t('Download a local copy')}</button>}
    </div>
  );
}
