import { forwardRef, useLayoutEffect, useRef, type PointerEventHandler, type ReactNode, type Ref } from 'react';

export type NormPoint = { normX: number; normY: number };

function clamp01(n: number): number {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

/** 物件 contain 之後真正畫出來的範圍，相對容器左上角，單位是 CSS px。 */
export function fittedContainRect(
  boxW: number,
  boxH: number,
  imageW: number,
  imageH: number,
): { x: number; y: number; w: number; h: number } {
  const iw = imageW > 0 ? imageW : 1;
  const ih = imageH > 0 ? imageH : 1;
  const scale = Math.min(boxW / iw, boxH / ih);
  const w = iw * scale;
  const h = ih * scale;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2, w, h };
}

/**
 * 觸控轉成 0–1。canvas 內部分辨率乘了 devicePixelRatio，
 * 先乘回 backing store，再除以 backing 寬高，結果同 CSS 像素比例一致。
 */
export function clientToNorm(
  clientX: number,
  clientY: number,
  rect: DOMRect,
  canvas?: HTMLCanvasElement | null,
): NormPoint {
  const dpr = window.devicePixelRatio || 1;
  const backingW = canvas && canvas.width > 0 ? canvas.width : rect.width * dpr;
  const backingH = canvas && canvas.height > 0 ? canvas.height : rect.height * dpr;
  const px = (clientX - rect.left) * (backingW / Math.max(rect.width, 1));
  const py = (clientY - rect.top) * (backingH / Math.max(rect.height, 1));
  return { normX: clamp01(px / backingW), normY: clamp01(py / backingH) };
}

function assignRef<T>(ref: Ref<T> | undefined, node: T | null) {
  if (!ref) return;
  if (typeof ref === 'function') ref(node);
  else ref.current = node;
}

export const CanvasStage = forwardRef<HTMLDivElement, {
  className?: string;
  aspectRatio?: string;
  ariaLabel?: string;
  points?: NormPoint[];
  onPointerDown?: PointerEventHandler<HTMLDivElement>;
  onPointerMove?: PointerEventHandler<HTMLDivElement>;
  onPointerUp?: PointerEventHandler<HTMLDivElement>;
  onPointerCancel?: PointerEventHandler<HTMLDivElement>;
  children?: ReactNode;
}>(function CanvasStage({
  className,
  aspectRatio = '1 / 1',
  ariaLabel,
  points = [],
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  children,
}, ref) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;
    const paint = () => {
      const rect = host.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);
      if (points.length < 2) return;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#fff6d8';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(points[0]!.normX * rect.width, points[0]!.normY * rect.height);
      for (const pt of points.slice(1)) ctx.lineTo(pt.normX * rect.width, pt.normY * rect.height);
      ctx.stroke();
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(host);
    return () => observer.disconnect();
  }, [points]);

  return (
    <div
      ref={(node) => {
        hostRef.current = node;
        assignRef(ref, node);
      }}
      className={className}
      aria-label={ariaLabel}
      style={{ position: 'relative', aspectRatio }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      {children}
      <canvas
        ref={canvasRef}
        className="canvas-stage-overlay"
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 4 }}
      />
    </div>
  );
});
