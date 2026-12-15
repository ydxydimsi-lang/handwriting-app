import { heroBackFootAnchor } from './heroBacks';
import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import heroProxies from './data/inkSwampFootProxies.json';
import monsterProxies from './data/stageOneFootProxies.json';
import { landingOffset } from './inkSwampScene';
import { fitStageOneActorSize, stageOneHeroSize, stageOneProjection, usesStageOneSlime } from './stageOneScene';

/** 第一關局部腳錨。s1英雄用各自背面實腳錨，其餘進化/怪種使用原sprite及proxy，不改身份或進度。
 * 水獺v1i腳y288是美術錨；其他proxy仍需真正遊戲截圖審位。 */
export function useStageOneLanding({ enabled, sectionRef, fieldRef, heroRef, monsterRef, heroKey, floor, renderKey }: {
  enabled: boolean; sectionRef: RefObject<HTMLElement | null>; fieldRef: RefObject<HTMLDivElement | null>;
  heroRef: RefObject<HTMLDivElement | null>; monsterRef: RefObject<HTMLDivElement | null>;
  heroKey: string; floor: number; renderKey: number;
}) {
  const [projection, setProjection] = useState(() => stageOneProjection(
    typeof window === 'undefined' ? 1024 : window.innerWidth, typeof window === 'undefined' ? 768 : window.innerHeight));
  const [positions, setPositions] = useState<{ hero: CSSProperties; monster: CSSProperties } | null>(null);
  useLayoutEffect(() => {
    if (!enabled) return;
    const section = sectionRef.current, field = fieldRef.current, hero = heroRef.current, monster = monsterRef.current;
    if (!section || !field || !hero || !monster) return;
    const heroSprite = hero.querySelector<HTMLElement>('.spirit-avatar');
    const monsterSprite = monster.querySelector<HTMLElement>('.monster-art > .game-img');
    if (!heroSprite || !monsterSprite) return;
    const hData = heroProxies as Record<string, { x: number; y: number }>;
    const mData = monsterProxies as Record<string, { x: number; y: number }>;
    const hProxy = heroBackFootAnchor(heroKey) ?? hData[heroKey];
    const mProxy = usesStageOneSlime(floor) ? { x: .5, y: 169 / 173 } : mData[`monster:0:${floor}`];
    const update = () => {
      const s = section.getBoundingClientRect(), f = field.getBoundingClientRect();
      if (s.width <= 0 || s.height <= 0) return;
      const p = stageOneProjection(s.width, s.height);
      setProjection(prev => prev.width === p.width && prev.scale === p.scale && prev.offsetX === p.offsetX && prev.offsetY === p.offsetY ? prev : p);
      if (!p.fits || !hProxy || !mProxy) { setPositions(null); return; }
      const h = landingOffset(p.hero, s, f, hero.getBoundingClientRect(), heroSprite.getBoundingClientRect(), hProxy);
      const m = landingOffset(p.monster, s, f, monster.getBoundingClientRect(), monsterSprite.getBoundingClientRect(), mProxy);
      setPositions({ hero: { ...h, right: 'auto', bottom: 'auto' }, monster: { ...m, right: 'auto', bottom: 'auto' } });
    };
    update();
    const observer = new ResizeObserver(update);
    [section, field, hero, monster, heroSprite, monsterSprite].forEach(el => observer.observe(el));
    window.addEventListener('resize', update);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); };
  }, [enabled, sectionRef, fieldRef, heroRef, monsterRef, heroKey, floor, renderKey]);
  const hProxy = (heroProxies as Record<string, { x: number; y: number }>)[heroKey] ?? { x: .5, y: 1 };
  const mProxy = (monsterProxies as Record<string, { x: number; y: number }>)[`monster:0:${floor}`] ?? { x: .5, y: 1 };
  return { projection,
    heroSize: fitStageOneActorSize(stageOneHeroSize(projection.scale, floor), projection.hero, hProxy, projection.width),
    monsterSize: fitStageOneActorSize(floor === 3 ? 248 : 200, projection.monster, mProxy, projection.width),
    positions: enabled && projection.fits ? positions : null, enabled: enabled && projection.fits };
}
