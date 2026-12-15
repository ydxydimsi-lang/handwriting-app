import { useEffect, useLayoutEffect, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { GameImage } from './GameImage';
import { SpriteSheet } from './SpriteSheet';
import { fxArtKey, fxFlightFor, fxImpactFor, fxHurtFor, fxHurtOverlaySheet, FX_SHEET } from './gameAssets';
import { measureFlightAnchors, type FlightAnchor } from './hitFxAim';

/** flightTravelMs 之後先 mount（flight → impact）；prefers-reduced-motion → 即時 */
export function DelayedMount({ delayMs, children }: { delayMs: number; children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || delayMs <= 0) {
      setOn(true);
      return;
    }
    const t = window.setTimeout(() => setOn(true), delayMs);
    return () => window.clearTimeout(t);
  }, [delayMs]);
  return on ? <>{children}</> : null;
}

export function HitFxLayer({
  effectId,
  fieldRef,
  spiritRef,
  monsterRef,
  motion,
  tier,
}: {
  effectId: string;
  fieldRef: RefObject<HTMLDivElement | null>;
  spiritRef: RefObject<HTMLDivElement | null>;
  monsterRef: RefObject<HTMLDivElement | null>;
  motion: boolean;
  tier: 'good' | 'okay';
}) {
  const [anchor, setAnchor] = useState<FlightAnchor | null>(null);
  useLayoutEffect(() => {
    const apply = () => {
      const next = measureFlightAnchors(fieldRef.current, spiritRef.current, monsterRef.current);
      if (next) setAnchor(next);
    };
    apply();
    const raf = window.requestAnimationFrame(() => {
      apply();
      window.requestAnimationFrame(apply);
    });
    return () => window.cancelAnimationFrame(raf);
  }, [fieldRef, spiritRef, monsterRef]);

  return (
    <div className="arena-fx-clip" aria-hidden data-hit-tier={tier}>
      {motion ? <FlightBolt effectId={effectId} anchor={anchor} /> : null}
      <DelayedMount delayMs={motion ? FX_SHEET.flightTravelMs : 0}>
        {anchor ? (
          <span
            className={`fx-impact${motion ? '' : ' is-reduced'}${tier === 'okay' ? ' is-okay' : ' is-good'}`}
            style={{ left: anchor.impactX, top: anchor.impactY }}
          >
            <HitBurst effectId={effectId} motion={motion} />
          </span>
        ) : null}
      </DelayedMount>
      {motion ? <span className="fx-arena-flash" /> : null}
    </div>
  );
}

/** 飛行彈道：彈頭（圖右端）由角色前方（手／胸口前）飛到怪獸身體；拖尾跟飛行方向 */
export function FlightBolt({ effectId, anchor }: { effectId: string; anchor: FlightAnchor | null }) {
  const sheet = fxFlightFor(effectId);
  const peakId = effectId && effectId !== 'normal' ? effectId : 'normal';
  const fallback = <GameImage artKey={fxArtKey(peakId)} size={FX_SHEET.flightSize.h} alt="飛行" still />;
  const style: CSSProperties | undefined = anchor
    ? ({
        left: anchor.startX,
        top: anchor.startY,
        ['--fx-dx' as string]: `${anchor.dx}px`,
        ['--fx-dy' as string]: `${anchor.dy}px`,
        ['--fx-angle' as string]: `${anchor.angleRad}rad`,
        visibility: 'visible',
      } as CSSProperties)
    : ({ visibility: 'hidden' } as CSSProperties);

  return (
    <span className="fx-flight" style={style} aria-hidden data-fx-anchored={anchor ? '1' : '0'}>
      <span className="fx-flight-body">
        <span className="fx-muzzle" aria-hidden />
        {sheet ? (
          <SpriteSheet src={sheet.url} frames={sheet.frames} frameMs={sheet.frameMs} size={sheet.w} height={sheet.h} alt="" className="fx-flight-sheet" once fallback={fallback} />
        ) : (
          fallback
        )}
        <span className="fx-flight-trail" aria-hidden>
          {Array.from({ length: 12 }, (_, i) => (
            <span key={i} className={`fx-trail-dot t${i}`} style={{ ['--ti' as string]: i }} />
          ))}
        </span>
      </span>
    </span>
  );
}

/** 撞擊：shop FX → fx-<id>-sheet；normal → 墨水濾；更密短命粒子／火花（唔留殘影） */
export function HitBurst({ effectId, motion = true }: { effectId: string; motion?: boolean }) {
  const sheet = fxImpactFor(effectId);
  const size = FX_SHEET.impactSize;
  const particles = motion ? (
    <span className="fx-hit-particles" aria-hidden>
      {Array.from({ length: 24 }, (_, i) => (
        <span key={`d${i}`} className={`fx-hit-dot d${i % 24}`} />
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <span key={`s${i}`} className={`fx-hit-spark s${i}`} />
      ))}
      <span className="fx-hit-ring r0" />
      <span className="fx-hit-ring r1" />
    </span>
  ) : null;
  if (!sheet) {
    // normal：大粒高對比墨水濾（CSS）；唔用 fx-hit（美術主路徑）
    return (
      <span className="fx-hit-wrap" aria-hidden>
        <span className="fx-ink-wash" />
        {particles}
      </span>
    );
  }
  const fallback = <GameImage artKey={fxArtKey(effectId)} size={size} alt="撞擊" still />;
  return (
    <span className="fx-hit-wrap" aria-hidden>
      <SpriteSheet src={sheet.url} frames={sheet.frames} frameMs={sheet.frameMs} size={size} alt="撞擊" className="fx-hit-burst" once fallback={fallback} />
      {particles}
    </span>
  );
}

/** 怪獸受擊：優先 hurt-<id>-sheet，否則 fx-hurt-overlay-sheet */
export function MonsterHurt({ levelIdx, floor, size }: { levelIdx: number; floor: number; size: number }) {
  const hurt = fxHurtFor(levelIdx, floor);
  if (hurt) {
    const fallback = <GameImage artKey={`hurt:${hurt.monsterId}`} size={size} alt="" still />;
    return (
      <span className="fx-monster-hurt" aria-hidden>
        <SpriteSheet src={hurt.url} frames={hurt.frames} frameMs={hurt.frameMs} size={size} alt="" className="fx-hurt-monster-sheet" once fallback={fallback} />
      </span>
    );
  }
  const overlay = fxHurtOverlaySheet();
  if (!overlay) return null;
  return (
    <span className="fx-monster-hurt overlay" aria-hidden>
      <SpriteSheet src={overlay.url} frames={overlay.frames} frameMs={overlay.frameMs} size={size} alt="" className="fx-hurt-overlay-sheet" once fallback={<span />} />
    </span>
  );
}
