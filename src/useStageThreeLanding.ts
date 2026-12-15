import { heroBackFootAnchor } from './heroBacks';
import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import heroProxies from './data/inkSwampFootProxies.json';
import monsterProxies from './data/stageOneFootProxies.json';
import { landingOffset } from './inkSwampScene';
import { fitStageThreeActorSize, stageThreeProjection } from './stageThreeScene';
import { stageOneHeroSize } from './stageOneScene';

/** L3 幽靈古堡（stageIdx 5）：企點 (470,1001)/(1083,527) 跟 L1；角色高度跟泡泡洞窟進階。怪種（小鬼）腳 proxy 沿用 L1 slime proxy（同 L2）。 */
export function useStageThreeLanding({
  enabled,
  sectionRef,
  fieldRef,
  heroRef,
  monsterRef,
  heroKey,
  floor,
  renderKey,
}: {
  enabled: boolean;
  sectionRef: RefObject<HTMLElement | null>;
  fieldRef: RefObject<HTMLDivElement | null>;
  heroRef: RefObject<HTMLDivElement | null>;
  monsterRef: RefObject<HTMLDivElement | null>;
  heroKey: string;
  floor: number;
  renderKey: number;
}) {
  const [projection, setProjection] = useState(() =>
    stageThreeProjection(
      typeof window === 'undefined' ? 1024 : window.innerWidth,
      typeof window === 'undefined' ? 768 : window.innerHeight,
    ),
  );
  const [positions, setPositions] = useState<{ hero: CSSProperties; monster: CSSProperties } | null>(null);

  useLayoutEffect(() => {
    if (!enabled) return;
    const section = sectionRef.current;
    const field = fieldRef.current;
    const hero = heroRef.current;
    const monster = monsterRef.current;
    if (!section || !field || !hero || !monster) return;
    const heroSprite = hero.querySelector<HTMLElement>('.spirit-avatar');
    const monsterSprite = monster.querySelector<HTMLElement>('.monster-art > .game-img');
    if (!heroSprite || !monsterSprite) return;
    const hData = heroProxies as Record<string, { x: number; y: number }>;
    const mData = monsterProxies as Record<string, { x: number; y: number }>;
    const hProxy = heroBackFootAnchor(heroKey) ?? hData[heroKey];
    const mProxy = mData[`monster:0:${floor}`] ?? { x: 0.5, y: 1 };
    const update = () => {
      const s = section.getBoundingClientRect();
      const f = field.getBoundingClientRect();
      if (s.width <= 0 || s.height <= 0) return;
      const p = stageThreeProjection(s.width, s.height);
      setProjection((prev) =>
        prev.width === p.width && prev.scale === p.scale && prev.offsetX === p.offsetX && prev.offsetY === p.offsetY
          ? prev
          : p,
      );
      if (!p.fits || !hProxy || !mProxy) {
        setPositions(null);
        return;
      }
      const h = landingOffset(p.hero, s, f, hero.getBoundingClientRect(), heroSprite.getBoundingClientRect(), hProxy);
      const m = landingOffset(
        p.monster,
        s,
        f,
        monster.getBoundingClientRect(),
        monsterSprite.getBoundingClientRect(),
        mProxy,
      );
      setPositions({ hero: { ...h, right: 'auto', bottom: 'auto' }, monster: { ...m, right: 'auto', bottom: 'auto' } });
    };
    update();
    const observer = new ResizeObserver(update);
    [section, field, hero, monster, heroSprite, monsterSprite].forEach((el) => observer.observe(el));
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, [enabled, sectionRef, fieldRef, heroRef, monsterRef, heroKey, floor, renderKey]);

  const hProxy = (heroProxies as Record<string, { x: number; y: number }>)[heroKey] ?? { x: 0.5, y: 1 };
  const mProxy = (monsterProxies as Record<string, { x: number; y: number }>)[`monster:0:${floor}`] ?? { x: 0.5, y: 1 };
  const heroBase = stageOneHeroSize(projection.scale, floor);
  const monsterBase = floor === 3 ? 248 : 200;
  return {
    projection,
    heroSize: fitStageThreeActorSize(heroBase, projection.hero, hProxy, projection.width),
    monsterSize: fitStageThreeActorSize(monsterBase, projection.monster, mProxy, projection.width),
    positions: enabled && projection.fits ? positions : null,
    enabled: enabled && projection.fits,
  };
}
