import type { ReactNode, Ref } from 'react';

/** 道場戰鬥框：左武士、中捲軸、右怪物。沿用現有 16-bit 樣式類別，不替換精靈圖。 */
export function BattleFrame({
  className,
  stageRef,
  hero,
  scroll,
  monster,
  fx,
  children,
}: {
  className?: string;
  stageRef?: Ref<HTMLDivElement>;
  hero?: ReactNode;
  scroll?: ReactNode;
  monster?: ReactNode;
  fx?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div ref={stageRef} className={className}>
      {hero}
      {scroll}
      {monster}
      {fx}
      {children}
    </div>
  );
}
