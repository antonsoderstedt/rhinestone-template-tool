const features5 = [
  ['assistant', 'Sparkles', 'Designhjälp', 'Jämför passform, detaljer, stenåtgång och avstånd före ändring.'],
  ['fusion', 'Lasso', 'Byt detalj', 'Behåll formen och hämta en del från ett annat förslag.'],
  ['photo', 'Camera', 'Mät plaggfoto', 'Markera en ficka och kontrollera måtten på ditt plagg.'],
  ['fitting', 'Orbit', 'Foto & 3D', 'Se motivet på plagget och prova rörelse, ljus och olika placeringar.'],
  ['search', 'ScanSearch', 'Sök med bild', 'Hitta liknande motiv i ditt bibliotek.'],
  ['light', 'Sun', 'Ljus och strass', 'Prova kristall, AB och svart strass i sidoljus.'],
  ['budget', 'Grid3X3', 'Stenbudget', 'Jämför tre toningar med ett högsta antal stenar.'],
  ['command', 'Command', 'Beskriv en söm', 'Skriv hur du vill ha raderna och granska resultatet.'],
];
function context5(o) {
  if (o.locked) return '';
  if (o.seam4) return button('new5:command', 'Command', 'Beskriv en ändring', undefined, 'inline5');
  if (o.budget5) return button('new5:budget', 'Grid3X3', 'Ändra stenbudget', undefined, 'inline5');
  return button('new5:fusion', 'Lasso', 'Byt detalj', undefined, 'inline5');
}
function feature5(k) {
  if ((k === 'light' || k === 'search') && $dialog.classList.contains('labMenu5') && $dialog.open) $dialog.close();
  if (k !== 'command' && seamOpen4() && seam4?.pts.length) {
    if ($dialog.open) $dialog.close();
    return toast('Spara sömmen med Klar eller välj Avbryt innan du byter verktyg.');
  }
  if (k === 'assistant') return assistant20();
  if (k === 'light') {
    light5.flat = false;
    return trigger('view:preview');
  }
  const open = {
    fitting: openFitting,
    fusion: window.openFusion5,
    search: openSearch5,
    photo: openPhoto5,
    budget: window.openBudget5,
    command: openCommand5,
  }[k];
  if (open) {
    open();
    if ($dialog.open) {
      $dialog.scrollTop = 0;
      $dialog.querySelector('.heading button')?.focus({ preventScroll: true });
    }
    return;
  }
  toast('Verktyget är inte tillgängligt i det här bygget.');
}
function openLab5() {
  dialog(
    'Verktyg',
    '<div class="labList5">' +
      features5
        .map(
          ([key, icon, label, detail]) =>
            '<button data-act="new5:' +
            key +
            '"><i>' +
            I(icon) +
            '</i><span><b>' +
            label +
            '</b><small>' +
            detail +
            '</small></span>' +
            I('ChevronRight') +
            '</button>'
        )
        .join('') +
      '</div><div class="labInfo5"><label><input id="toggleFast5" type="checkbox" ' +
      (speed5.on ? 'checked' : '') +
      '> Snabb ritning</label><small title="Från pekarrörelse till ritkommando respektive nästa bildruta i webbläsaren. Skärmens egen fördröjning tillkommer.">' +
      performanceInfo5() +
      '</small></div>',
    'labMenu5'
  );
  $('#toggleFast5').onchange = (ev) => {
    speed5.samples = [];
    speed5.frames = [];
    window.fastMode5(ev.target.checked);
    $('.labInfo5 small').textContent = performanceInfo5();
  };
}
document.addEventListener('keydown', (ev) => {
  if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k' && !$dialog.open && !drag) {
    ev.preventDefault();
    openLab5();
  }
});
