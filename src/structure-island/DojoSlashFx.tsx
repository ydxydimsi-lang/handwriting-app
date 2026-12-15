import { useEffect, useRef } from 'react';
import { dojoAssets, type SplitAxis } from './assets';

export type SlashFxEvent =
  | { kind: 'trail'; points: { x: number; y: number }[] }
  | { kind: 'hit'; axis: SplitAxis | 'cross'; x: number; y: number; persistent?: boolean; span?: number }
  | { kind: 'miss'; points: { x: number; y: number }[] }
  | { kind: 'clearPersistent' };

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  r: number;
  streak: boolean;
};

type Blade = {
  axis: SplitAxis | 'cross';
  x: number;
  y: number;
  span: number;
  life: number;
  max: number;
};

function drawBlade(ctx: CanvasRenderingContext2D, blade: Blade, alpha: number) {
  const axes: Array<'vertical' | 'horizontal'> =
    blade.axis === 'cross' ? ['vertical', 'horizontal'] : [blade.axis === 'horizontal' ? 'horizontal' : 'vertical'];
  const len = blade.span * 1.2;
  const thick = Math.max(34, blade.span * 0.18);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const axis of axes) {
    ctx.save();
    ctx.translate(blade.x, blade.y);
    if (axis === 'horizontal') ctx.rotate(Math.PI / 2);
    const g = ctx.createLinearGradient(-thick, 0, thick, 0);
    g.addColorStop(0, 'rgba(255, 170, 40, 0)');
    g.addColorStop(0.28, `rgba(255, 186, 48, ${0.45 * alpha})`);
    g.addColorStop(0.46, `rgba(120, 236, 255, ${0.85 * alpha})`);
    g.addColorStop(0.5, `rgba(255, 255, 255, ${alpha})`);
    g.addColorStop(0.54, `rgba(120, 236, 255, ${0.85 * alpha})`);
    g.addColorStop(0.72, `rgba(255, 186, 48, ${0.45 * alpha})`);
    g.addColorStop(1, 'rgba(255, 170, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -len / 2);
    ctx.quadraticCurveTo(thick * 0.85, -len * 0.18, thick * 0.22, 0);
    ctx.quadraticCurveTo(thick * 0.85, len * 0.18, 0, len / 2);
    ctx.quadraticCurveTo(-thick * 0.85, len * 0.18, -thick * 0.22, 0);
    ctx.quadraticCurveTo(-thick * 0.85, -len * 0.18, 0, -len / 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
    ctx.lineWidth = Math.max(5, thick * 0.14);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -len / 2);
    ctx.lineTo(0, len / 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * 頂層刀光 canvas（z-index 35）。座標為元件內 CSS px。
 */
export function DojoSlashFx({
  width,
  height,
  event,
  eventKey,
}: {
  width: number;
  height: number;
  event: SlashFxEvent | null;
  eventKey: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trailRef = useRef<{ x: number; y: number; t: number }[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const flashRef = useRef<Blade | null>(null);
  const persistRef = useRef<{ img: HTMLImageElement; x: number; y: number; w: number; h: number; phase: number } | null>(null);
  const imgs = useRef<Record<string, HTMLImageElement>>({});

  useEffect(() => {
    for (const [k, src] of Object.entries({
      v: dojoAssets.fxV,
      h: dojoAssets.fxH,
      cross: dojoAssets.fxCross,
      spark: dojoAssets.fxSpark,
    })) {
      const img = new Image();
      img.src = src;
      imgs.current[k] = img;
    }
  }, []);

  useEffect(() => {
    if (!event) return;
    if (event.kind === 'trail') {
      const now = performance.now();
      trailRef.current = event.points.map((p) => ({ ...p, t: now }));
    } else if (event.kind === 'miss') {
      const now = performance.now();
      trailRef.current = event.points.map((p) => ({ ...p, t: now }));
      const last = event.points[event.points.length - 1];
      if (last) {
        for (let i = 0; i < 10; i++) {
          particlesRef.current.push({
            x: last.x,
            y: last.y,
            vx: (Math.random() - 0.5) * 5,
            vy: (Math.random() - 0.5) * 5,
            life: 280,
            max: 280,
            color: 'rgba(255,120,90,0.9)',
            r: 3,
            streak: false,
          });
        }
      }
    } else if (event.kind === 'hit') {
      const key = event.axis === 'vertical' ? 'v' : event.axis === 'horizontal' ? 'h' : 'cross';
      const img = imgs.current[key]!;
      const span = event.span && event.span > 0 ? event.span : Math.min(width, height) * 0.62;
      const slashW = Math.max(28, span * 0.2);
      const long = span * 1.15;
      let w = slashW;
      let h = long;
      if (event.axis === 'horizontal') {
        w = long;
        h = slashW;
      } else if (event.axis === 'cross') {
        w = span * 0.72;
        h = span * 0.72;
      }
      flashRef.current = { axis: event.axis, x: event.x, y: event.y, span, life: 560, max: 560 };
      if (event.persistent) {
        persistRef.current = { img, x: event.x, y: event.y, w, h, phase: 0 };
      }
      const vertical = event.axis !== 'horizontal';
      for (let i = 0; i < 42; i++) {
        const along = (Math.random() - 0.5) * span;
        const side = (Math.random() < 0.5 ? -1 : 1) * (2.2 + Math.random() * 7);
        const px = event.x + (vertical ? side * 0.15 : along);
        const py = event.y + (vertical ? along : side * 0.15);
        particlesRef.current.push({
          x: px,
          y: py,
          vx: vertical ? side : (Math.random() - 0.5) * 2,
          vy: vertical ? (Math.random() - 0.5) * 2 : side,
          life: 420 + Math.random() * 180,
          max: 560,
          color: i % 3 === 0 ? '#fff6c8' : i % 3 === 1 ? '#7ef0ff' : '#ffd24a',
          r: 2.5 + Math.random() * 3.5,
          streak: true,
        });
      }
    } else if (event.kind === 'clearPersistent') {
      persistRef.current = null;
    }
  }, [event, eventKey, width, height]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const tick = (now: number) => {
      const dt = Math.min(40, now - last);
      last = now;
      ctx.clearRect(0, 0, width, height);

      // trail
      const trail = trailRef.current.filter((p) => now - p.t < 200);
      trailRef.current = trail;
      if (trail.length > 1) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.shadowColor = '#ffe27a';
        ctx.shadowBlur = 16;
        ctx.lineWidth = 16;
        ctx.strokeStyle = 'rgba(255, 196, 64, 0.55)';
        ctx.beginPath();
        ctx.moveTo(trail[0]!.x, trail[0]!.y);
        for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i]!.x, trail[i]!.y);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.lineWidth = 7;
        ctx.strokeStyle = '#7ef6ff';
        ctx.stroke();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ffffff';
        ctx.stroke();
        const tip = trail[trail.length - 1]!;
        if (now - tip.t < 180) {
          ctx.fillStyle = '#fff6c2';
          ctx.beginPath();
          ctx.arc(tip.x, tip.y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // persistent breathing slash
      const pers = persistRef.current;
      if (pers?.img?.complete) {
        pers.phase += dt;
        const op = 0.82 + Math.sin(pers.phase / 220) * 0.12;
        ctx.globalAlpha = op;
        ctx.drawImage(pers.img, pers.x - pers.w / 2, pers.y - pers.h / 2, pers.w, pers.h);
        ctx.globalAlpha = 1;
      }

      // flash hit：白芯金邊刀光，沿縫貫穿個字
      const flash = flashRef.current;
      if (flash) {
        flash.life -= dt;
        if (flash.life <= 0) flashRef.current = null;
        else {
          const t = flash.life / flash.max;
          drawBlade(ctx, flash, t);
          const ring = (1 - t) * flash.span * 0.55;
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = `rgba(255, 236, 170, ${t * 0.85})`;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(flash.x, flash.y, Math.max(8, ring), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        }
      }

      // particles
      particlesRef.current = particlesRef.current.filter((p) => {
        p.life -= dt;
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985;
        p.vy *= 0.985;
        if (p.life <= 0) return false;
        const a = Math.max(0, p.life / p.max);
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.strokeStyle = p.color;
        if (p.streak) {
          ctx.lineWidth = p.r;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 3.2, p.y - p.vy * 3.2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        return true;
      });

      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [width, height]);

  return (
    <canvas
      ref={canvasRef}
      className="structure-dojo-fx-canvas"
      width={Math.max(1, Math.floor(width))}
      height={Math.max(1, Math.floor(height))}
      aria-hidden="true"
    />
  );
}
