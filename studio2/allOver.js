// Preview and commit use the same list of physical hole centres. Existing
// layers are exclusions, including locked layers, without changing their order.
function fieldShape20(d) {
  const photo = photoTool5.active(d);
  if (!photo) return wearSilhouette(d);
  const { center: [x,y], poly } = photoTool5.layout(photo);
  return {x,y,w:photo.w,h:photo.h,rings:[poly],minimum:photo.margin};
}
function openAllOver() {
  const shape = fieldShape20(doc);
  if (!shape?.rings?.length) return toast('Välj först en plaggmodell med en kontur.');
  readMeasurements20();
  const names = { hex: 'Bikaka', grid: 'Raka rader', diagonal: 'Diagonal', scatter: 'Spridda', fadeDown: 'Tät upptill', fadeUp: 'Tät nedtill' };
  const old = current().length === 1 && current()[0].field20 && !current()[0].locked && !current()[0].hidden ? current()[0] : null;
  const minEdge = Math.ceil((shape.minimum || 0) * 100) / 100;
  const palette = old ? new Set(points(old).map(p => mapped20(p).toLowerCase())) : new Set();
  const multiple = palette.size > 1;
  const edited = old && (multiple || old.edits?.length || old.moves || old.stoneEdits20?.length || old.flip || old.a ||
    Math.abs(old.x + doc.dx - shape.x)>0.001 || Math.abs(old.y + doc.dy - shape.y)>0.001 ||
    Math.abs(old.w - shape.w)>0.001 || Math.abs(old.h - shape.h)>0.001);
  const oldIndex = old ? doc.objects.indexOf(old) : -1;
  const previous = old?.field20;
  const ss = old?.ss || 'SS10';
  const swatch = old ? (palette.size === 1 ? [...palette][0] :
    mapped20({ss, color:stoneColor(old)}).toLowerCase()) : '#f4f3ff';
  const decimal = (n) => Number(n.toFixed(2)).toLocaleString('sv-SE');
  const label = (id, name, min, max, value, step = 1) =>
    '<label>' + name + '<input required type="number" id="ao-' + id + '" value="' + e(value) + '" min="' + min + '" max="' + max + '" step="' + step + '"></label>';
  let style = Object.hasOwn(names, previous?.style) ? previous.style : 'hex';
  let seed = Number.isSafeInteger(previous?.seed) ? previous.seed : 11;
  const baseDocument = doc;
  const occupied = () => visible().filter(o => o !== old).flatMap(points);
  let holes = occupied().map(p=>({x:p.x + doc.dx, y:p.y + doc.dy, d:p.d}));
  dialog('Heltäckande strass',
    '<div class="ao-body"><div class="ao-stage"><canvas id="ao-map" aria-label="Plaggets kontur med föreslagna stenar"></canvas>' +
    '<span>' + (doc.side === 'front' ? 'Framsida' : 'Baksida') + ' · ' + decimal(shape.w) + ' × ' + decimal(shape.h) + ' mm</span></div>' +
    '<div class="ao-control"><h3>Fördelning</h3><div class="ao-styles">' +
    Object.entries(names).map(([id,name])=>'<button type="button" data-distribution="' + id + '" aria-pressed="' + (style === id) + '"><canvas width="112" height="62" aria-hidden="true"></canvas>' + name + '</button>').join('') +
    '</div><div class="ao-presets"><button data-density="1">Tätt</button><button data-density="4">Klassiskt</button><button data-density="9">Luftigt</button><button id="ao-swap">Ny variant</button></div>' +
    '<div class="ao-controls"><label>Stenstorlek<select id="ao-size">' + Object.keys(sizes).map(s=>'<option '+(s===ss?'selected':'')+'>'+s+'</option>').join('') +
    '</select></label><label>Färg<input type="color" id="ao-color" value="' + e(swatch) + '"></label>' +
    label('gap','Mellan hål (mm)',0.51,100,previous?.gap ?? 4,0.01) + label('margin','Kantmarginal (mm)',minEdge,200,Math.max(minEdge,previous?.margin ?? (doc.photo ? minEdge : 10)),0.01) +
    '</div><label>Högst antal stenar <span>· valfritt</span><input id="ao-budget" type="number" min="1" max="40000" step="1" placeholder="Upp till 40 000" value="' + e((previous?.maxCount === 40000 ? '' : previous?.maxCount) ?? '') + '"></label>' +
    (doc.photo ? '<p>Fördelningen följer ytan du markerat på fotot. Minsta marginal är sömsmånen på ' + decimal(minEdge) + ' mm.</p>' :
      '<p>Mönstret följer plaggets ytterkant och lämnar plats för synliga stenar. Mät plagget och kontrollera sömmar och fickor före skärning.</p>') +
    (multiple ? '<p>Det här lagret har flera färger. Den nya fördelningen får en färg.</p>' +
      '<label class="ao-confirm"><input id="ao-keep" type="checkbox" checked>Behåll originalet som ett dolt lager</label>' : '') +
    (edited ? '<label class="ao-confirm"><input id="ao-confirm" type="checkbox">Ersätt även mina manuella ändringar i det här lagret</label>' : '') +
    '</div></div>' +
    '<div class="ao-foot"><div id="ao-result" role="status"></div><button id="ao-apply" class="primary" disabled>' +
    (old ? 'Ersätt fördelningen' : 'Lägg på plagget') + '</button></div>', 'ao-dialog');
  const map = $('#ao-map'), apply = $('#ao-apply'), status = $('#ao-result');
  function option(key) { return $('#ao-' + key); }
  const styles = $$('.ao-styles button');
  const controlsPanel = $('.ao-control');
  function draw(canvas, model, dots, preview) {
    const g = canvas.getContext('2d');
    g.clearRect(0,0,canvas.width,canvas.height);
    g.save();
    const scale = 0.94 * Math.min(canvas.width/model.w,canvas.height/model.h);
    g.translate(canvas.width/2, canvas.height/2);
    g.scale(scale,scale);
    g.translate(-model.x,-model.y);
    if (preview) {
      g.beginPath();
      for (const ring of shape.rings) {
        ring.forEach(([x,y],i)=>i ? g.lineTo(x,y) : g.moveTo(x,y));
        g.closePath();
      }
      g.fillStyle = doc.tone;
      g.fill('evenodd');
      g.strokeStyle = '#100a2666'; g.lineWidth = 2/scale; g.stroke();
      g.fillStyle = '#ff8b38';
      for (const p of holes) {
        g.beginPath(); g.arc(p.x,p.y,p.d/2,0,Math.PI*2); g.fill();
      }
    }
    const r = preview ? hole20(option('size').value).d / 2 : 1.65;
    g.fillStyle = preview ? option('color').value : '#5e45bd';
    g.strokeStyle = '#24174370'; g.lineWidth = Math.min(1/scale,r*0.3);
    for (const p of dots) {
      g.beginPath(); g.arc(p.x,p.y,r,0,Math.PI*2); g.fill();
      if (preview && scale*r>1.5) g.stroke();
    }
    g.restore();
  }
  for (const b of styles) {
    const sample = silhouetteFill({rings:[[[0,0],[84,0],[84,42],[0,42]]],style:b.dataset.distribution,diameter:3.43,gap:5,margin:0,seed});
    draw(b.querySelector('canvas'),sample,sample.pts,false);
    b.onclick = () => {style=b.dataset.distribution; renderProposal();};
  }
  const controls = controlsPanel.querySelectorAll('input,select');
  const config = () => ({style, gap:option('gap').valueAsNumber, margin:option('margin').valueAsNumber,
    maxCount:option('budget').value === '' ? 40000 : option('budget').valueAsNumber, seed});
  let proposal = null, scheduled;
  function paintMap() {
    if (!map.isConnected || !$dialog.open) return;
    map.width = Math.max(50, Math.round(map.clientWidth * 2));
    map.height = Math.max(50, Math.round(map.clientHeight * 2));
    draw(map,shape,proposal?.pts || [],true);
  }
  function renderProposal() {
    cancelAnimationFrame(scheduled);
    proposal = null;
    apply.disabled = true;
    styles.forEach(b=>b.setAttribute('aria-pressed',String(style===b.dataset.distribution)));
    option('swap').hidden = !['scatter','fadeDown','fadeUp'].includes(style);
    if ([...controls].some(el=>!el.validity.valid)) {
      status.textContent = 'Kontrollera värdena. Minsta avstånd mellan hålen är 0,51 mm.';
      paintMap();
      return;
    }
    try {
      proposal = silhouetteFill({...config(), rings:shape.rings, obstacles:holes, diameter:hole20(option('size').value).d});
      const n = proposal.pts.length;
      const pitch = decimal(proposal.pitch);
      if (holes.length + n > 150000) throw Error('Minska antalet stenar. Projektet har fler än 150 000 hål.');
      status.textContent = n ? n.toLocaleString('sv-SE') + ' stenar · minst ' + pitch + ' mm mellan centrum' +
        (proposal.adjusted ? '. Glesare över hela ytan för att hålla antalet.' : '') +
        (holes.length ? ' Orange visar befintliga stenar.' : '') :
        'Inga stenar får plats. Minska kantmarginalen eller välj fler stenar.';
      const keep = multiple && option('keep').checked;
      if (multiple) {
        option('confirm').parentElement.hidden = keep;
        if (keep) status.textContent += ' Originalets färger finns kvar i ett dolt lager.';
      }
      apply.disabled = !n || Boolean(edited && !keep && !option('confirm').checked);
      if (n && apply.disabled) status.textContent += ' Bekräfta först att dina manuella ändringar får ersättas.';
    } catch (error) {
      status.textContent = error.message;
    }
    paintMap();
  }
  controlsPanel.oninput = () => {
    apply.disabled = true;
    cancelAnimationFrame(scheduled);
    scheduled = requestAnimationFrame(renderProposal);
  };
  for (const b of $$('[data-density]')) b.onclick = () => {option('gap').value=b.dataset.density; renderProposal();};
  option('swap').onclick = () => {seed++; renderProposal();};
  const observer = new ResizeObserver(paintMap);
  observer.observe(map);
  $dialog.addEventListener('close',()=>{observer.disconnect();cancelAnimationFrame(scheduled);},{once:true});
  apply.onclick = () => {
    if (apply.disabled || !proposal?.pts.length) return;
    if (doc !== baseDocument || old && doc.objects[oldIndex] !== old) {
      status.textContent = 'Projektet ändrades. Stäng och öppna fördelningen igen.';
      return;
    }
    const changed = readMeasurements20();
    const others = occupied();
    if (changed || others.length !== holes.length || others.some((p,i) =>
        p.d !== holes[i].d || p.x + doc.dx !== holes[i].x || p.y + doc.dy !== holes[i].y)) {
      holes = others.map(p=>({x:p.x + doc.dx, y:p.y + doc.dy, d:p.d}));
      renderProposal();
      status.textContent = 'Måtten ändrades. Kontrollera det nya förslaget. ' + status.textContent;
      return;
    }
    const {w,h,x,y,pts} = proposal;
    const retainInk = old && !multiple && option('color').value === swatch &&
      mapped20({ss:option('size').value, color:stoneColor(old)}).toLowerCase() === swatch;
    const keep = multiple && option('keep').checked;
    const layer = base('stroke','Heltäckande · '+names[style],{
      ss:option('size').value,w,h,x:x-doc.dx,y:y-doc.dy,gap:option('gap').valueAsNumber,
      color:retainInk ? old.color : option('color').value,
      ...(retainInk && old.inkMap ? {inkMap:structuredClone(old.inkMap)} : {}),
      field20:config(), exact4:true, pts:pts.map(p=>[+((p.x-x)/w).toFixed(9),+((p.y-y)/h).toFixed(9)]),
    });
    try {
      const probe = points(layer);
      if (probe.length !== pts.length || cutClearance4([...others,...probe]).conflicts > cutClearance4(others).conflicts)
        throw Error('En sten hamnar för nära ett annat hål. Justera avståndet.');
    } catch(err) {status.textContent=err.message;return;}
    $dialog.close();
    change(() => {
      if (!doc.photo) wearFreeFace(doc);
      layer.x=x-doc.dx;layer.y=y-doc.dy;
      layer.zone=zoneKey4(doc);
      if (old) {
        layer.id=old.id;
        layer.group=old.group;
        layer.attach=old.attach;
        doc.objects[oldIndex]=layer;
        if (keep) {
          const backup = { ...old, id:uid(), hidden:true, name:old.name + ' · original' };
          for (const key of ['group','attach','link4','tiles4']) delete backup[key];
          doc.objects.splice(oldIndex + 1, 0, backup);
        }
      }
      else doc.objects.push(layer);
      sel=[layer.id];
      focusPocket=false;
      mode='garment'; tool='select'; panel='';rightOpen=false;resetView();
    });
    canvas.focus({preventScroll:true});
  };
  renderProposal();
}
