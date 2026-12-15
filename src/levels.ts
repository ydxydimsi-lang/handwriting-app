// ==========================================
// 九個選單節點 / 關卡設定 (字庫來自 characters.ts)
// T1a→T1b→T1c→認識筆劃→T2…T6（t1-subtiers-and-stroke-level-spec.md）
// ==========================================
import {
  T1A_SHAPES,
  T1B_SHAPES,
  T1C_SHAPES,
  STROKE_INTRO_ITEMS,
  LEVEL2_STROKES,
  LEVEL3_CHARS,
  LEVEL4_CHARS,
  LEVEL5_CHARS,
  LEVEL6_CHARS,
} from './characters';

export interface Monster {
  name: string;
  emoji: string;
  maxHp: number;
}

/** 小怪 (每關三隻)；圖片路徑喺 gameAssets.ts（經 artId 對應舊美術） */
export interface Minion {
  name: string;
  emoji: string;
}

export interface LevelInfo {
  id: number;
  /** 內部代號（大人／log；兒童唔見） */
  key: string;
  name: string;
  items: string[];
  /** 評分寬鬆度 (1 = 標準) */
  leniency: number;
  /** 呢關嘅 boss (戴皇冠) */
  monster: Monster;
  /** 三層小怪 (順序打) */
  minions: [Minion, Minion, Minion];
  /**
   * 美術檔案編號（1–6）：對應 public 既有 lN-*／bg-lN。
   * T1a/b/c 共用 1；認識筆劃／筆畫書寫共用 2；其餘對齊舊 L3–L6。
   */
  artId: 1 | 2 | 3 | 4 | 5 | 6;
}

/** 定稿 HP：小怪 60、boss 90；唔跟等級遞增 */
const BOSS_HP = 90;

const BUBBLE_MINIONS: [Minion, Minion, Minion] = [
  { name: '藍泡泡', emoji: '🫧' },
  { name: '蝴蝶結泡泡', emoji: '🎀' },
  { name: '綠水滴', emoji: '💧' },
];
const INK_MINIONS: [Minion, Minion, Minion] = [
  { name: '毛筆蟲仔', emoji: '🖌️' },
  { name: '墨水滴', emoji: '💧' },
  { name: '墨跡卷軸', emoji: '📜' },
];

export const LEVELS: LevelInfo[] = [
  {
    id: 1,
    key: 'T1a',
    name: '形狀基礎',
    items: T1A_SHAPES,
    leniency: 1.15,
    monster: { name: '泡泡史萊姆', emoji: '🫧', maxHp: BOSS_HP },
    minions: BUBBLE_MINIONS,
    artId: 1,
  },
  {
    id: 2,
    key: 'T1b',
    name: '形狀進階',
    items: T1B_SHAPES,
    leniency: 1.15,
    monster: { name: '泡泡史萊姆', emoji: '🫧', maxHp: BOSS_HP },
    minions: BUBBLE_MINIONS,
    artId: 1,
  },
  {
    id: 3,
    key: 'T1c',
    name: '形狀組合',
    items: T1C_SHAPES,
    leniency: 1.15,
    monster: { name: '泡泡史萊姆', emoji: '🫧', maxHp: BOSS_HP },
    minions: BUBBLE_MINIONS,
    artId: 1,
  },
  {
    id: 4,
    key: 'T1s',
    name: '認識筆劃',
    items: STROKE_INTRO_ITEMS,
    leniency: 1.1,
    monster: { name: '墨水蟲蟲', emoji: '🐛', maxHp: BOSS_HP },
    minions: INK_MINIONS,
    artId: 2,
  },
  {
    id: 5,
    key: 'T2',
    name: '筆畫書寫',
    items: LEVEL2_STROKES,
    leniency: 1.1,
    monster: { name: '墨水蟲蟲', emoji: '🐛', maxHp: BOSS_HP },
    minions: INK_MINIONS,
    artId: 2,
  },
  {
    id: 6,
    key: 'T3',
    name: '獨體字',
    items: LEVEL3_CHARS,
    leniency: 1,
    monster: { name: '頑皮小鬼', emoji: '👻', maxHp: BOSS_HP },
    minions: [
      { name: '小白鬼', emoji: '👻' },
      { name: '紫蝙蝠', emoji: '🦇' },
      { name: '南瓜頭', emoji: '🎃' },
    ],
    artId: 3,
  },
  {
    id: 7,
    key: 'T4',
    name: '合體字',
    items: LEVEL4_CHARS,
    leniency: 1,
    monster: { name: '石頭巨人', emoji: '🗿', maxHp: BOSS_HP },
    minions: [
      { name: '小石頭', emoji: '🪨' },
      { name: '青苔龜', emoji: '🐢' },
      { name: '水晶仔', emoji: '💎' },
    ],
    artId: 4,
  },
  {
    id: 8,
    key: 'T5',
    name: '幼小銜接',
    items: LEVEL5_CHARS,
    leniency: 1,
    monster: { name: '火焰飛龍', emoji: '🐉', maxHp: BOSS_HP },
    minions: [
      { name: '小火苗', emoji: '🔥' },
      { name: '火蜥蜴', emoji: '🦎' },
      { name: '火紅雀', emoji: '🐦' },
    ],
    artId: 5,
  },
  {
    id: 9,
    key: 'T6',
    name: '小學字',
    items: LEVEL6_CHARS,
    leniency: 1,
    monster: { name: '魔王大怪獸', emoji: '👾', maxHp: BOSS_HP },
    minions: [
      { name: '小魔角', emoji: '😈' },
      { name: '紫騎士', emoji: '🛡️' },
      { name: '飛天眼', emoji: '👁️' },
    ],
    artId: 6,
  },
];

/**
 * 傷害（定稿：好一擊打死、一般兩擊打死）
 *  - good ≥ max(BOSS_HP, MINION_HP) → 一擊殺
 *  - okay = ceil(BOSS_HP/2) → 任何怪兩擊死；boss 一擊剩一半
 *  - poor 0（唔扣血、唔跳題）
 */
export const DAMAGE = { good: 90, okay: 45, poor: 0 } as const;

/**
 * 小怪血量（定稿 60；唔跟關卡序號遞增）
 * boss 90；DAMAGE.good=90 一擊殺兩邊，DAMAGE.okay=45 兩邊都要兩擊
 */
export const MINION_HP = 60;

/** 玩家生命（愛心）：預設 3；大人可設 5（較年幼／多試機會） */
export const PLAYER_HEARTS_OPTIONS = [3, 5] as const;
export type PlayerHeartsMax = (typeof PLAYER_HEARTS_OPTIONS)[number];
export const PLAYER_HEARTS_DEFAULT: PlayerHeartsMax = 3;

/** 每關層數：3 層小怪 + 1 層 boss */
export const FLOORS_PER_LEVEL = 4;
export const BOSS_FLOOR = 3;
