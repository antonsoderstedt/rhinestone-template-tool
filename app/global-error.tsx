'use client';

/** The last net: an error in the root layout itself. It must bring its own <html> and <body>. Nothing saved in the browser is touched. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0, minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f7f5f3', color: '#18181b' }}>
        <div role="alert" style={{ maxWidth: 420, padding: 24, border: '1px solid #e4e4e7', borderRadius: 12, background: '#fff' }}>
          <h1 style={{ fontSize: 18, margin: '0 0 8px' }}>The site stopped working</h1>
          <p style={{ fontSize: 14, lineHeight: 1.6, margin: '0 0 16px', color: '#52525b' }}>Your designs saved in this browser were not touched. Trying again often fixes it.</p>
          <button type="button" onClick={() => retry()} style={{ padding: '8px 14px', borderRadius: 8, border: 0, background: '#7c3aed', color: '#fff', fontSize: 14, cursor: 'pointer' }}>Try again</button>
        </div>
      </body>
    </html>
  );
}
