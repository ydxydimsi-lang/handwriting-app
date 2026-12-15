import { useEffect, useLayoutEffect, useRef } from 'react';
import {
  SLASH_FRAME_MS,
  SPRITE_FRAMES,
  SPRITE_SHEETS,
  STATIC_SAMURAI,
} from './assets';
import { extractSpriteFrames, type SpriteFrame } from './spriteFrames';
import type { SpiritId } from '../progression';

type Mode = 'idle' | 'slash';

/** 待機可見高度；畫布預留揮刀時劍向上／向側伸出嘅空間 */
export const SPIRIT_VISIBLE_H = 560;
const PAD_TOP = 170;
const PAD_SIDE = 210;

export function SamuraiSlashSprite({
  spiritId,
  mode,
  slashKey,
  onSlashFrame3,
  onSlashComplete,
}: {
  spiritId: SpiritId;
  mode: Mode;
  slashKey: number;
  width?: number;
  onSlashFrame3?: () => void;
  onSlashComplete?: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const framesRef = useRef<SpriteFrame[] | null>(null);
  const modeRef = useRef<Mode>(mode);
  modeRef.current = mode;
  const onF3 = useRef(onSlashFrame3);
  onF3.current = onSlashFrame3;
  const onDone = useRef(onSlashComplete);
  onDone.current = onSlashComplete;

  const cssW = PAD_SIDE * 2 + 300;
  const cssH = PAD_TOP + SPIRIT_VISIBLE_H;

  useEffect(() => {
    let alive = true;
    framesRef.current = null;
    const img = new Image();
    img.decoding = 'async';
    img.src = SPRITE_SHEETS[spiritId];
    img.onload = () => {
      if (!alive) return;
      try {
        framesRef.current = extractSpriteFrames(img, SPRITE_FRAMES);
      } catch {
        framesRef.current = null;
      }
    };
    img.onerror = () => {
      const fb = new Image();
      fb.src = STATIC_SAMURAI[spiritId];
      fb.onload = () => {
        if (!alive) return;
        framesRef.current = extractSpriteFrames(fb, 1);
      };
    };
    return () => {
      alive = false;
    };
  }, [spiritId]);

  useLayoutEffect(() => {
    let raf = 0;
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let slashElapsed = 0;
    let last = performance.now();
    let f3Fired = false;
    let slashActive = mode === 'slash';

    const draw = (frame: number) => {
      const frames = framesRef.current;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!frames || !frames.length) return;
      const idle = frames[0]!;
      const f = frames[Math.min(frames.length - 1, Math.max(0, frame))]!;
      // 比例以待機格為準，揮刀全程同一比例，腳底中心固定
      const scale = SPIRIT_VISIBLE_H / idle.bounds.h;
      const anchorX = canvas.width / 2;
      const anchorY = canvas.height;
      const dw = f.bounds.w * scale;
      const dh = f.bounds.h * scale;
      const dx = anchorX - f.footX * scale;
      const dy = anchorY - (f.footY + 1) * scale;
      ctx.drawImage(f.canvas, dx, dy, dw, dh);
    };

    const tick = (now: number) => {
      if (cancelled) return;
      const dt = Math.min(40, now - last);
      last = now;
      if (!framesRef.current) {
        raf = requestAnimationFrame(tick);
        return;
      }

      if (modeRef.current === 'slash' || slashActive) {
        if (modeRef.current === 'slash' && !slashActive) {
          slashActive = true;
          slashElapsed = 0;
          f3Fired = false;
        }
        slashElapsed += dt;
        let acc = 0;
        let f = 1;
        for (let i = 0; i < SLASH_FRAME_MS.length; i++) {
          acc += SLASH_FRAME_MS[i]!;
          if (slashElapsed < acc) {
            f = i + 1;
            break;
          }
          f = i + 1;
        }
        const total = SLASH_FRAME_MS.reduce((a, b) => a + b, 0);
        if (slashElapsed >= total) {
          slashActive = false;
          draw(0);
          onDone.current?.();
        } else {
          const slashFrame = Math.min(SPRITE_FRAMES - 1, f);
          if (!f3Fired && slashFrame >= 3) {
            f3Fired = true;
            onF3.current?.();
          }
          draw(slashFrame);
        }
      } else {
        // 待機唔做呼吸縮放，避免可見高度浮動
        draw(0);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [spiritId, slashKey, mode]);

  return (
    <canvas
      ref={canvasRef}
      className="structure-dojo-samurai-canvas"
      width={cssW}
      height={cssH}
      data-foot-x={cssW / 2}
      aria-label="武士精靈"
      style={{ width: cssW, height: cssH, imageRendering: 'pixelated' }}
    />
  );
}
