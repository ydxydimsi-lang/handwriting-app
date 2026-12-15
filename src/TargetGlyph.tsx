import { useEffect, useState } from 'react';
import { CUSTOM_GUIDES } from './shapes';
import { strokeToSvgPath } from './strokeSmooth';
import { loadCharJson, type CharJson } from './strokeData';

interface TargetGlyphProps {
  target: string;
  size: number;
  color?: string;
}

/**
 * 顯示目標字 / 圖形（大字範本、圖卡）。
 * 中文字優先用同評分／筆順示範一致嘅 Make Me a Hanzi（經 HK 覆蓋）stroke SVG，
 * 避免系統楷／黑／宋體同 median 外形唔同而「照住寫都唔過」（例如「七」）。
 * 自訂圖形用 shapes.ts；未載入完暫用 .glyph 楷體字體作後備。
 */
export function TargetGlyph({ target, size, color = '#1E293B' }: TargetGlyphProps) {
  const custom = CUSTOM_GUIDES[target];
  const [charJson, setCharJson] = useState<CharJson | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (custom) return;
    let cancelled = false;
    setCharJson(null);
    setFailed(false);
    loadCharJson(target).then(
      (json) => {
        if (!cancelled) setCharJson(json);
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [target, custom]);

  if (custom) {
    return (
      <svg
        className="glyph-svg"
        width={size}
        height={size}
        viewBox="0 0 100 100"
        role="img"
        aria-label="目標圖形"
      >
        {custom.strokes.map((s, i) => (
          <path
            key={i}
            d={strokeToSvgPath(s, 100, true)}
            fill="none"
            stroke={color}
            strokeWidth={7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </svg>
    );
  }

  if (charJson && charJson.strokes.length > 0) {
    // MMAH / AnimCJK：y 向上；同 hanzi-writer 一樣 flip 後顯示
    return (
      <svg
        className="glyph-svg"
        width={size}
        height={size}
        viewBox="0 0 1024 1024"
        role="img"
        aria-label={target}
      >
        <g transform="translate(0, 900) scale(1, -1)">
          {charJson.strokes.map((d, i) => (
            <path key={i} d={d} fill={color} />
          ))}
        </g>
      </svg>
    );
  }

  // 載入中／失敗：楷體字體後備（同 HandwritingBoard 後備一致）
  return (
    <span
      className={`glyph${failed ? ' glyph-fallback' : ''}`}
      style={{ fontSize: size * 0.86, width: size, height: size, color }}
      aria-label={target}
    >
      {target}
    </span>
  );
}
