import { useEffect, useRef, useState } from 'react';
import { Shuffle } from 'lucide-react';
import './WovenLoom.css';

/*
 * « Le métier Bamousso » : un pagne qui se tisse rangée par rangée au fil du défilement.
 * Une navette dorée traverse la trame, le nom BAMOUSSO apparaît tissé dans l'étoffe,
 * le pointeur éclaire les fils et le visiteur peut changer de pagne.
 * Tout est dessiné dans un <canvas> : aucune image, aucune dépendance.
 */
const palettes = [
  { name: 'Ébène et or', base: '#172b24', colors: ['#d4ad56', '#ad4f2d', '#2f6b55', '#f3e6c8'], text: '#e9c878' },
  { name: 'Terre de Korhogo', base: '#2e1d14', colors: ['#e8d3a9', '#ad4f2d', '#11100e', '#c98b3b'], text: '#f3e6c8' },
  { name: 'Lagune Ébrié', base: '#0f2d3a', colors: ['#e9c878', '#2a7f8f', '#f3e6c8', '#c0573a'], text: '#f3e6c8' },
];

type Palette = typeof palettes[number];

function textMask(cols: number, rows: number, top: number, bottom: number) {
  const canvas = document.createElement('canvas');
  canvas.width = cols; canvas.height = rows;
  const ctx = canvas.getContext('2d');
  const mask = new Uint8Array(cols * rows);
  if (!ctx) return mask;
  const height = bottom - top;
  ctx.fillStyle = '#000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = height * 0.95;
  ctx.font = `900 ${size}px Inter, Arial, sans-serif`;
  const width = ctx.measureText('BAMOUSSO').width;
  if (width > cols * 0.9) { size *= (cols * 0.9) / width; ctx.font = `900 ${size}px Inter, Arial, sans-serif`; }
  ctx.fillText('BAMOUSSO', cols / 2, top + height / 2 + 0.5);
  const data = ctx.getImageData(0, 0, cols, rows).data;
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 110 ? 1 : 0;
  return mask;
}

function cellColor(x: number, y: number, rows: number, band: number, mask: Uint8Array, cols: number, p: Palette) {
  const [gold, clay, green, cream] = p.colors;
  if (y < band || y >= rows - band) {
    const k = y < band ? y : rows - 1 - y;
    if (k === 0) return clay;
    const block = Math.floor(x / 4);
    if ((block + k) % 2 === 0) return x % 4 === 0 ? green : gold;
    return (x + k) % 4 === 0 ? cream : green;
  }
  if (y === band || y === rows - band - 1) return (x % 2 === 0) ? gold : p.base;
  if (mask[y * cols + x]) return p.text;
  return p.base;
}

export default function WovenLoom() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paletteIndex, setPaletteIndex] = useState(0);
  const palette = useRef(palettes[0]);
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef(0);

  useEffect(() => {
    palette.current = palettes[paletteIndex];
    window.dispatchEvent(new Event('bm-loom-redraw'));
  }, [paletteIndex]);

  useEffect(() => {
    const element = canvas.current, box = wrap.current;
    const ctx = element?.getContext('2d');
    if (!element || !box || !ctx) return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let cols = 0, rows = 0, cell = 0, band = 0, mask = new Uint8Array(0);

    const layout = () => {
      const width = box.clientWidth;
      const mobile = width < 640;
      cols = mobile ? 60 : 72;
      cell = width / cols;
      rows = Math.round((mobile ? 0.5 : 0.36) * cols);
      band = Math.max(3, Math.round(rows * 0.2));
      const height = rows * cell;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(width * dpr);
      element.height = Math.round(height * dpr);
      element.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mask = textMask(cols, rows, band + 2, rows - band - 2);
    };

    const progress = () => {
      if (reduced) return 1;
      const rect = box.getBoundingClientRect();
      const vh = window.innerHeight;
      return Math.min(1, Math.max(0, (vh * 0.9 - rect.top) / (vh * 0.75)));
    };

    const draw = () => {
      frame.current = 0;
      const p = palette.current;
      const width = cols * cell, height = rows * cell;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = '#10201a';
      ctx.fillRect(0, 0, width, height);
      // Fils de chaîne (verticaux) encore nus
      ctx.strokeStyle = 'rgba(243,230,200,.28)';
      ctx.lineWidth = Math.max(1, cell * 0.18);
      for (let x = 0; x < cols; x++) {
        ctx.beginPath(); ctx.moveTo((x + 0.5) * cell, 0); ctx.lineTo((x + 0.5) * cell, height); ctx.stroke();
      }
      const woven = progress() * rows;
      const full = Math.floor(woven);
      const partial = woven - full;
      const drawCell = (x: number, y: number) => {
        const px = x * cell, py = y * cell;
        ctx.fillStyle = cellColor(x, y, rows, band, mask, cols, p);
        ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
        // Dessus / dessous du fil : relief du tissage
        if ((x + y) % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,.13)';
          ctx.fillRect(px, py + cell * 0.12, cell, cell * 0.22);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,.2)';
          ctx.fillRect(px, py, cell * 0.16, cell);
          ctx.fillRect(px + cell * 0.84, py, cell * 0.16, cell);
        }
      };
      for (let y = 0; y < Math.min(full, rows); y++) for (let x = 0; x < cols; x++) drawCell(x, y);
      if (full < rows) {
        const leftToRight = full % 2 === 0;
        const done = Math.floor(partial * cols);
        for (let i = 0; i < done; i++) drawCell(leftToRight ? i : cols - 1 - i, full);
        // Navette dorée et son fil de trame
        const sx = leftToRight ? partial * width : width - partial * width;
        const sy = (full + 0.5) * cell;
        ctx.strokeStyle = p.colors[0]; ctx.lineWidth = Math.max(1.2, cell * 0.22);
        ctx.beginPath(); ctx.moveTo(leftToRight ? 0 : width, sy); ctx.lineTo(sx, sy); ctx.stroke();
        const len = cell * 3.2, h = cell * 0.9;
        const grad = ctx.createLinearGradient(sx, sy - h, sx, sy + h);
        grad.addColorStop(0, '#f6dc96'); grad.addColorStop(1, '#a8792c');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.ellipse(sx, sy, len / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#10201a';
        ctx.beginPath(); ctx.ellipse(sx, sy, len / 5, h / 5, 0, 0, Math.PI * 2); ctx.fill();
      }
      // Lumière du pointeur : les fils s'illuminent sous la main
      if (pointer.current) {
        const { x, y } = pointer.current;
        const light = ctx.createRadialGradient(x, y, 0, x, y, cell * 9);
        light.addColorStop(0, 'rgba(255,236,180,.38)'); light.addColorStop(1, 'rgba(255,236,180,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = light; ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'source-over';
      }
    };

    const schedule = () => { if (!frame.current) frame.current = requestAnimationFrame(draw); };
    const onMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      pointer.current = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      schedule();
    };
    const onLeave = () => { pointer.current = null; schedule(); };

    layout(); draw();
    const resize = new ResizeObserver(() => { layout(); schedule(); });
    resize.observe(box);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('bm-loom-redraw', schedule);
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerleave', onLeave);
    return () => {
      resize.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('bm-loom-redraw', schedule);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerleave', onLeave);
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, []);

  const current = palettes[paletteIndex];
  return <section className="bmh-loom" aria-labelledby="bmh-loom-title">
    <div className="bmh-shell">
      <header className="bmh-loom-head">
        <p className="bmh-kicker"><i /> Le métier Bamousso</p>
        <h2 id="bmh-loom-title">Chaque talent est un fil.<span> Ensemble, nous tissons l’avenir.</span></h2>
        <p>Faites défiler la page : le pagne se tisse sous vos yeux, rangée après rangée.</p>
      </header>
      <div className="bmh-loom-frame" ref={wrap}>
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      <div className="bmh-loom-tools">
        <button type="button" onClick={() => setPaletteIndex(i => (i + 1) % palettes.length)}>
          <Shuffle size={16} aria-hidden="true" />Changer de pagne
        </button>
        <span aria-live="polite">Motif : <strong>{current.name}</strong></span>
      </div>
    </div>
  </section>;
}
