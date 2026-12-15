import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { getCachedSheetImage, warmSheetImage } from './sheetImageCache';

interface Props {
  src: string;
  frames: number;
  frameMs: number;
  /** 顯示框闊 (px)；冇 height 就當正方形 */
  size: number;
  /** 顯示框高 (px)；飛行彈道等非正方形 sheet 用 */
  height?: number;
  /** sheet 每格比顯示框大幾多 (每邊 pad ÷ 圖框) — 例如 8/208 */
  padRatio?: number;
  alt: string;
  className?: string;
  /** 載入失敗時顯示 (例如靜態圖) */
  fallback: ReactNode;
  /** true = 播一次後隱藏 (攻擊特效 one-shot；唔好永久停最後一格) */
  once?: boolean;
  /** Fires when the animated sheet is ready to paint (image decoded + animation kicked). */
  onReady?: () => void;
}

/**
 * 橫排 sprite sheet 動畫 (CSS steps)。prefers-reduced-motion → 停喺第 1 格 (index.css)。
 * 圖載入失敗 → fallback。once → 播一次後 unmount。
 * 已 decode 快取 → 首 paint 直接播 sheet（唔經一幀空盒／未 decode 靜態圖）。
 */
export function SpriteSheet({ src, frames, frameMs, size, height, padRatio = 0, alt, className = '', fallback, once = false, onReady }: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [onceDone, setOnceDone] = useState(false);
  const [paintReady, setPaintReady] = useState(() => !!getCachedSheetImage(src));
  const imgRef = useRef<HTMLImageElement>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const readySrcRef = useRef<string | null>(getCachedSheetImage(src) ? src : null);

  const kickAnimation = () => {
    const el = imgRef.current;
    if (!el) return;
    el.style.animationName = 'none';
    void el.offsetWidth;
    el.style.animationName = '';
    onReadyRef.current?.();
  };

  // Keep paintReady in sync when src changes; cache hit → ready on this commit.
  useLayoutEffect(() => {
    if (failedSrc === src) return;
    const cached = getCachedSheetImage(src);
    if (cached) {
      readySrcRef.current = src;
      setPaintReady(true);
      kickAnimation();
      return;
    }
    if (readySrcRef.current !== src) {
      setPaintReady(false);
    }
  }, [src, failedSrc]);

  useEffect(() => {
    if (getCachedSheetImage(src)) {
      // Already handled in layout; still ensure warm promise stays hot.
      void warmSheetImage(src);
      return;
    }
    let cancelled = false;
    warmSheetImage(src).then(
      () => {
        if (cancelled) return;
        readySrcRef.current = src;
        setPaintReady(true);
        requestAnimationFrame(() => {
          if (!cancelled) kickAnimation();
        });
      },
      () => {
        if (!cancelled) setFailedSrc(src);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!once) return;
    setOnceDone(false);
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ms = reduced ? Math.min(450, frames * frameMs) : frames * frameMs;
    const t = window.setTimeout(() => setOnceDone(true), ms);
    return () => window.clearTimeout(t);
  }, [once, frames, frameMs, src]);

  if (once && onceDone) return null;
  if (failedSrc === src) return <>{fallback}</>;

  const h = height ?? size;
  const outer = `${(1 + 2 * padRatio) * 100}%`;
  const off = `${-padRatio * 100}%`;
  const showSheet = paintReady || !!getCachedSheetImage(src);
  return (
    <span className={`sprite-sheet ${once ? 'once' : ''} ${className}`} role="img" aria-label={alt} style={{ width: size, height: h, background: 'transparent', backgroundColor: 'transparent', boxShadow: 'none' }}>
      {!showSheet ? (
        <span className="sprite-sheet-fallback" style={{ display: 'block', width: size, height: h }}>
          {fallback}
        </span>
      ) : (
        <span className="sprite-clip" style={{ left: off, top: off, width: outer, height: outer, background: 'transparent', backgroundColor: 'transparent', boxShadow: 'none' }}>
          <img
            ref={imgRef}
            src={src}
            alt=""
            draggable={false}
            style={{ width: `${frames * 100}%`, animationDuration: `${frames * frameMs}ms`, animationTimingFunction: `steps(${frames})`, background: 'transparent', backgroundColor: 'transparent', imageRendering: 'auto', boxShadow: 'none' }}
            onError={() => setFailedSrc(src)}
            onAnimationEnd={() => {
              if (once) setOnceDone(true);
            }}
          />
        </span>
      )}
    </span>
  );
}
