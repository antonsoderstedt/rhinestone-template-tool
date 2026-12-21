const studioRoot = document.documentElement.dataset.base || '';
window.Studio2Vault = window.parent.Studio2Vault;
async function mountStudio(start) {
  const surface = document.getElementById('startup');
  try {
    // Project recovery and the built-in tools are independent of optional assets.
    await start();
    surface.remove();
  } catch (err) {
    console.error(err);
    surface.hidden = false;
    surface.textContent = 'Studion kunde inte starta. ';
    const back = document.createElement('a');
    back.target = '_top';
    back.href = studioRoot + '/rhinestone/';
    back.textContent = 'Öppna tidigare version';
    surface.append(back);
  }
}

// A public, locally drawn 5 x 7 alphabet keeps text usable without licensed files.
function studioAlphabet() {
  const g = {};
  const rows = [
    '0e11111f111111',
    '1e11111e11111e',
    '0f10101010100f',
    '1e11111111111e',
    '1f10101e10101f',
    '1f10101e101010',
    '0f10101311110f',
    '1111111f111111',
    '0e04040404040e',
    '0702020212120c',
    '11121418141211',
    '1010101010101f',
    '111b1515111111',
    '11191513111111',
    '0e11111111110e',
    '1e11111e101010',
    '0e11111115120d',
    '1e11111e141211',
    '0f10100e01011e',
    '1f040404040404',
    '1111111111110e',
    '11111111110a04',
    '1111111515150a',
    '11110a040a1111',
    '11110a04040404',
    '1f01020408101f',
    '0e11131519110e',
    '040c040404040e',
    '0e11010204081f',
    '1e01010e01011e',
    '02060a121f0202',
    '1f10101e01011e',
    '0e10101e11110e',
    '1f010204080808',
    '0e11110e11110e',
    '0e11110f01010e',
  ];
  for (const [index, str] of rows.entries()) {
    let data = '';
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 5; x++)
        if (parseInt(str.slice(y * 2, y * 2 + 2), 16) & (16 >> x)) {
          data += String.fromCharCode((x * 160) & 255, (x * 160) >> 8, (y * 160) & 255, (y * 160) >> 8, 0);
        }
    g['ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'[index]] = btoa(data);
  }
  return { 'studio-block': { name: 'Studio Block', source: 'Strasstypsnitt', g } };
}
