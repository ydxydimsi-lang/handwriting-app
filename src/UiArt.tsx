import { useEffect, useState, type CSSProperties } from 'react';
import { WoodChromeButton } from './WoodChromeButton';
import { GameImage } from './GameImage';
import { SpriteSheet } from './SpriteSheet';
import { UI_ART, finalArtUrl, hasFinalArt, orientArtKey } from './gameAssets';
import {
  canUseFullscreen,
  isFullscreenActive,
  subscribeFullscreenChange,
  toggleFullscreen,
} from './fullscreen';

/** 金幣 icon (final 圖 → 冇就 🪙) */
export function CoinIcon({ size = 22 }: { size?: number }) {
  return (
    <span className="ui-icon coin-icon">
      <GameImage artKey="ui:coin" size={size} alt="金幣" still />
    </span>
  );
}

/** 轉動中嘅金幣 (6 格 × 100ms)；reduced motion → 第 1 格；冇圖 → 靜態金幣 */
export function CoinSpin({ size = 28 }: { size?: number }) {
  const src = finalArtUrl('ui:coin-spin');
  if (!src) return <CoinIcon size={size} />;
  return (
    <span className="ui-icon coin-spin">
      <SpriteSheet src={src} frames={UI_ART.coinSpin.frames} frameMs={UI_ART.coinSpin.frameMs} size={size} alt="金幣" fallback={<CoinIcon size={size} />} />
    </span>
  );
}

/** 進化進度星星 icon */
export function XpIcon({ size = 20 }: { size?: number }) {
  return (
    <span className="ui-icon xp-icon">
      <GameImage artKey="ui:xp-icon" size={size} alt="" still />
    </span>
  );
}

/** final 圖嘅 9-slice 進度條；冇 final 圖就 null (用返 CSS 版) */
export function PixelBar({ pct, label }: { pct: number; label?: string }) {
  const frame = finalArtUrl('ui:xp-bar-frame');
  const fill = finalArtUrl('ui:xp-bar-fill');
  if (!hasFinalArt() || !frame || !fill) return null;
  const p = Math.max(0, Math.min(1, pct));
  const style = { '--bar-frame': `url("${frame}")`, '--bar-fill': `url("${fill}")` } as CSSProperties;
  return (
    <span className="pixel-bar" style={style} aria-label={label}>
      {p > 0 && <span className="pixel-fill" style={{ width: `calc(${p} * (100% + var(--fill-extra, 4px)))` }} />}
    </span>
  );
}

/** 橫直切換掣顯示尺寸：native 28 @2x；工具列可用細啲 */
export const ORIENT_BTN_SIZE = 56;
export const ORIENT_BTN_TOOLBAR_SIZE = 44;

/**
 * 平板戰鬥橫直切換（手機唔顯示）。
 * *-pressed 圖係常駐狀態指示（跟 activeLayout），唔係 pointer-down 閃一下。
 * 放置：戰鬥 chrome 右上、金幣左側。
 */
export function OrientToggleButton({
  layout,
  onToggle,
  size = ORIENT_BTN_SIZE,
}: {
  layout: 'portrait' | 'landscape';
  onToggle: () => void;
  size?: number;
}) {
  const kind = `${layout}-pressed` as const;
  return (
    <button
      type="button"
      className="orient-toggle is-pressed"
      aria-label={layout === 'portrait' ? '轉橫向' : '轉直向'}
      title={layout === 'portrait' ? '轉橫向：戰鬥左／寫字右' : '轉直向：戰鬥上／寫字下'}
      onClick={onToggle}
    >
      <GameImage artKey={orientArtKey(kind)} size={size} alt="" still />
    </button>
  );
}

/** 網頁全螢幕掣：Fullscreen API（documentElement）；繁中 aria */
export function FullscreenToggleButton() {
  const [active, setActive] = useState(false);
  const [supported, setSupported] = useState(false);

  useEffect(() => {
    setSupported(canUseFullscreen());
    setActive(isFullscreenActive());
    return subscribeFullscreenChange(() => setActive(isFullscreenActive()));
  }, []);

  if (!supported) return null;

  return (
    <WoodChromeButton
      face={active ? 'fullscreen-exit' : 'fullscreen-enter'}
      className={`fullscreen-toggle${active ? ' is-active' : ''}`}
      label={active ? '退出全螢幕' : '進入全螢幕'}
      pressed={active}
      onClick={() => {
        void toggleFullscreen(document.documentElement);
      }}
    />
  );
}
