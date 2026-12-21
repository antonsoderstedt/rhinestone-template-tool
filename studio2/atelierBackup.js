// The only transfer is a file chosen on this device. Both directions start
// with private items unchecked, including generated images and their prompts.
function atelierBackupPanel({ action, entries, incoming, album, hasStyle }) {
  const restoring = !!incoming;
  const list = incoming || entries.filter((p) => p.type === 'profile' || !album || p.album === album);
  const count = (key) => list.filter((p) => p.type === key).length;
  const group = (key, title) =>
    count(key)
      ? `<label class="at-check"><input type="checkbox" data-private="${key}">${title} (${count(key)})</label>`
      : '';
  return `<section class="at-folder at-backup" id="atTransfer">
    <h3>${restoring ? 'Granska samlingsfil' : 'Flytta samlingar'}</h3>
    <small>${restoring ? 'Befintliga motiv med samma id behålls.' : 'Sparas i den här webbläsaren på den här adressen. Hämta en separat fil för att flytta samlingar.'}</small>
    <strong>${restoring ? 'I filen' : e(album || 'Alla samlingar')} · ${count('design')} motiv</strong>
    ${group('image', 'AI-bilder med beskrivningar')}${group('reference', 'Privata referensbilder')}
    ${group('profile', restoring && hasStyle ? 'Ersätt min befintliga stil och stilord' : 'Min stil och stilord')}
    <div class="at-row">${
      restoring
        ? action('restore', 'Check', 'Läs in valda', 'at-tint') +
          action('cancel-import', 'X', 'Avbryt', 'at-plain')
        : action('export', 'Download', 'Hämta fil', 'at-plain') +
          action('import', 'Upload', 'Läs in fil', 'at-plain')
    }</div>
    <input id="atImport" type="file" accept=".json,application/json" hidden>
    <small>En projektfil innehåller motivbilder och egna plaggfoton. Automatisk projektsynk utelämnar plaggfotot. Ateljéns samlingar förs bara över via samlingsfil.</small>
    </section>`;
}
async function readAtelierFile(file) {
  if (file.size > atelierTransfer.maxBytes) throw Error('Samlingsfilen får vara högst 64 MB.');
  return atelierTransfer.parsePieces(await file.text());
}
async function checkAtelierImages(pieces, signal) {
  for (const p of pieces) {
    if (!p.image) continue;
    signal.throwIfAborted();
    try {
      const header = atob(p.image.slice(22, 54));
      const data = new DataView(Uint8Array.from(header, (s) => s.charCodeAt(0)).buffer);
      const width = data.getUint32(16),
        height = data.getUint32(20);
      if (
        data.getUint32(0) !== 0x89504e47 ||
        data.getUint32(4) !== 0x0d0a1a0a ||
        header.slice(12, 16) !== 'IHDR' ||
        width > 2048 ||
        height > 2048 ||
        (p.type === 'reference' && (width !== 512 || height !== 512))
      )
        throw Error();
      const im = new Image();
      im.src = p.image;
      await im.decode();
      if (im.naturalWidth !== width || im.naturalHeight !== height) throw Error();
    } catch {
      throw Error('En bild i filen är skadad eller har fel storlek. Inget har lästs in.');
    }
  }
}
