import { heroBackFootAnchor } from './heroBacks';
import { useLayoutEffect, useState, type CSSProperties, type RefObject } from 'react';
import { inkSwampFootAnchor, inkSwampPlatformPoints, landingOffset } from './inkSwampScene';

/** 僅第五關橫向：s1英雄改用各自靜態背面實腳錨；黑蟲保留四格腳錨；其餘保留舊proxy。不改大小/身份。 */
export function useInkSwampLanding({ enabled, sectionRef, fieldRef, heroRef, monsterRef, heroKey, floor, renderKey }: {
  enabled: boolean;
  sectionRef: RefObject<HTMLElement | null>;
  fieldRef: RefObject<HTMLDivElement | null>;
  heroRef: RefObject<HTMLDivElement | null>;
  monsterRef: RefObject<HTMLDivElement | null>;
  heroKey: string;
  floor: number;
  renderKey: number;
}) {
  const [positions, setPositions] = useState<{ hero: CSSProperties; monster: CSSProperties } | null>(null);
  useLayoutEffect(() => {
    if (!enabled) return;
    const section = sectionRef.current, field = fieldRef.current;
    const hero = heroRef.current, monster = monsterRef.current;
    if (!section || !field || !hero || !monster) return;
    const heroSprite = hero.querySelector<HTMLElement>('.spirit-avatar');
    const monsterSprite = monster.querySelector<HTMLElement>('.monster-art > .game-img');
    const heroProxy = heroBackFootAnchor(heroKey) ?? inkSwampFootAnchor(heroKey), monsterProxy = inkSwampFootAnchor(`monster:1:${floor}`);
    if (!heroSprite || !monsterSprite || !heroProxy || !monsterProxy) return;
    const update = () => {
      const s = section.getBoundingClientRect(), f = field.getBoundingClientRect();
      if (s.width <= 0 || s.height <= 0) return;
      const points = inkSwampPlatformPoints(s.width, s.height);
      const h = landingOffset(points.hero, s, f, hero.getBoundingClientRect(), heroSprite.getBoundingClientRect(), heroProxy);
      const m = landingOffset(points.monster, s, f, monster.getBoundingClientRect(), monsterSprite.getBoundingClientRect(), monsterProxy);
      setPositions({ hero: { ...h, right: 'auto', bottom: 'auto' }, monster: { ...m, right: 'auto', bottom: 'auto' } });
    };
    update();
    const observer = new ResizeObserver(update);
    [section, field, hero, monster, heroSprite, monsterSprite].forEach((el) => observer.observe(el));
    window.addEventListener('resize', update);
    return () => { observer.disconnect(); window.removeEventListener('resize', update); };
  }, [enabled, sectionRef, fieldRef, heroRef, monsterRef, heroKey, floor, renderKey]);
  return enabled ? positions : null;
}
