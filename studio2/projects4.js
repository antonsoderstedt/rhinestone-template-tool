// Each editor keeps a separate local history. Only a complete, committed project is offered to the workspace.
const vault4 = window.Studio2Vault,
  projectDB4 = 'rhinestone-studio-2',
  activeKey4 = projectDB4 + '.current';
const revisionKey4 = () => crypto.randomUUID?.() || uid() + uid();
const freshHead4 = () => ({ id: revisionKey4(), rev: 0, token: null, vaultToken: null, time: 0 });
let studioDB4,
  head4 = freshHead4(),
  pending4 = Promise.resolve(),
  writing4 = 0,
  saveIndex4 = 0,
  legacyItems4 = [],
  opening4 = false;
const validProjectId4 = (id) => typeof id === 'string' && /^[a-z0-9-]{1,160}$/i.test(id);
const projectChanged4 = () => window.dispatchEvent(new Event('studio2-projects-changed'));

function state4(label) {
  saveState = label;
  if (pendingText20) label = 'Ej sparat';
  const s = $('.saved'),
    detail = $('#projectStatus4');
  if (s) s.innerHTML = I(label === 'Synkat' ? 'CloudCheck' : 'HardDrive') + e(label);
  if (detail) detail.textContent = projectStatus4();
}
function projectStatus4() {
  if (pendingText20) return 'Namnet är inte sparat. Bekräfta med Enter eller avbryt med Esc.';
  if (head4.conflict) return 'Projektet har ändrats på annat håll. Spara en kopia för att behålla dina ändringar.';
  if (head4.dirty && !writing4) return 'Ändringarna är inte sparade. Hämta en projektfil innan du lämnar sidan.';
  if (!head4.rev) return saveState;
  const version = 'Version ' + head4.rev + ' · ';
  if (head4.vaultError)
    return version + 'Bara lokalt. Den här versionen saknas i säkerhetskopian. Hämta projektfilen innan du frigör plats.';
  const photoInfo = doc.photo
    ? ' Plaggfotot ingår i hämtade filer och säkerhetskopior. Synk tar bara med motivbilder.'
    : doc.kind === 'blank' && doc.photoExcluded
      ? ' Plaggfotot finns på den ursprungliga enheten. Använd projektfilen därifrån för att föra över det.'
      : '';
  return version + saveState + ' · Nästa säkerhetskopia i Mina designer omfattar versionen i valvet.' + photoInfo;
}
function savedState4() {
  if (head4.conflict) return state4('Spara kopia');
  if (!head4.rev || head4.dirty) return;
  if (head4.vaultError) return state4('Bara lokalt');
  const phase = vault4?.phase(head4.id, head4.token);
  state4(
    {
      ok: 'Synkat',
      pending: 'Väntar på synk',
      syncing: 'Synkar…',
      offline: 'Offline · sparat',
      signin: 'Logga in för synk',
      conflict: 'Synkkonflikt',
      clock: 'Kontrollera klockan och synka igen',
      damaged: 'Synk pausad',
      partial: 'Ofullständig synk',
      error: 'Synkfel',
    }[phase] || 'Sparat lokalt'
  );
}
function openDB4() {
  return new Promise((ok, fail) => {
    const req = indexedDB.open(projectDB4, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
function readDB4(id, db = studioDB4) {
  return new Promise((ok, fail) => {
    const store = db.transaction('projects', 'readonly').objectStore('projects'),
      req = id ? store.get(id) : store.getAll();
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
function writeDB4(row, token, restoredPhoto = false, preserveLocal = false) {
  return new Promise((ok, fail) => {
    let recovered = false;
    const tx = studioDB4.transaction('projects', 'readwrite'),
      st = tx.objectStore('projects'),
      q = st.get(row.id);
    q.onsuccess = () => {
      const last = q.result;
      if ((last?.token ?? null) !== token) {
        fail(Error('conflict'));
        tx.abort();
        return;
      }
      if (last) {
        if (restoredPhoto || JSON.stringify(last.data) === JSON.stringify(row.data)) row.previous = last.previous;
        else {
          if (preserveLocal && last.token !== row.token) {
            // A later edit replaces row.previous. Fork the divergent snapshot in
            // this very transaction, so a full disk cannot discard the original.
            const name = (last.data.doc.name || 'Projekt').slice(0, 46) + ' · lokal kopia';
            const data = { ...last.data, doc: { ...last.data.doc, name } };
            try {
              st.add({
                id: revisionKey4(), token: revisionKey4(), baseToken: null, time: Date.now(),
                rev: 1, data, image: last.image, previous: last.previous,
              });
              recovered = true;
            } catch {
              tx.abort();
              return;
            }
          }
          delete last.previous;
          row.previous = last;
        }
      }
      st.put(row);
    };
    tx.oncomplete = () => ok(recovered);
    tx.onabort = () => fail(tx.error || Error('transaction'));
  });
}
function thumb4() {
  const c = document.createElement('canvas'),
    a = c.getContext('2d');
  c.width = 264;
  c.height = 158;
  a.fillStyle = doc.bg;
  a.fillRect(0, 0, c.width, c.height);
  if (visible().length) {
    const b = bounds(visible()),
      z = Math.min(244 / b.w, 138 / b.h);
    for (const p of all()) {
      a.fillStyle = p.color;
      a.beginPath();
      a.arc(132 + (p.x - b.x) * z, 79 + (p.y - b.y) * z, Math.max(0.5, p.d * z * 0.46), 0, Math.PI * 2);
      a.fill();
    }
  }
  return c.toDataURL('image/png');
}
function both4(x) {
  return x.objects.concat(x.otherSide?.objects || []);
}
function payload4() {
  const data = {
    version: vault4?.version || 'rhinestone-studio-2.0',
    doc: structuredClone(doc),
    fav: fav.slice(),
    assets: usedAssets(),
  };
  captureTextLayouts20(layerTree(both4(data.doc)));
  vault4?.clearStaleApprovals?.(data);
  validate4(data);
  return data;
}
function validate4(data) {
  const x = data.doc,
    hex = (v) => typeof v === 'string' && /^#[a-f0-9]{6}$/i.test(v),
    validId = validProjectId4;
  const checkIds = (layers) => {
    if (new Set(layers.map((o) => o.id)).size !== layers.length)
      throw Error('Två lager har samma ID. Kontrollera projektfilen.');
  };
  if (
    !x ||
    !Array.isArray(x.objects) ||
    (!Object.hasOwn(colors, x.kind) && !wardrobe.validNewKind(x.model, x.kind)) ||
    ![x.dx, x.dy, x.w, x.h].every(Number.isFinite) ||
    !hex(x.tone) ||
    !hex(x.bg) ||
    !['front', 'back'].includes(x.side) ||
    Math.min(x.w, x.h) < 1 ||
    Math.max(x.w, x.h) > 1600 ||
    typeof x.name !== 'string'
  )
    throw Error('Ogiltiga projektmått');
  if (
    x.otherSide &&
    (!Array.isArray(x.otherSide.objects) ||
      ![x.otherSide.dx, x.otherSide.dy, x.otherSide.w, x.otherSide.h].every(Number.isFinite) ||
      Math.min(x.otherSide.w, x.otherSide.h) < 1 ||
      Math.max(x.otherSide.w, x.otherSide.h) > 1600)
  )
    throw Error('Ogiltig plaggsida');
  for (const z of Object.values(x.measure4 || {})) {
    if (
      !z ||
      ![z.w, z.h, z.x, z.y, z.margin].every(Number.isFinite) ||
      z.margin < 0 ||
      Math.min(z.w, z.h) <= 2 * z.margin + 2
    )
      throw Error('Ogiltiga zonmått');
  }
  if (x.photoMap5 && !photoTool5.active(x)) throw Error('Kontrollera plaggfotots mått');
  if (
    x.photo &&
    (!validId(x.photo) || !Number.isFinite(x.photoW) || x.photoW < 50 || x.photoW > 3500 || !data.assets?.[x.photo])
  )
    throw Error('Bilden saknas');
  checkIds(x.objects);
  if (x.otherSide) checkIds(x.otherSide.objects);
  for (const o of layerTree(both4(x))) {
    if (o.sources) checkIds(o.sources.items);
    validateDraw4(o);
    if (
      !validId(o.id) ||
      !Object.hasOwn(sizes, o.ss) ||
      ![o.x, o.y, o.a, o.w, o.h, o.gap].every(Number.isFinite) ||
      o.gap < 0.5 ||
      Math.min(o.w, o.h) <= 0 ||
      Math.max(o.w, o.h) > 1600 ||
      !hex(o.color) ||
      !['text', 'image', 'motif', 'stroke', 'shape'].includes(o.type)
    )
      throw Error('Kontrollera lagret ' + String(o.name));
    if (typeof validLibrary4 === 'function' && !validLibrary4(o)) throw Error('Ogiltiga textegenskaper');
    if (
      o.type === 'stroke' &&
      (!Array.isArray(o.pts) ||
        o.pts.length > 300000 ||
        o.pts.some(
          ([a, b, c, ss, d]) =>
            !Number.isFinite(a + b) ||
            (c != null && !hex(c)) ||
            (ss != null && !Object.hasOwn(sizes, ss)) ||
            (d != null && (!Number.isFinite(d) || d <= 0 || d > 30))
        ))
    )
      throw Error('Ogiltiga stenar');
    if (o.inkMap && Object.entries(o.inkMap).some(([k, v]) => !hex(k) || !hex(v))) throw Error('Ogiltig färg');
    if (o.type === 'text' && (typeof o.text !== 'string' || ![o.arc, o.tracking].every(Number.isFinite)))
      throw Error('Ogiltig text');
    if (
      (o.type === 'shape' && !Object.hasOwn(shapes, o.shape)) ||
      (o.type === 'motif' && !Object.hasOwn(lib, o.key) && !['luna', 'spark'].includes(o.key))
    )
      throw Error('Okänt motiv');
    if (o.image && (!validId(o.image) || !data.assets?.[o.image])) throw Error('Bilden saknas');
  }
}
async function unpack(data) {
  await waitForTextAndMotifs20(data.doc);
  validate4(data);
  const x = data.doc,
    oldAssets = assetMap,
    oldMasks = window.maskImages;
  assetMap = { ...oldAssets };
  window.maskImages = { ...oldMasks };
  try {
    await wearRestore(x, data.assets);
    for (const o of layerTree(both4(x))) {
      if (o.image) {
        const url = data.assets[o.image];
        if (assetMap[o.image] !== url) cache.clear();
        maskImages[o.image] = await decode(url);
        assetMap[o.image] = url;
      }
      geometry(o);
    }
    return x;
  } catch (err) {
    // An incomplete import must not replace an image in the open project with the same asset ID.
    assetMap = oldAssets;
    window.maskImages = oldMasks;
    cache.clear();
    throw err;
  }
}

function remember4() {
  try {
    const host = window.parent,
      url = new URL(host.location.href);
    if (url.searchParams.has('project') && url.searchParams.get('project') !== head4.id) {
      url.searchParams.set('project', head4.id);
      host.history.replaceState(host.history.state, '', url);
    }
  } catch {
    /* The standalone editor has no host URL. */
  }
  try {
    localStorage.setItem(activeKey4, head4.id);
    localStorage.setItem(projectDB4 + '.fav', JSON.stringify(fav));
  } catch {
    /* IndexedDB is still readable from My Projects when localStorage is full. */
  }
}
function localEntry4(row) {
  return {
    designId: row.id,
    revision: row.rev,
    revisionId: row.token,
    updatedAt: new Date(row.time).toISOString(),
    snapshot: row.data,
  };
}
function mirror4(row) {
  return vault4?.save(localEntry4(row), row.baseToken) || 'unavailable';
}
async function retryMirror4() {
  const head = head4;
  try {
    const row = await readDB4(head.id);
    if (head !== head4 || head.dirty || writing4) return;
    if (!row || row.token !== head.token) head.conflict = true;
    else {
      const status = mirror4(row);
      if (status === 'ok') {
        head.vaultToken = row.token;
        head.vaultError = false;
        projectChanged4();
      } else if (status === 'conflict') head.conflict = true;
      else toast('Valvet kunde inte spara versionen. Hämta projektfilen och kontrollera ledigt utrymme.');
    }
  } catch {
    toast('Det lokala projektet kunde inte läsas. Hämta en projektfil.');
  }
}
function save() {
  syncLinks4();
  syncBaselines4();
  const head = head4,
    no = ++saveIndex4;
  head.dirty = true;
  head.downloadRequested = false;
  let data;
  try {
    data = payload4();
  } catch (err) {
    state4('Kunde inte spara');
    toast('Tidigare version finns kvar. ' + err.message);
    return false;
  }
  if (!studioDB4) {
    state4('Spara som fil');
    return false;
  }
  writing4++;
  state4('Sparar…');
  pending4 = pending4
    .then(async () => {
      if (head.conflict) throw Error('conflict');
      const row = {
        id: head.id,
        rev: head.rev + 1,
        token: revisionKey4(),
        baseToken: head.vaultToken,
        data,
        time: Math.max(Date.now(), head.time + 1),
        image: null,
      };
      if (head === head4 && no === saveIndex4) {
        try {
          row.image = thumb4();
        } catch {
          /* A thumbnail is optional. */
        }
      }
      await writeDB4(row, head.token);
      Object.assign(head, { rev: row.rev, token: row.token, time: row.time });
      if (head === head4 && no === saveIndex4) {
        head.dirty = false;
        remember4();
      }
      const result = mirror4(row);
      if (result === 'conflict') throw Error('conflict');
      if (result === 'ok') head.vaultToken = row.token;
      if (result !== 'ok' && !head.vaultError && head === head4)
        toast('Sparat lokalt. Valvet är inte tillgängligt eller är fullt. Hämta även en projektfil.');
      head.vaultError = result !== 'ok';
      if (head === head4 && no === saveIndex4) savedState4();
      projectChanged4();
    })
    .catch((err) => {
      if (err.message === 'conflict') head.conflict = true;
      if (head === head4) {
        state4(head.conflict ? 'Spara kopia' : 'Kunde inte spara');
        toast(
          head.conflict
            ? 'En annan version finns. Välj Spara kopia i projektmenyn.'
            : 'Kunde inte spara lokalt. Hämta projektfilen. Tidigare version är kvar.'
        );
      }
    })
    .finally(() => writing4--);
  return pending4;
}
window.addEventListener('beforeunload', (ev) => {
  if (pendingText20 || writing4 || head4.dirty) {
    ev.preventDefault();
    ev.returnValue = true;
  }
});
function downloadProject4(data, revision) {
  try {
    if (!data) {
      syncLinks4();
      syncBaselines4();
    }
    const snapshot = data || payload4(),
      name = (snapshot.doc?.name || 'Projekt') + (revision ? ' · v' + revision : '');
    download(JSON.stringify(snapshot), 'application/json', '.studio.json', name);
    if (!data && head4.dirty) {
      head4.downloadRequested = true;
      toast('Kontrollera att filen har hämtats innan du stänger projektet.');
    }
  } catch (err) {
    toast(err.message);
  }
}
function startProject4(d, head) {
  head4 = head || freshHead4();
  hist = [];
  future = [];
  doc = d;
  sel = [];
  mode = 'design';
  panel = '';
  tool = 'select';
  mini = false;
  rightOpen = false;
  focusPocket = false;
  resetCollections();
  cat = search = '';
  favOnly = false;
  resetView();
  brush.selected = false;
  brush.sym = false;
  fabric = '';
  $dialog.close();
  linkMemory4.clear();
  fillJobs4.clear();
  legacyItems4 = [];
  if (head) {
    remember4();
    savedState4();
    syncLinks4();
    render();
  } else update();
  fitAll();
  paint();
}

function localHead4(row) {
  const workspace = vault4?.read(),
    entry = workspace?.designs.find((d) => d.designId === row.id);
  const missingPhoto = entry && vault4?.restoresPhoto?.(entry, localEntry4(row));
  const matches = entry?.revisionId === row.token && !missingPhoto;
  const unavailable = !workspace || workspace.status === 'damaged' || workspace.status === 'unavailable';
  return {
    id: row.id,
    rev: row.rev,
    token: row.token,
    time: row.time,
    vaultToken: matches || missingPhoto ? row.token : row.baseToken,
    vaultError: !matches || unavailable,
    conflict: !unavailable && !matches && !missingPhoto && (entry?.revisionId ?? null) !== row.baseToken,
  };
}
function vaultRow4(id) {
  const entry = vault4?.read().designs.find((d) => d.designId === id);
  if (!entry) throw Error('missing');
  return {
    id,
    rev: entry.revision,
    token: entry.revisionId,
    baseToken: entry.revisionId,
    time: Date.parse(entry.updatedAt),
    data: vault4.parse(entry.snapshot),
    image: null,
  };
}
// A manual backup can complete the same synced revision without advancing
// its token. Only prefer the photo when the whole shared design matches.
function restoredPhoto4(row) {
  if (!row?.data?.doc?.photoExcluded || !vault4?.restoresPhoto) return false;
  const full = vault4.read().designs.find((entry) => entry.designId === row.id);
  return full && vault4.restoresPhoto(localEntry4(row), full);
}
async function readProject4(key) {
  if (key.startsWith('vault_')) return vaultRow4(key.slice(6));
  const row = await readDB4(key);
  return restoredPhoto4(row) ? { ...vaultRow4(row.id), previous: row.previous, restoredPhoto: true } : row;
}
// An incoming vault version is only made active by an explicit open. Keep the prior local version.
async function pickProject4(key, previous = false) {
  if (opening4) return;
  opening4 = true;
  try {
    await pending4;
    if (head4.dirty && !head4.downloadRequested) return toast('Spara först en kopia av dina ändringar.');
    const source = await readProject4(key),
      row = previous ? source.previous : source;
    const fromVault = key.startsWith('vault_') || source.restoredPhoto;
    const last = fromVault && studioDB4 ? await readDB4(row.id) : null;
    const before = head4,
      no = saveIndex4;
    const d = await unpack(structuredClone(row.data));
    if (head4 !== before || saveIndex4 !== no) return toast('Projektet ändrades. Öppna på nytt.');
    if (previous) {
      d.name += ' · återställd';
      return startProject4(d);
    }
    let recovered = false;
    if (fromVault && studioDB4) {
      if (vaultRow4(row.id).token !== row.token) throw Error('conflict');
      if (source.restoredPhoto && last?.token !== row.token) throw Error('conflict');
      const restoredPhoto = row.restoredPhoto;
      delete row.restoredPhoto;
      try {
        recovered = await writeDB4(row, last?.token ?? null, restoredPhoto, true);
      } catch (err) {
        if (err.message === 'conflict') throw err;
        return toast('Versionen kunde inte sparas. Originalet ligger kvar. Kontrollera ledigt utrymme.');
      }
    }
    startProject4(d, localHead4(row));
    if (recovered) toast('Din lokala version finns kvar som en separat kopia i Mina projekt.');
    projectChanged4();
  } catch (err) {
    toast(
      err.message === 'conflict'
        ? 'Versionen har ändrats. Öppna Mina projekt på nytt.'
        : 'Projektet kan inte öppnas. Den sparade filen ligger kvar.'
    );
  } finally {
    opening4 = false;
  }
}
async function recentProjects4() {
  await pending4;
  let rows = [];
  try {
    if (studioDB4) rows = await readDB4();
  } catch {
    toast('Kunde inte läsa lokala projekt.');
  }
  const saved = new Map(rows.map((row) => [row.id, row.token]));
  const items = rows
    .filter((r) => validProjectId4(r.id))
    .map((r) => ({
      id: r.id,
      name: r.data?.doc?.name || 'Skadat utkast',
      time: r.time,
      rev: r.rev,
      previous: !!r.previous,
      source: 'local',
      image: /^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(r.image) ? r.image : null,
    }));
  for (const entry of vault4?.read().designs || []) {
    if (saved.get(entry.designId) === entry.revisionId) continue;
    items.push({
      id: 'vault_' + entry.designId,
      name: entry.snapshot.doc.name,
      time: Date.parse(entry.updatedAt),
      rev: entry.revision,
      image: null,
      previous: false,
      source: 'vault',
    });
  }
  return items.sort((a, b) => b.time - a.time);
}
function projectLink4(url, label) {
  return '<a href="' + e(url) + '" target="_blank" rel="noopener">' + e(label) + ' ↗</a>';
}
async function recent4() {
  const rows = await recentProjects4();
  const cards = rows
    .map(
      (r) =>
        '<section><button class="projectCard4" data-act="recentOpen:' +
        r.id +
        '">' +
        (r.image ? '<img alt="" src="' + r.image + '">' : '') +
        '<b>' +
        e(r.name) +
        '</b><small>' +
        (r.source === 'vault' ? 'Valv' : 'Lokalt') +
        ' · ' +
        new Date(r.time).toLocaleString('sv-SE') +
        ' · v' +
        e(r.rev) +
        '</small></button>' +
        (r.previous ? button('restore4:' + r.id, 'History', 'Föregående version') : '') +
        button('raw4:' + r.id, 'Download', 'Hämta fil') +
        (r.previous ? button('raw4:previous_' + r.id, 'Download', 'Hämta föregående version') : '') +
        '</section>'
    )
    .join('');
  dialog(
    'Mina projekt',
    '<p class="hint4">Föregående version öppnas som en ny kopia. Om valvet och den här enheten har olika versioner visas båda.</p>' +
      '<div class="recent4">' +
      (cards || '<p>Inga sparade projekt här ännu.</p>') +
      '</div><div class="filemenu">' +
      button('open', 'FolderOpen', 'Öppna projektfil') +
      button('legacy4', 'Archive', 'Äldre projekt och konfliktkopior') +
      (vault4 ? projectLink4(vault4.backupUrl, 'Säkerhetskopiera eller återställ') : '') +
      '</div>',
    'wide'
  );
}
function fileMenu() {
  dialog(
    'Projekt',
    '<section class="filemenu"><label>Projektnamn<input id="name" maxlength="60" value="' +
      e(doc.name) +
      '"></label>' +
      '<small id="projectStatus4" role="status">' +
      e(projectStatus4()) +
      '</small>' +
      button('recent4', 'FolderOpen', 'Mina projekt och versioner') +
      button('clearNew', 'FilePlus2', 'Nytt projekt') +
      button('fork4', 'CopyPlus', 'Spara namngiven kopia') +
      button('save', 'FileDown', 'Spara projektfil') +
      button('open', 'FolderOpen', 'Öppna projektfil') +
      button('open', 'FolderOpen', 'Öppna projektfil') +
      button('legacy4', 'Archive', 'Äldre projekt och konfliktkopior') +
      (head4.vaultError && !head4.conflict && vault4
        ? button('saveVault4', 'Save', 'Försök spara i valvet igen')
        : '') +
      (vault4?.enabled() ? button('sync4', 'RefreshCw', 'Synka nu') : '') +
      (vault4 ? projectLink4(vault4.backupUrl, 'Säkerhetskopiera eller återställ') : '') +
      button('pngAll', 'Image', 'Spara förhandsbild') +
      button('heartDemo4', 'Heart', 'Prova söm på jeans') +
      button('sample', 'Sparkles', 'Öppna exemplet Midnight Wings') +
      '</section>'
  );
}

// Open without specifying a version. Aborting onupgradeneeded prevents creating a missing legacy store.
async function readLegacyDB4(name) {
  const db = await new Promise((ok, fail) => {
    const req = indexedDB.open(name);
    req.onupgradeneeded = () => req.transaction.abort();
    req.onerror = () => fail(req.error);
    req.onsuccess = () => ok(req.result);
  });
  try {
    return await readDB4(null, db);
  } finally {
    db.close();
  }
}
async function legacyProjects4() {
  const items = [];
  try {
    items.push(...(vault4?.conflicts() || []));
  } catch {
    /* Other sources may be readable. */
  }
  try {
    items.push(...((await vault4?.legacy()) || []));
  } catch {
    /* The legacy library may be unavailable. */
  }
  for (const version of [5, 4]) {
    try {
      const rows = await readLegacyDB4('studio' + version + '-local');
      for (const head of rows) {
        for (const row of [head, head.previous])
          if (row?.data)
            items.push({
              source: 'Studio ' + version + ' · v' + row.rev,
              name: row.data.doc?.name,
              data: row.data,
            });
      }
    } catch {
      /* No projects for this prototype on this origin. */
    }
  }
  try {
    const raw = localStorage.getItem('rhinestone-studio-proto-v2');
    if (raw) {
      const data = JSON.parse(raw);
      items.push({ source: 'Äldre utkast', name: data.doc?.name, data });
    }
  } catch {
    /* A damaged older draft is left in place. */
  }
  legacyItems4 = items;
  const cards = items
    .map(
      (item, i) =>
        '<section><b>' +
        e(item.name || 'Utan titel') +
        '</b><p>' +
        e(item.source) +
        '</p>' +
        button('legacyOpen4:' + i, 'CopyPlus', 'Öppna som kopia') +
        '</section>'
    )
    .join('');
  dialog(
    'Äldre projekt och konfliktkopior',
    '<p class="hint4">Originalen ligger kvar. Från v1 kopieras sparade stenar till redigerbara lager. Använd en projektfil för att flytta ett projekt från en annan adress eller webbläsare.</p>' +
      '<div class="recent4">' +
      (cards || '<p>Inga äldre projekt eller konfliktkopior hittades här.</p>') +
      '</div><div class="filemenu">' +
      button('open', 'FolderOpen', 'Öppna projektfil') +
      '</div>',
    'wide'
  );
}
async function importProject4(input, asCopy = false, href) {
  if (opening4) return;
  opening4 = true;
  try {
    await pending4;
    if (head4.dirty && !head4.downloadRequested) return toast('Spara först en kopia av dina ändringar.');
    const data = vault4 ? vault4.parse(input) : structuredClone(input);
    if (!vault4 && !['studio-2', 'studio-4', 'studio-5', 'rhinestone-studio-2.0'].includes(data.version))
      throw Error('version');
    // The standalone editor has no host parser to clear approvals on import.
    if (!vault4) {
      for (const page of [data.doc, data.doc.otherSide]) {
        for (const hole of Object.values(page?.prod4?.holes || {})) {
          hole.approved = false;
          hole.confirmation = null;
          delete hole.machineToken;
        }
      }
    }
    const before = head4,
      no = saveIndex4;
    const d = await unpack(data);
    if (before !== head4 || no !== saveIndex4) return toast('Projektet ändrades. Öppna filen på nytt.');
    if (asCopy) d.name += ' · kopia';
    startProject4(d);
  } catch (err) {
    if (err.message === 'generator')
      return dialog(
        'Återställ äldre projekt',
        '<div class="filemenu"><p>Projektet saknar en sparad stenlista. Öppna originalet och spara en redigerbar kopia med stenar.</p>' +
          projectLink4(href || vault4.classicUrl, 'Öppna originalet') +
          '</div>'
      );
    toast('Projektet kunde inte öppnas. Originalet ligger kvar.');
  } finally {
    opening4 = false;
  }
}
async function projectAction4(a, k) {
  if (a === 'recent4') return recent4();
  if (a === 'raw4') {
    try {
      const previous = k.startsWith('previous_'),
        head = await readProject4(previous ? k.slice(9) : k),
        row = previous ? head.previous : head;
      if (!row?.data) throw Error('missing');
      return downloadProject4(row.data, previous ? row.rev : undefined);
    } catch {
      return toast('Projektfilen kunde inte hämtas.');
    }
  }
  if (a === 'recentOpen' || a === 'restore4') return pickProject4(k, a === 'restore4');
  if (a === 'legacy4') return legacyProjects4();
  if (a === 'legacyOpen4') {
    const item = legacyItems4[Number(k)];
    if (item) return importProject4(item.data, true, item.href);
  }
  if (a === 'sync4' || a === 'saveVault4') {
    await pending4;
    if (head4.vaultError && !head4.conflict) await retryMirror4();
    if (a === 'sync4') await vault4?.sync();
    savedState4();
    return;
  }
  if (a === 'fork4')
    return dialog(
      'Spara kopia',
      '<div class="filemenu"><label>Namn<input id="forkName4" maxlength="60" value="' +
        e(doc.name) +
        ' · kopia"></label>' +
        button('forkSave4', 'CopyPlus', 'Spara och öppna kopian', undefined, 'primary') +
        '</div>'
    );
  if (a === 'forkSave4') {
    let d = structuredClone(doc);
    d.name = $('#forkName4').value.trim() || 'Kopia';
    return startProject4(d);
  }
}
async function recoverProject4() {
  const unsubscribe = vault4?.subscribe(() => {
    if (!writing4 && head4.rev && !head4.dirty) {
      const current = vault4.read();
      const shared = current.designs.find((d) => d.designId === head4.id);
      if (current.status === 'ok' && head4.vaultError && shared?.revisionId === head4.token &&
          !(doc.photo && shared.snapshot.doc.photoExcluded)) {
        head4.vaultToken = head4.token;
        head4.vaultError = false;
      }
      if (
        !head4.vaultError &&
        current.status === 'ok' &&
        (shared?.revisionId !== head4.token || (doc.photoExcluded && shared.snapshot.doc.photo))
      )
        head4.conflict = true;
      savedState4();
    }
    projectChanged4();
  });
  window.addEventListener('pagehide', (ev) => {
    if (!ev.persisted) unsubscribe?.();
  });
  try {
    studioDB4 = await openDB4();
  } catch {
    state4('Spara som fil');
    toast('Lokal lagring är inte tillgänglig. Spara en projektfil.');
    return;
  }
  let id;
  try {
    id = localStorage.getItem(activeKey4);
    fav = JSON.parse(localStorage.getItem(projectDB4 + '.fav') || '[]').filter(
      (x) => typeof x === 'string' && /^[a-z0-9_-]+$/i.test(x)
    );
  } catch {
    /* My Projects remains available when the last selection cannot be read. */
  }
  const linked = new URLSearchParams(window.parent.location.search).get('project');
  if (linked !== null) {
    if (validProjectId4(linked)) {
      const local = await readDB4(linked).catch(() => null);
      const remote = vault4?.read().designs.find((d) => d.designId === linked);
      if (local && remote && remote.revisionId !== local.token) {
        return dialog(
          'Välj version',
          '<div class="filemenu"><p>Det här projektet har olika versioner på enheten och i valvet. Väljer du valvet sparas en avvikande lokal version som en egen kopia i Mina projekt.</p>' +
            button(
              'recentOpen:' + linked,
              'HardDrive',
              'Lokalt · ' + (local.data?.doc?.name || 'Skadat utkast') + ' · v' + local.rev
            ) +
            button(
              'recentOpen:vault_' + linked,
              'Archive',
              'Valv · ' + remote.snapshot.doc.name + ' · v' + remote.revision
            ) +
            '</div>'
        );
      }
      if (local || remote) await pickProject4(local ? linked : 'vault_' + linked);
      if (head4.rev) return;
    }
    return dialog(
      'Projektet kunde inte öppnas',
      '<div class="filemenu"><p>Kontrollera länken eller välj ett sparat projekt. Om synkning pågår kan du försöka igen om en stund.</p>' +
        button('recent4', 'FolderOpen', 'Mina projekt och versioner') +
        '</div>'
    );
  }
  if (!validProjectId4(id)) {
    if (location.hash === '#som') heartDemo4();
    return;
  }
  let row;
  try {
    row = await readDB4(id);
    if (!row) return;
    if (restoredPhoto4(row)) return pickProject4(id);
    doc = await unpack(row.data);
    sel = [];
    head4 = localHead4(row);
    savedState4();
    syncLinks4();
  } catch {
    dialog(
      'Det senaste utkastet gick inte att läsa',
      '<div class="filemenu"><p>Det ligger kvar i Mina projekt. Du kan hämta originalet eller öppna en tidigare kopia.</p>' +
        button('raw4:' + id, 'Download', 'Hämta original') +
        (row?.previous ? button('restore4:' + id, 'History', 'Öppna föregående version') : '') +
        '</div>'
    );
  }
}
