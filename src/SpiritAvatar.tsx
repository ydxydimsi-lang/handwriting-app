import { useEffect, useLayoutEffect, useState, type CSSProperties } from 'react';
import { GameImage } from './GameImage';
import { SpriteAnimator } from './SpriteAnimator';
import { attackFor, decoArtKey, idleFor, spiritArtKey } from './gameAssets';
import { placeDecoration, type ResolvedPlacement } from './decorAnchors';
import { findDecoration, stageName, type DecorationInfo, type EvolutionStage, type SaveData, type SpiritId } from './progression';
import { getCachedSheetImage, warmSheetImage } from './sheetImageCache';

interface Props {
  id: SpiritId;
  /** 顯示階段 (用 displayStage(save, id)) */
  stage: EvolutionStage;
  size: number;
  /** 有就顯示已戴上嘅裝飾 */
  equipped?: SaveData['equipped'];
  /** 直接指定要戴嘅裝飾 id (比較圖用)；有就唔理 equipped */
  decorations?: string[];
  /** true = 唔播待機動畫 */
  still?: boolean;
  className?: string;
  /** 僅明確批准場景的獨立角色圖；未傳時所有原有動畫/形態不變。 */
  sceneImage?: { src: string; height: number };
  /**
   * 對戰成功出手：播一階攻擊 sheet one-shot（canvas SpriteAnimator），完咗返 idle／sceneImage。
   * 唔鏡反；攻擊 sheet 係望右側身 pose，短暫蓋過背面場景圖。
   */
  attacking?: boolean;
  /** Bump to force replay from frame 0 while attacking stays true. */
  attackPlayKey?: number;
  /** Fires when the attack one-shot finishes (or reduced-motion hold ends). */
  onAttackComplete?: () => void;
}

/** 主角精靈 (按畫面顯示階段) + 裝飾 (位置見 decorAnchors.ts)；裝飾跟住待機動畫上下郁 */
export function SpiritAvatar({
  id,
  stage,
  size,
  equipped,
  decorations,
  still = false,
  className = '',
  sceneImage,
  attacking = false,
  attackPlayKey = 0,
  onAttackComplete,
}: Props) {
  const [failedSceneSrc, setFailedSceneSrc] = useState<string | null>(null);
  const [attackSheetReady, setAttackSheetReady] = useState(() => {
    const atk = !still ? attackFor(id, stage) : null;
    return Boolean(atk?.url && getCachedSheetImage(atk.url));
  });
  const [attackFramePainted, setAttackFramePainted] = useState(false);
  const attack = !still ? attackFor(id, stage) : null;
  // 有解碼好嘅攻擊 sheet 先切 canvas，否則保留 scene／idle（避免台面空）
  const canPlayAttack = Boolean(attacking && attack && attackSheetReady);
  const showAttack = canPlayAttack;
  const sheetCached = Boolean(attack?.url && getCachedSheetImage(attack.url));
  // Cached sheet → SpriteAnimator paints frame 0 in useLayoutEffect before first paint;
  // skip sitting underlay so L3 cannot keep showing scene otter over the standing pose.
  const showAttackUnderlay = showAttack && !attackFramePainted && !sheetCached;

  const ids = decorations ?? (equipped ? [equipped.head, equipped.face, equipped.neck].filter((x): x is string => !!x) : []);
  const order = { neck: 0, face: 1, head: 2 } as const;
  const placed = ids
    .map((d) => findDecoration(d))
    .filter((d) => d !== undefined)
    .sort((x, y) => order[x.slot] - order[y.slot])
    .map((d) => ({ d, p: placeDecoration(id, stage, d.id) }))
    .filter((x): x is { d: DecorationInfo; p: ResolvedPlacement } => x.p !== null);

  const idle = still || sceneImage || showAttack ? null : idleFor(spiritArtKey(id, stage));
  const bobStyle = idle
    ? ({
        ...Object.fromEntries(idle.bob.map((b, i) => [`--b${i}`, `${b}%`])),
        animationDuration: `${idle.frames * idle.frameMs}ms`,
      } as CSSProperties)
    : undefined;

  // Warm + decode attack sheet on mount so PARTNER_ATTACK never mounts an empty canvas.
  useEffect(() => {
    if (!attack?.url) {
      setAttackSheetReady(false);
      return;
    }
    if (getCachedSheetImage(attack.url)) {
      setAttackSheetReady(true);
      return;
    }
    let cancelled = false;
    warmSheetImage(attack.url).then(
      () => {
        if (!cancelled) setAttackSheetReady(true);
      },
      () => {
        if (!cancelled) setAttackSheetReady(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [attack?.url]);

  // Only clear when leaving attack — never reset after SpriteAnimator already painted
  // frame 0 (prior useEffect([attackPlayKey, attacking]) race re-showed sitting underlay).
  useLayoutEffect(() => {
    if (!attacking) setAttackFramePainted(false);
  }, [attacking]);

  useEffect(() => {
    // No sheet at all → complete so phase machine can continue.
    if (attacking && !attack) {
      onAttackComplete?.();
      return;
    }
    // Sheet still warming: keep scene underlay; if decode hangs, don't softlock the dungeon.
    if (attacking && attack && !attackSheetReady) {
      const t = window.setTimeout(() => onAttackComplete?.(), 1200);
      return () => window.clearTimeout(t);
    }
  }, [attacking, attack, attackSheetReady, onAttackComplete, attackPlayKey]);

  const layer = (which: 'front' | 'behind') => {
    const list = placed.filter((x) => x.p.layer === which);
    if (!list.length) return null;
    return (
      <span className={`deco-layer ${which} ${idle ? 'bob' : ''}`} style={bobStyle}>
        {list.map(({ d, p }) => {
          const w = Math.max(8, Math.round(size * p.width));
          return (
            <span
              key={d.id}
              className={`deco deco-${d.id}`}
              data-anchor={p.anchor}
              style={{
                left: `${p.x}%`,
                top: `${p.y}%`,
                width: w,
                height: w,
                transform: `translate(-${p.pivotX}%, -${p.pivotY}%) rotate(${p.rotate}deg)${p.scaleX !== 1 ? ` scaleX(${p.scaleX})` : ''}`,
                transformOrigin: `${p.pivotX}% ${p.pivotY}%`,
              }}
            >
              <GameImage artKey={decoArtKey(d.id)} size={w} alt={d.name} still />
            </span>
          );
        })}
      </span>
    );
  };
  const facing = showAttack ? 'right' : sceneImage ? 'back' : 'original';
  const bodyHeight = showAttack ? size : sceneImage?.height ?? size;
  const staticOrIdle = sceneImage ? (
    <img
      className="game-img scene-hero"
      src={sceneImage.src}
      width={size}
      height={sceneImage.height}
      alt={stageName(id, stage)}
      draggable={false}
      style={{ visibility: failedSceneSrc === sceneImage.src ? 'hidden' : undefined }}
      onError={() => setFailedSceneSrc(sceneImage.src)}
    />
  ) : (
    <GameImage artKey={spiritArtKey(id, stage)} size={size} alt={stageName(id, stage)} still={still} />
  );

  return (
    <span
      data-hero-id={id}
      data-hero-stage={stage}
      data-hero-facing={facing}
      data-hero-attack={showAttack ? '1' : '0'}
      className={`spirit-avatar stage-${stage} ${showAttack ? 'is-attacking' : ''} ${className}`}
      style={{ width: size, height: bodyHeight, background: 'transparent', backgroundColor: 'transparent', boxShadow: 'none' }}
    >
      {layer('behind')}
      {showAttack && attack ? (
        <span className="spirit-attack-wrap" style={{ position: 'relative', display: 'block', width: size, height: size }}>
          {showAttackUnderlay ? (
            <span
              aria-hidden="true"
              className="spirit-attack-underlay"
              style={{ position: 'absolute', left: 0, bottom: 0, width: size, height: sceneImage?.height ?? size, pointerEvents: 'none', zIndex: 0 }}
            >
              {staticOrIdle}
            </span>
          ) : null}
          <SpriteAnimator
            key={`atk-${attackPlayKey}`}
            src={attack.url}
            frames={attack.frames}
            frameMs={attack.frameMs}
            width={size}
            height={size}
            alt={`${stageName(id, stage)} 攻擊`}
            className="game-img attack-sheet"
            once
            playKey={attackPlayKey}
            onComplete={onAttackComplete}
            onFirstFrame={() => setAttackFramePainted(true)}
          />
        </span>
      ) : (
        staticOrIdle
      )}
      {layer('front')}
    </span>
  );
}
