// The home screen is a view of the same workspace. Opening it never replaces a draft.
function example20() {
  const d = sample(),
    art = wearCalc(d);
  const marks = d.objects
    .flatMap(points)
    .map(
      ({ x, y, d }, i) =>
        '<circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="' +
        d / 2 +
        '" fill="url(#crystal20)" opacity="' +
        (0.82 + (i % 6) * 0.035) +
        '"/>'
    )
    .join('');
  return (
    '<svg focusable="false" aria-hidden="true" viewBox="-242 99 261 181" preserveAspectRatio="xMidYMid slice">' +
    '<defs><radialGradient id="crystal20" cx=".35" cy=".27" r=".82"><stop stop-color="#fff"/><stop offset=".38" stop-color="#fff"/><stop offset=".54" stop-color="#c5cee9"/><stop offset=".81" stop-color="#faf7ff"/><stop offset="1" stop-color="#7788ba"/></radialGradient></defs>' +
    art.art() +
    '<g transform="translate(' +
    d.dx +
    ' ' +
    d.dy +
    ')">' +
    marks +
    '</g></svg>'
  );
}

let homeTicket20 = 0;
async function homeRecents20() {
  const list = $('#recentList20');
  if (!list || !$dialog.open) return;
  const ticket = ++homeTicket20,
    rows = await recentProjects4();
  if (!list.isConnected || ticket !== homeTicket20 || list.contains(document.activeElement)) return;
  list.innerHTML = rows.length
    ? rows
        .slice(0, 4)
        .map((r) => {
          const time = new Date(r.time);
          const label = Number.isFinite(+time)
            ? time.toLocaleString('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
            : '';
          return (
            '<button data-act="recentOpen:' +
            e(r.id) +
            '"><i>' +
            (r.image ? '<img alt="" src="' + r.image + '">' : I('Layers')) +
            '</i><span><b>' +
            e(r.name) +
            '</b><small>' +
            label +
            ' · ' +
            (r.source === 'vault' ? 'Arbetsyta' : 'Lokalt') +
            '</small></span></button>'
          );
        })
        .join('')
    : '<p>Här visas dina senaste projekt när du börjar designa.</p>';
}
window.addEventListener('studio2-projects-changed', homeRecents20);
function home20() {
  const current = !!(head4.rev || head4.dirty || hist.length);
  dialog(
    'Rhinestone Studio 2.0',
    '<div class="welcome20"><section><div class="intro20"><h3>Vad vill du skapa?</h3>' +
      '<p>Välj ett plagg, använd ett eget foto eller börja med en tom canvas.</p>' +
      button('clearNew', 'Plus', 'Nytt projekt', 'Nytt projekt', 'primary') +
      button('atelierStart', 'WandSparkles', 'Motivateljén', 'Motivateljén', 'outline') +
      button('open', 'FolderOpen', 'Öppna projektfil', 'Öppna projektfil', 'outline') +
      (current
        ? button('resume20', 'ArrowRight', 'Fortsätt med ' + doc.name, 'Fortsätt med ' + doc.name, 'resume20')
        : '') +
      '</div><button class="demo20" data-act="' +
      (current ? 'sample' : 'resume20') +
      '">' +
      example20() +
      '<span>Prova Midnight Wings ' +
      I('ArrowUpRight') +
      '</span></button></section>' +
      '<div class="section20"><h3>Senaste projekt</h3>' +
      button('recent4', 'History', 'Alla projekt och versioner') +
      '</div>' +
      '<div id="recentList20" aria-live="polite"></div><div class="links20">' +
      button('legacy4', 'Archive', 'Tidigare projekt') +
      '<a href="' +
      e(studioRoot) +
      '/workspace/" target="_top">Fler verktyg ' +
      I('ArrowUpRight') +
      '</a></div></div>',
    'home20'
  );
  $('.home20 .heading h2').insertAdjacentHTML('afterbegin', I('Gem'));
  $('.home20 .primary').focus();
  homeRecents20();
}
