// A dedicated short-lived frame uses the original geometry and loaders. It never
// runs boot(), activates an existing draft, writes history or exports cut files.
function conversionFrame() {
  if (document.documentElement.dataset.copyTo !== 'studio3') return false;
  window.projectForStudio3 = async (data, calibration) => {
    doc = data.doc;
    measurements20 = cutEngine4.measuredHoles(calibration);
    if (both4(doc).length > 160) throw Error('Dela upp originalet i projekt med högst 160 lager.');
    void loadPrivateCatalog();
    await unpack(data);
    const src = doc,
      model = wearId(src),
      layers = [];
    const substitute = model === 'photo' || model === 'blank';
    const size = substitute ? 'XL' : wardrobe.sizeFor(model, src.garmentSize);
    const target = substitute ? 'boxy' : model;
    const flat = src.measure4?.[wearMeasurePath(src)];
    const measurement = !substitute && wardrobe.measured(flat) ? { w: flat.w, h: flat.h } : undefined;
    let total = 0;
    for (const page of [src, src.otherSide].filter(Boolean)) {
      const side = page === src ? src.side : src.side === 'back' ? 'front' : 'back';
      doc = { ...src, ...page, side };
      const face = wardrobe.silhouette(target, size, side, measurement);
      const dx = substitute ? face.x : doc.dx,
        dy = substitute ? face.y : doc.dy;
      for (const o of doc.objects) {
        const shape = geometry(o);
        if (shape.problem4 || !shape.length || shape.length > 40000 || (total += shape.length) > 160000)
          throw Error(
            'Kontrollera lagret ”' +
              String(o.name) +
              '” i Studio 2. Det är tomt, för stort eller saknar underlag.'
          );
        const dots = points(o).map((p) => ({
          x: p.x + dx,
          y: p.y + dy,
          ss: p.ss,
          d: p.d,
          color: mapped20(p),
        }));
        layers.push({
          side,
          name: String(o.name || 'Lager'),
          hidden: !!o.hidden,
          locked: !!o.locked,
          group: o.group || undefined,
          // Pass only the selected face and text settings. The original
          // world-space holes remain authoritative until an explicit edit.
          legacyText: isStoneText(o) && !o.baseline4 && !o.flip && !o.a && !o.mirror && !o.pair
            ? { source: 'studio:' + o.font, word: o.text, tracking: o.tracking, bend: o.arc, color: o.color }
            : undefined,
          dots,
        });
      }
    }
    return {
      model: target,
      side: src.side,
      name: src.name,
      tone: src.tone,
      size,
      measurement,
      layers,
      notice: substitute
        ? 'Ytan eller det egna fotot saknar en direkt motsvarighet. Stenarna centreras på en T-shirt i samma skala. Kontrollera placeringen.'
        : '',
    };
  };
  return true;
}
