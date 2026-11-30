import Link from 'next/link';

/** A page that does not exist: a way back, and nothing saved in the browser is touched. */
export default function NotFound() {
  return (
    <main className="flex min-h-full items-center justify-center bg-surface px-6 py-16 text-ink">
      <div className="flex max-w-md flex-col gap-4 rounded-xl border border-border bg-surface-raised p-6 shadow-sm">
        <h1 className="text-lg font-semibold">This page does not exist</h1>
        <p className="text-sm leading-6 text-ink-secondary">The address may be mistyped or the page may have moved.</p>
        <Link href="/" className="self-start rounded-md bg-violet-600 px-3 py-2 text-sm font-medium text-white hover:bg-violet-500">Back to the start</Link>
      </div>
    </main>
  );
}
