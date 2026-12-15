// ==========================================
// 大人頁：由 WritingRecord.strokes 即時畫 SVG（唔存 PNG）
// 座標 × size/1000；線寬 = inkWidthPx/sizePx × size；圓頭圓角
// 預設只重繪兒童筆跡；詳情頁傳 showRef 顯示淺灰模字；replayKey 觸發筆劃重播
// ==========================================
import { useEffect, useMemo, useState } from 'react';
import type { WritingRecord } from './types';

export interface RenderRecordProps {
  record: WritingRecord;
  /** 畫布邊長 (CSS px) */
  size: number;
  /** 顯示範本字（淡灰）；詳情頁應傳 true */
  showRef?: boolean;
  /** 遞增／改變時由第一筆重播學生筆跡（用點時間軸） */
  replayKey?: number;
  className?: string;
}

/** 大人頁筆跡重繪（預設唔疊模字；詳情頁請顯式 showRef） */
export function RenderRecord({ record, size, showRef = false, replayKey = 0, className }: RenderRecordProps) {
  const { canvas, strokes, char } = record;
  const scale = size / 1000;
  const strokeW = Math.max(1.5, (canvas.inkWidthPx / Math.max(1, canvas.sizePx)) * size);

  const totalMs = useMemo(() => {
    let maxT = 0;
    for (const s of strokes) {
      for (const p of s.points) {
        if (p[2] > maxT) maxT = p[2];
      }
    }
    // 冇時間戳時按筆數估時長，保證仍可重播
    return Math.max(maxT, strokes.length * 280, 400);
  }, [strokes]);

  const [cursorMs, setCursorMs] = useState(totalMs);

  useEffect(() => {
    if (replayKey <= 0) {
      setCursorMs(totalMs);
      return;
    }
    setCursorMs(0);
    let raf = 0;
    const start = performance.now();
    // 稍慢於實時，方便 OT／家長睇清楚
    const playFactor = 1.15;
    const tick = (now: number) => {
      const elapsed = (now - start) / playFactor;
      if (elapsed >= totalMs) {
        setCursorMs(totalMs);
        return;
      }
      setCursorMs(elapsed);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [replayKey, totalMs]);

  const progress = cursorMs / Math.max(1, totalMs);

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`筆跡：${char}`}
      style={{ background: '#fffef8', border: '1px solid #e2e8f0', borderRadius: 8 }}
    >
      {/* 米字格淡線 */}
      {canvas.grid !== 'blank' && (
        <g stroke="#e8c4c4" strokeWidth={1.2} fill="none">
          <line x1={size / 2} y1={0} x2={size / 2} y2={size} strokeDasharray="4 4" />
          <line x1={0} y1={size / 2} x2={size} y2={size / 2} strokeDasharray="4 4" />
          {canvas.grid === 'mi' && (
            <>
              <line x1={0} y1={0} x2={size} y2={size} strokeDasharray="4 4" />
              <line x1={size} y1={0} x2={0} y2={size} strokeDasharray="4 4" />
            </>
          )}
        </g>
      )}
      {showRef && !char.startsWith('shape:') && (
        <text
          x={size / 2}
          y={size / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={size * 0.72}
          fill="#94a3b8"
          opacity={0.42}
          style={{ fontFamily: '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif' }}
        >
          {char}
        </text>
      )}
      {strokes.map((s, i) => {
        const pts = s.points;
        if (pts.length === 0) return null;

        // 無時間戳：按筆序均分進度
        const hasTime = pts.some((p) => p[2] > 0) || pts.length > 1;
        let visiblePts = pts;
        if (progress < 1) {
          if (hasTime && pts[pts.length - 1][2] > 0) {
            const cutoff = cursorMs;
            if (pts[0][2] > cutoff) return null;
            visiblePts = pts.filter((p) => p[2] <= cutoff);
            if (visiblePts.length === 0) return null;
          } else {
            const per = 1 / Math.max(1, strokes.length);
            const startP = i * per;
            const endP = (i + 1) * per;
            if (progress < startP) return null;
            if (progress < endP) {
              const local = (progress - startP) / per;
              const n = Math.max(1, Math.ceil(local * pts.length));
              visiblePts = pts.slice(0, n);
            }
          }
        }

        const first = visiblePts[0];
        const last = visiblePts[visiblePts.length - 1];
        const showMarkers = progress >= 1 || visiblePts.length > 0;

        if (visiblePts.length === 1) {
          return (
            <g key={i}>
              <circle cx={first[0] * scale} cy={first[1] * scale} r={strokeW / 2} fill="#1e293b" />
              {showMarkers && (
                <circle cx={first[0] * scale} cy={first[1] * scale} r={3.5} fill="#2563eb" />
              )}
            </g>
          );
        }
        const joined = visiblePts.map(([x, y]) => `${x * scale},${y * scale}`).join(' ');
        return (
          <g key={i}>
            <polyline
              points={joined}
              fill="none"
              stroke="#1e293b"
              strokeWidth={strokeW}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {showMarkers && (
              <>
                <circle cx={first[0] * scale} cy={first[1] * scale} r={3.5} fill="#2563eb" />
                <circle cx={last[0] * scale} cy={last[1] * scale} r={3.5} fill="#dc2626" />
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
