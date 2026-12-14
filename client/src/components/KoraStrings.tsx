import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

/**
 * « Les cordes de la kora » : 21 cordes dorées tendues devant la vidéo.
 * Elles vibrent quand le pointeur les traverse, à chaque frappe au clavier
 * (pluck) et toutes ensemble en cascade quand le formulaire est prêt (strum).
 */
export type KoraHandle = { pluck: () => void; strum: () => void };

type Str = { amp: number; vel: number; at: number; glow: number; hue: number };
type Mote = { x: number; y: number; vx: number; vy: number; life: number; size: number };

const COUNT = 21;
const COLORS = ['#f3d488', '#e9c878', '#d4ad56', '#e9c878', '#f6e2ad', '#c9653f', '#e9c878'];

const KoraStrings = forwardRef<KoraHandle>((_, ref) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strings = useRef<Str[]>(Array.from({ length: COUNT }, (_, i) => ({ amp: 0, vel: 0, at: .5, glow: 0, hue: i % COLORS.length })));
  const motes = useRef<Mote[]>([]);
  const cursor = useRef(0);
  const geometry = useRef({ w: 0, h: 0 });
  const reduced = useRef(false);

  const xAt = (i: number, y: number) => {
    const { w, h } = geometry.current;
    // Les cordes s'évasent du chevalet (haut, resserré) vers la caisse (bas, large), comme une kora.
    const t = (i + .5) / COUNT;
    const top = w * (.3 + t * .4);
    const bottom = w * (.04 + t * .92);
    return top + (bottom - top) * (y / h);
  };

  const pluck = (i: number, force: number, at = .35 + Math.random() * .3) => {
    const s = strings.current[i];
    if (!s) return;
    s.amp = Math.max(-26, Math.min(26, s.amp + force));
    s.at = at;
    s.glow = 1;
    const { h } = geometry.current;
    const y = h * at;
    for (let k = 0; k < 5; k++) motes.current.push({
      x: xAt(i, y), y, vx: (Math.random() - .5) * 1.2, vy: -.4 - Math.random() * 1.4, life: 1, size: 1 + Math.random() * 2.2,
    });
  };

  useImperativeHandle(ref, () => ({
    pluck: () => { cursor.current = (cursor.current + 7) % COUNT; pluck(cursor.current, 14 * (Math.random() > .5 ? 1 : -1)); },
    strum: () => strings.current.forEach((_, i) => window.setTimeout(() => pluck(i, i % 2 ? 16 : -16, .5), i * 38)),
  }));

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    if (!ctx) return;
    reduced.current = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let frame = 0;
    let last: { x: number; y: number } | null = null;

    const resize = () => {
      const box = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = box.width * dpr; el.height = box.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      geometry.current = { w: box.width, h: box.height };
    };
    resize();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    observer?.observe(el);

    const host = el.parentElement!;
    const move = (event: PointerEvent) => {
      const box = el.getBoundingClientRect();
      const p = { x: event.clientX - box.left, y: event.clientY - box.top };
      if (last) {
        const speed = Math.min(24, Math.hypot(p.x - last.x, p.y - last.y) * .9);
        for (let i = 0; i < COUNT; i++) {
          const a = xAt(i, last.y) - last.x, b = xAt(i, p.y) - p.x;
          if (a * b < 0) pluck(i, Math.sign(p.x - last.x) * Math.max(6, speed), Math.max(.08, Math.min(.92, p.y / geometry.current.h)));
        }
      }
      last = p;
    };
    const leave = () => { last = null; };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerleave', leave);

    // Petit accord d'accueil.
    const hello = window.setTimeout(() => strings.current.forEach((_, i) => window.setTimeout(() => pluck(i, i % 2 ? 10 : -10, .55), i * 45)), 700);

    let time = 0;
    const draw = () => {
      const { w, h } = geometry.current;
      time += 1;
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      strings.current.forEach((s, i) => {
        // Oscillateur amorti : vibre puis s'apaise.
        s.vel += -s.amp * .32; s.vel *= .955; s.amp += s.vel;
        s.glow *= .965;
        const idle = reduced.current ? 0 : Math.sin(time * .02 + i * .7) * .6;
        ctx.beginPath();
        const steps = 28;
        for (let k = 0; k <= steps; k++) {
          const v = k / steps;
          const y = v * h;
          // Forme pincée : maximale au point d'attaque, nulle aux extrémités.
          const shape = v < s.at ? v / s.at : (1 - v) / (1 - s.at);
          const x = xAt(i, y) + (s.amp * shape) + idle * Math.sin(v * Math.PI);
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = COLORS[s.hue];
        ctx.globalAlpha = .28 + s.glow * .6;
        ctx.lineWidth = i % 3 === 1 ? 1.6 : 1.1;
        ctx.stroke();
        if (s.glow > .05) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = s.glow * .55;
          ctx.lineWidth = 6;
          ctx.strokeStyle = 'rgba(243,212,136,.5)';
          ctx.stroke();
        }
      });
      // Poussière d'or.
      ctx.globalCompositeOperation = 'lighter';
      motes.current = motes.current.filter(m => (m.life -= .012) > 0);
      for (const m of motes.current) {
        m.x += m.vx; m.y += m.vy; m.vy -= .006;
        ctx.globalAlpha = m.life * .9;
        ctx.fillStyle = '#f6dc98';
        ctx.beginPath(); ctx.arc(m.x, m.y, m.size * m.life, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame); window.clearTimeout(hello); observer?.disconnect();
      host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave);
    };
  }, []);

  return <canvas ref={canvas} className="bml-kora" aria-hidden="true" />;
});

KoraStrings.displayName = 'KoraStrings';
export default KoraStrings;
