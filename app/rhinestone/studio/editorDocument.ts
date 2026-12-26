/** Same-origin editing surface. No project data, file contents or request
 * parameters are interpolated into markup. All code ships in external assets. */
export function editorDocument(basePath: string, privateLibrary: boolean, adminLibrary = false, convert = false) {
  const base = /^\/[a-zA-Z0-9_/-]+$/.test(basePath) ? basePath.replace(/\/+$/, '') : '';
  return `<!doctype html>
<html lang="sv" data-base="${base}" data-admin-library="${adminLibrary ? 'yes' : 'no'}" data-private="${privateLibrary ? 'yes' : 'no'}"${convert?' data-copy-to="studio3"':''}>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Rhinestone Studio 2.0</title>
<link rel="stylesheet" href="${base}/studio-runtime/editor.css">
<script src="${base}/studio-runtime/editor.js" defer></script></head>
<body>
  <div id="startup" role="status">Öppnar Rhinestone Studio 2.0…</div>
  <div id="app"></div>
  <dialog id="dialog" aria-label="Rhinestone Studio"></dialog>
  <div role="status" id="toast"></div>
  <input hidden type="file" id="upload" accept="image/png,image/jpeg,image/svg+xml,image/webp">
  <input hidden type="file" id="project" accept=".json">
</body></html>`;
}
