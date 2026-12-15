import { useLayoutEffect, useRef } from 'react';
import { getCachedSheetImage, warmSheetImage } from './sheetImageCache';

export interface SpriteAnimatorProps {
  src: string;
  frames: number;
  frameMs: number;
  /** Display width (px). */
  width: number;
  /** Display height (px); defaults to width. */
  height?: number;
  alt: string;
  className?: string;
  /** Play once then call onComplete; if false, loop. */
  once?: boolean;
  /** Restart token — bump to replay from frame 0. */
  playKey?: number | string;
  /** Fires after the last frame is shown when once=true (and on reduced-motion short hold). */
  onComplete?: () => void;
  /** Fires after frame 0 is painted (so callers can drop the idle/scene underlay). */
  onFirstFrame?: () => void;
}

/**
 * Canvas sprite-sheet player. Slices with drawImage source rects:
 * frameWidth = naturalWidth / frames. Uses canvas source rects only (never CSS bg position); never mirrors with scaleX.
 * Prefers a shared decoded Image from sheetImageCache so attack swaps are not an empty platform.
 */
export function SpriteAnimator({
  src,
  frames,
  frameMs,
  width,
  height,
  alt,
  className = '',
  once = false,
  playKey = 0,
  onComplete,
  onFirstFrame,
}: SpriteAnimatorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onFirstFrameRef = useRef(onFirstFrame);
  onFirstFrameRef.current = onFirstFrame;
  const h = height ?? width;

  useLayoutEffect(() => {
    let cancelled = false;
    let raf = 0;
    let completeTimer = 0;
    let firstNotified = false;
    frameRef.current = 0;

    const canvas = canvasRef.current;
    if (!canvas || frames <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    const drawFrame = (img: HTMLImageElement, index: number) => {
      const fw = img.naturalWidth / frames;
      const fh = img.naturalHeight;
      const i = Math.max(0, Math.min(frames - 1, index));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, i * fw, 0, fw, fh, 0, 0, canvas.width, canvas.height);
      if (!firstNotified) {
        firstNotified = true;
        onFirstFrameRef.current?.();
      }
    };

    const startPlayback = (img: HTMLImageElement) => {
      if (cancelled) return;
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(h));
      drawFrame(img, 0);

      const reduced =
        typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (reduced) {
        const hold = Math.min(450, frames * frameMs);
        completeTimer = window.setTimeout(() => {
          if (!cancelled) onCompleteRef.current?.();
        }, hold);
        return;
      }

      if (frames === 1) {
        if (once) {
          completeTimer = window.setTimeout(() => {
            if (!cancelled) onCompleteRef.current?.();
          }, frameMs);
        }
        return;
      }

      const started = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const elapsed = now - started;
        const idx = Math.floor(elapsed / frameMs);
        if (once) {
          if (idx >= frames) {
            drawFrame(img, frames - 1);
            onCompleteRef.current?.();
            return;
          }
          frameRef.current = idx;
          drawFrame(img, idx);
          raf = window.requestAnimationFrame(tick);
        } else {
          frameRef.current = idx % frames;
          drawFrame(img, frameRef.current);
          raf = window.requestAnimationFrame(tick);
        }
      };
      raf = window.requestAnimationFrame(tick);
    };

    const cached = getCachedSheetImage(src);
    if (cached) {
      startPlayback(cached);
    } else {
      warmSheetImage(src).then(
        (img) => {
          if (!cancelled) startPlayback(img);
        },
        () => {
          if (!cancelled && once) onCompleteRef.current?.();
        },
      );
    }

    return () => {
      cancelled = true;
      if (raf) window.cancelAnimationFrame(raf);
      if (completeTimer) window.clearTimeout(completeTimer);
    };
  }, [src, frames, frameMs, width, h, once, playKey]);

  return (
    <canvas
      ref={canvasRef}
      className={`sprite-animator ${className}`}
      role="img"
      aria-label={alt}
      width={Math.max(1, Math.round(width))}
      height={Math.max(1, Math.round(h))}
      style={{
        width,
        height: h,
        display: 'block',
        background: 'transparent',
        imageRendering: 'auto',
        position: 'relative',
        zIndex: 2,
      }}
    />
  );
}
