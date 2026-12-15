// ==========================================
// 首領要多寫幾次先打倒（只對今次地下城有效）
// 規格：/workspace/game-design/clinic-longer-boss.md（2026-11-13 已定稿）
// ------------------------------------------
// 已作廢：hw-ot-child-flags 持久旗標、playContext therapy／home 當成課堂、
// 只限治療師、以及「連小朋友都可以揀」。
// 唯一入口 bossForPlay(run)：只有今次明確揀較難、而且 pickedByRole 係獲准大人，
// 先回 { hearts: 4, hp: 180 }，否則永遠 { hearts: 2, hp: 90 }。
// 狀態只放記憶體；唔寫入 ChildSettings、遊戲存檔、localStorage。
// 進行中首領戰唔半途改血量。打完、返回選關、登出、重整就清 run。
// 上雲後呢項仍然只係今次地下城狀態，唔好做成小朋友檔案裡嘅持久設定。
// ==========================================
import type { AdultRole } from './shell/localSession';

/** 已停用嘅舊本機鍵前綴。唔好再寫；讀到亦唔可以令首領變 180。 */
export const OT_CHILD_FLAGS_PREFIX = 'hw-ot-child-flags:';
export const otChildFlagsKey = (childId: string): string => `${OT_CHILD_FLAGS_PREFIX}${childId}`;

export const BOSS_TAKES_MORE_WRITES_LABEL = '首領要多寫幾次先打倒';

/** 大人可見提示（書面；小朋友畫面唔出現呢個選擇，故可用完整提示） */
export const BOSS_TAKES_MORE_WRITES_HINT =
  '較適合已經寫得穩、唔易攰、生命唔易扣完的小朋友；短課、年幼、需要較多支援／OPRS 初期建議維持關閉。';

export const DEFAULT_BOSS_OPTION_LABEL = '預設';

export const DEFAULT_BOSS_HP = 90;
export const DEFAULT_BOSS_HEARTS = 2;
export const CLINIC_BOSS_HP = 180;
export const CLINIC_BOSS_HEARTS = 4;

/** admin 只限本機測試殼 */
export type LongerBossPickerRole = 'ot' | 'teacher' | 'parent' | 'admin';

export interface CurrentDungeonRun {
  childId: string;
  /** 只可以係獲准大人入城前明確揀過先係 true；缺省／未揀／唔清 = false */
  bossTakesMoreWrites: boolean;
  /** 邊個大人揀；冇或者唔係獲准角色 → 計首領時當普通 */
  pickedByRole: LongerBossPickerRole | null;
  startedAt: string;
}

export type BossForPlay = { hearts: 2 | 4; hp: 90 | 180 };

export function isLongerBossPickerRole(v: unknown): v is LongerBossPickerRole {
  return v === 'ot' || v === 'teacher' || v === 'parent' || v === 'admin';
}

/** 只有獲准大人（治療師／老師／家長；測試殼 admin）可以睇同揀。小朋友永遠 false。 */
export function canSeeOrSetLongerBossPick(adultRole: AdultRole | null | undefined): boolean {
  return isLongerBossPickerRole(adultRole);
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

export function sanitizeDungeonRun(raw: unknown): CurrentDungeonRun | null {
  if (!isObj(raw)) return null;
  const childId = typeof raw.childId === 'string' ? raw.childId : '';
  const startedAt = typeof raw.startedAt === 'string' ? raw.startedAt : '';
  return {
    childId,
    bossTakesMoreWrites: raw.bossTakesMoreWrites === true,
    pickedByRole: isLongerBossPickerRole(raw.pickedByRole) ? raw.pickedByRole : null,
    startedAt,
  };
}

/** 計首領血量同心數嘅唯一入口。戰鬥只可以問呢個函數（或使用其回傳值）。 */
export function bossForPlay(run: CurrentDungeonRun | null | undefined): BossForPlay {
  const safe = run ? sanitizeDungeonRun(run) : null;
  if (safe?.bossTakesMoreWrites !== true) return { hearts: DEFAULT_BOSS_HEARTS, hp: DEFAULT_BOSS_HP };
  if (!isLongerBossPickerRole(safe.pickedByRole)) return { hearts: DEFAULT_BOSS_HEARTS, hp: DEFAULT_BOSS_HP };
  return { hearts: CLINIC_BOSS_HEARTS, hp: CLINIC_BOSS_HP };
}

/** 記憶體今次地下城；重整／離開模組即無。 */
let currentRun: CurrentDungeonRun | null = null;

export function getCurrentDungeonRun(): CurrentDungeonRun | null {
  return currentRun ? { ...currentRun } : null;
}

export function clearCurrentDungeonRun(): void {
  currentRun = null;
}

export function startDungeonRun(raw: CurrentDungeonRun): CurrentDungeonRun {
  const safe = sanitizeDungeonRun(raw) ?? {
    childId: '',
    bossTakesMoreWrites: false,
    pickedByRole: null,
    startedAt: new Date().toISOString(),
  };
  currentRun = safe;
  return { ...safe };
}

/** 由入關選擇建立今次 run。非獲准角色一律唔開較難。 */
export function startDungeonRunFromPick(opts: {
  childId: string;
  adultRole: AdultRole | null | undefined;
  bossTakesMoreWrites: boolean;
  now?: Date;
}): CurrentDungeonRun {
  const allowed = canSeeOrSetLongerBossPick(opts.adultRole);
  return startDungeonRun({
    childId: opts.childId,
    bossTakesMoreWrites: allowed && opts.bossTakesMoreWrites === true,
    pickedByRole: allowed ? (opts.adultRole as LongerBossPickerRole) : null,
    startedAt: (opts.now ?? new Date()).toISOString(),
  });
}
