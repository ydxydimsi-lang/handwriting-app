import { useState } from 'react';
import { SpriteSheet } from './SpriteSheet';
import { artEmoji, artSources, idleFor } from './gameAssets';

interface Props {
  artKey: string;
  size: number;
  alt: string;
  className?: string;
  /** true = 唔播待機動畫 (細 icon 用) */
  still?: boolean;
}

/** 由 gameAssets 清單攞圖；有 final 待機動畫就播 (失敗退返靜態圖)；載入失敗就試下一個來源，最後用 emoji。
 * Idle sheet 未 decode 前 SpriteSheet 會先畫靜態圖，避免下一層／Boss 入場岩石空白。 */
export function GameImage({ artKey, size, alt, className = '', still = false }: Props) {
  const idle = still ? null : idleFor(artKey);
  const staticImg = <StaticImage artKey={artKey} size={size} alt={alt} className={className} />;
  if (!idle) return staticImg;
  return (
    <SpriteSheet
      src={idle.url}
      frames={idle.frames}
      frameMs={idle.frameMs}
      size={size}
      padRatio={idle.pad / idle.size}
      alt={alt}
      className={`game-img idle ${className}`}
      fallback={staticImg}
    />
  );
}

function StaticImage({ artKey, size, alt, className }: Required<Omit<Props, 'still'>>) {
  const sources = artSources(artKey);
  const [failed, setFailed] = useState<{ key: string; n: number }>({ key: artKey, n: 0 });
  const n = failed.key === artKey ? failed.n : 0;
  const src = sources[n];
  if (!src) {
    return (
      <span className={`game-img emoji ${className}`} role="img" aria-label={alt} style={{ fontSize: size * 0.8, width: size, height: size }}>
        {artEmoji(artKey)}
      </span>
    );
  }
  return (
    <img
      className={`game-img ${className}`}
      src={src}
      alt={alt}
      width={size}
      height={size}
      draggable={false}
      style={{ background: 'transparent', backgroundColor: 'transparent', imageRendering: 'auto', boxShadow: 'none' }}
      onError={() => setFailed({ key: artKey, n: n + 1 })}
    />
  );
}
