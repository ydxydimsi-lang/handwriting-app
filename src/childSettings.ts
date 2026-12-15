// ==========================================
// 每個小朋友嘅設定 (難度 + OT 檢查開關) — 只可以由大人喺 src/adult/ 設定頁改
// ------------------------------------------
// localStorage key：`hw-child-settings:<childId>`
//   { difficulty, heartsMax, demoSize, gridSize, enabledChecks?, updatedAt, updatedByRole }
// 唔放入 SaveData (唔郁 SAVE_VERSION)。enabledChecks 只記大人「撳過」嘅開關；冇記低嘅用
// otChecks.ts 嘅預設 (所以將來改預設會自動生效)。
// childId：第一次開 app 產生 (crypto.randomUUID → getRandomValues → Math.random 後備)，
// 存喺 `hw-child-id`；而家只有一個預設小朋友。
// 儲存經 ChildSettingsAdapter：而家係 localStorage，將來雲端同步 (child_settings) 實作同一個介面。
// 小朋友畫面 (.tsx) 唔准直接讀難度字眼；App 經 loadActiveAssistance() 攞描紅／筆順旗標傳落 Practice；判斷經 childJudge.ts 用，難度永遠唔會顯示畀小朋友睇。
// ==========================================
import { OT_CHECK_IDS, assistanceForDifficulty, resolveCheckConfig, type Difficulty, type OtCheckConfig, type OtCheckId } from './otChecks';
import { PLAYER_HEARTS_DEFAULT, type PlayerHeartsMax } from './levels';
import { clampHeartsMax } from './playerHearts';
import { browserStore, type KeyValueStore } from './saveData';
import { clampDisplaySize, DEFAULT_DISPLAY_SIZE, type DisplaySize } from './displaySize';

export const CHILD_ID_KEY = 'hw-child-id';
export const CHILD_SETTINGS_PREFIX = 'hw-child-settings:';
export const childSettingsKey = (childId: string): string => `${CHILD_SETTINGS_PREFIX}${childId}`;

/** 邊類人改過 (本機大人閘冇分身份 = 'adult'；雲端落機可以係 therapist / teacher / parent) */
export type SettingsRole = 'system' | 'adult' | 'therapist' | 'teacher' | 'parent';
const ROLES: readonly SettingsRole[] = ['system', 'adult', 'therapist', 'teacher', 'parent'];

export interface ChildSettings {
  difficulty: Difficulty;
  /** 玩家愛心上限：3（預設）或 5（較年幼／多試機會）；大人／OT 設定 */
  heartsMax: PlayerHeartsMax;
  /** 示範／目標字大小（細／中／大）；預設中；唔跟年齡自動切 */
  demoSize: DisplaySize;
  /** 書寫米字格大小（細／中／大）；預設中；唔改評分門檻 */
  gridSize: DisplaySize;
  /**
   * Phase1 OT：戰鬥視覺特效（輕 shake／白閃／粒子）。
   * 預設 true＝開（強度永遠「輕」）；false＝「特效關」殺開關。
   * 另仍尊重 prefers-reduced-motion。
   */
  visualFxEnabled: boolean;
  /** 大人改過嘅檢查開關 (部分)；冇 = 全部用預設 */
  enabledChecks?: Partial<OtCheckConfig>;
  /** ISO 時間；從未改過 = null */
  updatedAt: string | null;
  updatedByRole: SettingsRole;
}

export const DEFAULT_CHILD_SETTINGS: Readonly<ChildSettings> = Object.freeze({ difficulty: 'normal', heartsMax: PLAYER_HEARTS_DEFAULT, demoSize: DEFAULT_DISPLAY_SIZE, gridSize: DEFAULT_DISPLAY_SIZE, visualFxEnabled: true, updatedAt: null, updatedByRole: 'system' });

/** 儲存介面：本機 localStorage 實作；將來雲端同步實作同一套 (可以 async 包一層) */
export interface ChildSettingsAdapter {
  /** 冇 / 讀唔到 = null */
  read(childId: string): ChildSettings | null;
  /** 成功 = true */
  write(childId: string, settings: ChildSettings): boolean;
}

// ---------- childId ----------
export interface RandomSource {
  randomUUID?: () => string;
  /** 填滿 a (原地) */
  getRandomValues?: (a: Uint8Array<ArrayBuffer>) => void;
}

function defaultRandomSource(): RandomSource | undefined {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (!c) return undefined;
  return {
    randomUUID: typeof c.randomUUID === 'function' ? () => c.randomUUID() : undefined,
    getRandomValues: typeof c.getRandomValues === 'function' ? (a) => void c.getRandomValues(a) : undefined,
  };
}

/** UUID v4：randomUUID (只限 HTTPS / localhost) → getRandomValues → Math.random */
export function generateUuid(src: RandomSource | undefined = defaultRandomSource()): string {
  try {
    if (src?.randomUUID) return src.randomUUID();
  } catch {
    /* 非安全環境：試下一個 */
  }
  const b = new Uint8Array(new ArrayBuffer(16));
  let filled = false;
  try {
    if (src?.getRandomValues) {
      src.getRandomValues(b);
      filled = true;
    }
  } catch {
    /* 退回 Math.random */
  }
  if (!filled) for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** 預設小朋友嘅 id：有就用，冇就產生並記低 */
export function getOrCreateChildId(store: KeyValueStore = browserStore(), src?: RandomSource): string {
  try {
    const existing = store.getItem(CHILD_ID_KEY);
    if (existing && existing.trim()) return existing;
  } catch {
    /* 讀唔到：當冇 */
  }
  const id = generateUuid(src ?? defaultRandomSource());
  try {
    store.setItem(CHILD_ID_KEY, id);
  } catch {
    /* 寫唔到 (私隱模式)：今次照用 */
  }
  return id;
}

// ---------- 整理 / 讀寫 ----------
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 任何 (可能壞咗嘅) 資料 → 合法設定；唔明嘅欄位用預設 */
export function sanitizeChildSettings(raw: unknown): ChildSettings {
  if (!isObj(raw)) return { ...DEFAULT_CHILD_SETTINGS };
  const difficulty: Difficulty = raw.difficulty === 'hard' ? 'hard' : 'normal';
  const out: ChildSettings = {
    difficulty,
    heartsMax: clampHeartsMax(raw.heartsMax),
    demoSize: clampDisplaySize(raw.demoSize),
    gridSize: clampDisplaySize(raw.gridSize),
    // 缺欄／舊存檔 → 預設開（輕 juice）；只有明確 false 先當特效關
    visualFxEnabled: raw.visualFxEnabled === false ? false : true,
    updatedAt: typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt)) ? raw.updatedAt : null,
    updatedByRole: ROLES.includes(raw.updatedByRole as SettingsRole) ? (raw.updatedByRole as SettingsRole) : 'system',
  };
  if (isObj(raw.enabledChecks)) {
    const checks: Partial<OtCheckConfig> = {};
    for (const id of OT_CHECK_IDS) if (typeof raw.enabledChecks[id] === 'boolean') checks[id] = raw.enabledChecks[id] as boolean;
    if (Object.keys(checks).length) out.enabledChecks = checks;
  }
  return out;
}

export function localSettingsAdapter(store: KeyValueStore = browserStore()): ChildSettingsAdapter {
  return {
    read(childId) {
      try {
        const s = store.getItem(childSettingsKey(childId));
        return s ? sanitizeChildSettings(JSON.parse(s)) : null;
      } catch {
        return null;
      }
    },
    write(childId, settings) {
      try {
        store.setItem(childSettingsKey(childId), JSON.stringify(sanitizeChildSettings(settings)));
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function loadChildSettings(childId: string, adapter: ChildSettingsAdapter = localSettingsAdapter()): ChildSettings {
  return adapter.read(childId) ?? { ...DEFAULT_CHILD_SETTINGS };
}

/** 有效檢查開關 (預設 + 大人改過) */
export function effectiveChecks(s: ChildSettings): OtCheckConfig {
  return resolveCheckConfig(s.enabledChecks);
}

// ---------- 大人修改 (純函數，回傳新設定) ----------
export function withDifficulty(s: ChildSettings, difficulty: Difficulty, role: SettingsRole, now: Date = new Date()): ChildSettings {
  return { ...s, difficulty, updatedAt: now.toISOString(), updatedByRole: role };
}

export function withHeartsMax(s: ChildSettings, heartsMax: PlayerHeartsMax, role: SettingsRole, now: Date = new Date()): ChildSettings {
  return { ...s, heartsMax: clampHeartsMax(heartsMax), updatedAt: now.toISOString(), updatedByRole: role };
}

export function withDemoSize(s: ChildSettings, demoSize: DisplaySize, role: SettingsRole, now: Date = new Date()): ChildSettings {
  return { ...s, demoSize: clampDisplaySize(demoSize), updatedAt: now.toISOString(), updatedByRole: role };
}

export function withGridSize(s: ChildSettings, gridSize: DisplaySize, role: SettingsRole, now: Date = new Date()): ChildSettings {
  return { ...s, gridSize: clampDisplaySize(gridSize), updatedAt: now.toISOString(), updatedByRole: role };
}

/** Phase1 OT：「特效關」殺開關；enabled=false → 無 shake／白閃／粒子 */
export function withVisualFxEnabled(s: ChildSettings, enabled: boolean, role: SettingsRole, now: Date = new Date()): ChildSettings {
  return { ...s, visualFxEnabled: !!enabled, updatedAt: now.toISOString(), updatedByRole: role };
}

export function withCheck(s: ChildSettings, id: OtCheckId, on: boolean, role: SettingsRole, now: Date = new Date()): ChildSettings {
  return { ...s, enabledChecks: { ...s.enabledChecks, [id]: on }, updatedAt: now.toISOString(), updatedByRole: role };
}

/** 檢查開關全部返回預設 (難度唔變) */
export function withDefaultChecks(s: ChildSettings, role: SettingsRole, now: Date = new Date()): ChildSettings {
  const { enabledChecks: _drop, ...rest } = s;
  void _drop;
  return { ...rest, updatedAt: now.toISOString(), updatedByRole: role };
}

// ---------- 目前小朋友 (單一預設小朋友) ----------
export interface ActiveChildContext {
  store?: KeyValueStore;
  adapter?: ChildSettingsAdapter;
}

export function loadActiveChildSettings(ctx: ActiveChildContext = {}): ChildSettings {
  const store = ctx.store ?? browserStore();
  return loadChildSettings(getOrCreateChildId(store), ctx.adapter ?? localSettingsAdapter(store));
}

export function saveActiveChildSettings(settings: ChildSettings, ctx: ActiveChildContext = {}): boolean {
  const store = ctx.store ?? browserStore();
  return (ctx.adapter ?? localSettingsAdapter(store)).write(getOrCreateChildId(store), settings);
}

/** App 用：由目前小朋友設定計出描紅／筆順示範旗標（畫面唔顯示難度） */
export function loadActiveAssistance(ctx: ActiveChildContext = {}): { showTracingGuide: boolean; showStrokeOrderDemo: boolean } {
  return assistanceForDifficulty(loadActiveChildSettings(ctx).difficulty);
}
