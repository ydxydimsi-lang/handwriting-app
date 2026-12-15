// ==========================================
// 怪獸生命顯示（只影響畫面）
// filled = min(max, ceil(hp / DAMAGE.okay))
// max 由該場 maxHp 推出：ceil(60/45)=2、ceil(90/45)=2、ceil(180/45)=4
// 唔寫死 max=2；唔用每心 15 血。唔改 DAMAGE／玩家扣心規則。
// ==========================================
import { DAMAGE } from './levels';

export interface MonsterHeartCounts {
  max: number;
  filled: number;
}

/** 由該場最大血量推出可顯示心數（小怪 60→2、普通首領 90→2、課堂加長 180→4） */
export function monsterHeartMax(maxHp: number): number {
  if (maxHp <= 0) return 0;
  return Math.ceil(maxHp / DAMAGE.okay);
}

export function monsterHeartCounts(hp: number, maxHp: number): MonsterHeartCounts {
  const max = monsterHeartMax(maxHp);
  if (hp <= 0) return { max, filled: 0 };
  const filled = Math.min(max, Math.ceil(hp / DAMAGE.okay));
  return { max, filled };
}
