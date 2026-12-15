// 戰鬥 HUD 顯示元件：愛心（CSS／SVG 佔位）同官方名稱牌。唔顯示數字傷害／Lv／EXP。
// 主角：木紅；怪獸：藍綠凝膠；空心：淡米白＋淡描邊。唔換正式素材。
import { useId, type ReactNode } from 'react';

/** 主角：圓潤木紅心 */
const HERO_HEART_PATH =
  'M12 20.6S3.4 14.8 3.4 8.8C3.4 5.9 5.6 3.8 8.3 3.8c1.6 0 3 .8 3.7 2.1.7-1.3 2.1-2.1 3.7-2.1 2.7 0 4.9 2.1 4.9 5 0 6-8.6 11.8-8.6 11.8z';

/** 怪獸：較尖嘅凝膠心形，同主角明顯唔同 */
const MONSTER_HEART_PATH =
  'M12 21.2 2.8 11.1C1.4 9.3 1.6 6.3 3.9 5 5.8 3.9 8.3 4.3 10 6.1L12 8.3l2-2.2c1.7-1.8 4.2-2.2 6.1-1.1 2.3 1.3 2.5 4.3 1.1 6.1L12 21.2z';

export function HudHeart({ variant, filled }: { variant: 'hero' | 'monster'; filled: boolean }) {
  const uid = useId().replace(/:/g, '');
  const d = variant === 'hero' ? HERO_HEART_PATH : MONSTER_HEART_PATH;
  const gradId = `hud-heart-${variant}-${uid}`;
  return (
    <svg
      className={`hud-heart hud-heart-${variant}${filled ? ' is-filled' : ' is-empty'}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {filled ? (
        <defs>
          {variant === 'hero' ? (
            <linearGradient id={gradId} x1="30%" y1="10%" x2="70%" y2="95%">
              <stop offset="0%" stopColor="#d9785c" />
              <stop offset="42%" stopColor="#b44a32" />
              <stop offset="100%" stopColor="#7a2c1e" />
            </linearGradient>
          ) : (
            <radialGradient id={gradId} cx="34%" cy="28%" r="72%">
              <stop offset="0%" stopColor="#8af0de" />
              <stop offset="45%" stopColor="#2bb8a8" />
              <stop offset="100%" stopColor="#0c6f68" />
            </radialGradient>
          )}
        </defs>
      ) : null}
      <path d={d} fill={filled ? `url(#${gradId})` : undefined} />
    </svg>
  );
}

export function BattleNameplate({
  text,
  kind,
  boss = false,
  layoutOnly = false,
}: {
  text: string;
  kind: 'hero' | 'monster';
  boss?: boolean;
  layoutOnly?: boolean;
}) {
  return (
    <div aria-hidden={layoutOnly || undefined} className={`battle-nameplate battle-nameplate-${kind}${boss ? ' is-boss' : ''}${layoutOnly ? ' battle-layout-placeholder' : ''}`}>
      {boss ? <BossCrown /> : null}
      <span className="battle-nameplate-name">{text}</span>
    </div>
  );
}

export function BossCrown(): ReactNode {
  return (
    <svg className="battle-nameplate-crown" viewBox="0 0 24 16" aria-hidden="true" focusable="false">
      <path d="M3 13.5V5l4.2 3.2L12 3.2l4.8 5L21 5v8.5H3z" />
      <rect x="3" y="13" width="18" height="2.4" rx="0.6" />
    </svg>
  );
}
