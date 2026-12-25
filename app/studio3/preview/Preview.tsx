'use client';

import { useEffect, useRef, useState } from 'react';
import { Box, Camera, Download, Focus, Minus, Plus, RotateCcw, Sun } from 'lucide-react';
import { photoFor } from './ground';
import { models, photographic } from '../../../studio2/wardrobe';
import { clamp, dimensions, focus, initialView, type Print, type View } from './framing';
import { materials, type Materials, type Renderer } from './materials';
import styles from './Preview.module.css';

const unavailable = '3D kunde inte visas. Du kan fortsätta i den plana vyn.';
const noImage = 'Förhandsvisningen kunde inte laddas. Kontrollera plaggfotot.';
type Active = { source: Materials; renderer: Renderer; space: boolean };

export default function Preview({ garment, dots, vinyl, name, selectSide }: Print & {
  name: string;
  selectSide?: (side: Print['garment']['side']) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState<Active>();
  const [view, setView] = useState(initialView);
  const [space, setSpace] = useState(false);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number; rotate: boolean; start: View } | null>(null);
  const source = active?.source;
  const current = source?.print.garment === garment && source.print.dots === dots && source.print.vinyl === vinyl;
  const ready = !!active && current && active.space === space;

  useEffect(() => {
    const task = new AbortController();
    materials({ garment, dots, vinyl }, task.signal).then((source) => {
      if (!task.signal.aborted) {
        setNotice('');
        setActive({ source, renderer: source.flat, space: false });
      }
    }).catch(() => { if (!task.signal.aborted) setNotice(noImage); });
    return () => task.abort();
  }, [garment, dots, vinyl]);

  useEffect(() => {
    if (!source || !space || !current) return;
    let done = false;
    let scene: Renderer | undefined;
    function failed() {
      if (done || !source) return;
      setActive({ source, renderer: source.flat, space: false });
      setSpace(false);
      setNotice(unavailable);
    }
    import('./space').then(({ spatialView }) => {
      if (done) return;
      scene = spatialView(source, failed);
      setActive({ source, renderer: scene, space: true });
    }).catch(failed);
    return () => { done = true; scene?.dispose(); };
  }, [source, space, current]);

  useEffect(() => {
    const out = canvas.current;
    if (!out || !active || !ready) return;
    let raf = 0;
    function draw() {
      if (!out || !active) return;
      const w = out.clientWidth, h = out.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(2, devicePixelRatio || 1, 2048 / Math.max(w, h));
      if (out.width !== Math.round(w * scale) || out.height !== Math.round(h * scale)) {
        out.width = Math.round(w * scale);
        out.height = Math.round(h * scale);
      }
      try { active.renderer.draw(out, view); }
      catch {
        if (space) {
          setActive({ source: active.source, renderer: active.source.flat, space: false });
          setSpace(false);
          setNotice(unavailable);
        } else setNotice(noImage);
      }
    }
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(out);
    schedule();
    return () => { cancelAnimationFrame(raf); observer.disconnect(); };
  }, [active, ready, space, view]);

  function update(changes: Partial<View>) {
    setView((prev) => ({ ...prev, ...changes }));
  }
  function zoomBy(factor: number, x = 0, y = 0) {
    setView((prev) => {
      const zoom = clamp(prev.zoom * factor, 1, 12);
      const pan = (p: number, origin: number) => zoom === 1 ? 0 : origin + (p - origin) * zoom / prev.zoom;
      return { ...prev, zoom, panX: pan(prev.panX, x), panY: pan(prev.panY, y) };
    });
  }
  useEffect(() => {
    const stage = canvas.current;
    if (!stage) return;
    function wheel(e: WheelEvent) {
      if (!stage || e.ctrlKey || e.metaKey || !e.deltaY) return;
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const delta = clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -110, 110);
      zoomBy(Math.exp(-0.0028 * delta),
        (e.clientX - rect.left) / rect.width - 0.5,
        (e.clientY - rect.top) / rect.height - 0.5);
    }
    stage.addEventListener('wheel', wheel, { passive: false });
    return () => stage.removeEventListener('wheel', wheel);
  }, []);

  function show3D(enabled: boolean) {
    if (space === enabled || !source) return;
    setNotice('');
    setSpace(enabled);
    if (!enabled) setActive({ source, renderer: source.flat, space: false });
  }
  async function save() {
    if (!ready || !active || !canvas.current || saving) return;
    setSaving(true);
    try {
      const saved = document.createElement('canvas');
      const area = canvas.current;
      Object.assign(saved, dimensions(area.clientWidth / area.clientHeight, 2560));
      active.renderer.draw(saved, view);
      const png = await new Promise<Blob | null>((resolve) => saved.toBlob(resolve, 'image/png'));
      if (!png) throw Error();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(png);
      a.download = [name.replace(/[^\p{L}\p{N}_-]+/gu, '-'), garment.side === 'back' ? 'bak' : 'fram', space ? '3d' : 'foto'].join('-') + '.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch { setNotice('Det gick inte att spara PNG-bilden. Försök igen i den plana vyn.'); }
    finally { setSaving(false); }
  }
  const label = models[garment.model][0] + ' · ' + garment.size + ' · ' + (garment.side === 'back' ? 'Bak' : 'Fram');
  const instructions = space ? 'Dra för att rotera. Skift + dra flyttar plagget.' : 'Dra för att flytta och skrolla för att zooma.';
  const illustrated = !photoFor(garment) && ((current && source.fallback) || !photographic(garment.model));
  return <div className={styles.panel}>
    <div className={styles.toolbar}>
      <div className={styles.segment}>
        <button type="button" aria-pressed={!space} onClick={() => show3D(false)}><Camera size={16}/>Foto</button>
        <button type="button" aria-pressed={space} onClick={() => show3D(true)} disabled={!current}><Box size={16}/>3D</button>
      </div>
      {selectSide && <div className={styles.segment} role="group" aria-label="Plaggsida">
        {(['front', 'back'] as const).map(side =>
          <button key={side} type="button" aria-pressed={side === garment.side} onClick={() => {
            if (side === garment.side) return;
            setNotice('');
            update({ zoom: 1, panX: 0, panY: 0 });
            selectSide(side);
          }}>{side === 'front' ? 'Fram' : 'Bak'}</button>
        )}
      </div>}
      <span className={styles.name}>{models[garment.model][0]} · {garment.size} · {
        dots.length || vinyl.length ? dots.length.toLocaleString('sv-SE') + ' stenar · ' + vinyl.length + ' vinyldelar' :
        'Inga synliga motiv'
      }</span>
      <button type="button" className={styles.save} disabled={!ready || saving || notice === noImage} onClick={save}>
        <Download size={16}/>{saving ? 'Sparar…' : 'Spara PNG'}
      </button>
    </div>
    <div className={styles.stage}>
      <canvas ref={canvas} tabIndex={0} aria-label={label + '. ' + instructions + ' Använd piltangenterna eller plus och minus.'}
        onKeyDown={(e) => {
          const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
          const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
          if (dx || dy) {
            if (space && !e.shiftKey) update({ yaw: clamp(view.yaw + dx * 5, -65, 65), pitch: clamp(view.pitch + dy * 5, -35, 35) });
            else update({ panX: view.panX + dx * 0.04, panY: view.panY + dy * 0.04 });
          } else if (e.key === '+' || e.key === '=') zoomBy(1.3);
          else if (e.key === '-') zoomBy(1 / 1.3);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, start: view, rotate: space && !e.shiftKey };
        }}
        onPointerMove={(e) => {
          const hold = drag.current;
          if (!hold || hold.id !== e.pointerId) return;
          const dx = (e.clientX - hold.x) / e.currentTarget.clientWidth;
          const dy = (e.clientY - hold.y) / e.currentTarget.clientHeight;
          const start = hold.start;
          if (hold.rotate) update({ yaw: clamp(start.yaw - 160 * dx, -65, 65), pitch: clamp(start.pitch + 90 * dy, -35, 35) });
          else update({ panX: start.panX + dx, panY: start.panY + dy });
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onDoubleClick={() => setView(initialView)}
      />
      {!ready && <span role="status" className={styles.loading}>{notice || (space ? 'Laddar 3D…' : 'Förbereder plagget…')}</span>}
      <div className={styles.tools}>
        <button type="button" disabled={view.zoom <= 1} aria-label="Zooma ut" onClick={() => zoomBy(1 / 1.4)}><Minus size={16}/></button>
        <output>{Math.round(view.zoom * 100)} %</output>
        <button type="button" disabled={view.zoom >= 12} aria-label="Zooma in" onClick={() => zoomBy(1.4)}><Plus size={16}/></button>
        <button type="button" disabled={!ready || !source.region} onClick={() => {
          const c = canvas.current;
          if (source?.region && c) update(focus(source.box, source.region, c.clientWidth / c.clientHeight));
        }}><Focus size={16}/>Detalj</button>
        <button type="button" onClick={() => setView(initialView)} aria-label="Återställ" title="Återställ"><RotateCcw size={16}/></button>
      </div>
    </div>
    <div className={styles.light}>
      <label><Sun size={16}/>Ljusvinkel<input type="range" min="-180" max="180" value={view.angle} onChange={(e) => update({ angle: +e.target.value })}/><output>{view.angle}°</output></label>
      <label>Styrka<input type="range" min="0" max="100" value={Math.round(view.power * 100)} onChange={(e) => update({ power: +e.target.value / 100 })}/><output>{Math.round(view.power * 100)} %</output></label>
    </div>
    <div className={styles.hint}>
      <span>{instructions} {illustrated && !space ? 'Illustrerad modell. ' : ''}{garment.photos?.[garment.side] ? 'Eget foto med mått för vald sida. ' : garment.photo && 'Samma egna foto används som bakgrund på båda sidor. '}PNG visar en uppskattning för vald sida.</span>
      <span role="status">
        {ready && !dots.length && !vinyl.length && 'Inga synliga motiv på den här sidan. '}
        {ready && notice}
        {ready && active.renderer.missing > 0 && (active.renderer.missing === 1 ? ' En sten syns inte i vyn.' : ' ' + active.renderer.missing + ' stenar syns inte i vyn.')}
        {ready && source.outside > 0 && ' Kontrollera stenar utanför plagget.'}
        {vinyl.length > 0 && ' Vinyl visas bara på tyget.'}
      </span>
    </div>
  </div>;
}
