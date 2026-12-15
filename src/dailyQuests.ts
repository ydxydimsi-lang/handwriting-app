// ==========================================
// 每日小任務（Batch A｜hw-daily-quests-v1）
// 三條並行；獎勵額外金幣；唔改 DAMAGE／評分
// ==========================================
import { browserStore, type KeyValueStore } from './saveData';
import { getOrCreateChildId } from './childSettings';
import { dateHK } from './dateHK';
import { stampDailySeal } from './sealAlbum';
import type { SaveData } from './progression';

export const DAILY_QUESTS_KEY = 'hw-daily-quests-v1';

export const QUEST_COIN_REWARD = 3;
export const QUEST_ALL_CLEAR_BONUS = 2;

export type QuestId = 'good5' | 'clearLayer' | 'practiceGroup';

export interface QuestProgress {
  done: number;
  target: number;
  claimed: boolean;
}

export interface DailyQuestsState {
  childId: string;
  dateHK: string;
  tasks: {
    good5: QuestProgress;
    clearLayer: QuestProgress;
    practiceGroup: QuestProgress;
  };
  allClearClaimed: boolean;
}

const TARGETS: Record<QuestId, number> = {
  good5: 5,
  clearLayer: 1,
  practiceGroup: 1,
};

export const QUEST_COPY = {
  title: '今日小任務',
  good5: '寫出 5 個漂亮的字',
  clearLayer: '完成 1 層冒險',
  practiceGroup: '完成 1 組書寫練習',
  progress: (n: number, target: number) => `已完成 ${n}／${target}`,
  taskDone: '任務完成，獲得金幣。',
  allClear: '今日任務全部完成，蓋上今日印章。',
  newDay: '新的一天，一起來寫字吧。',
} as const;

function freshTasks(): DailyQuestsState['tasks'] {
  return {
    good5: { done: 0, target: TARGETS.good5, claimed: false },
    clearLayer: { done: 0, target: TARGETS.clearLayer, claimed: false },
    practiceGroup: { done: 0, target: TARGETS.practiceGroup, claimed: false },
  };
}

export function emptyQuests(childId: string, date: string = dateHK()): DailyQuestsState {
  return { childId, dateHK: date, tasks: freshTasks(), allClearClaimed: false };
}

export function loadDailyQuests(
  store: KeyValueStore = browserStore(),
  now: Date = new Date(),
  childId?: string,
): DailyQuestsState {
  const id = childId ?? getOrCreateChildId(store);
  const today = dateHK(now);
  let text: string | null = null;
  try {
    text = store.getItem(DAILY_QUESTS_KEY);
  } catch {
    return emptyQuests(id, today);
  }
  if (!text) return emptyQuests(id, today);
  try {
    const raw = JSON.parse(text) as Partial<DailyQuestsState>;
    if (!raw || typeof raw !== 'object') return emptyQuests(id, today);
    const savedDate = typeof raw.dateHK === 'string' ? raw.dateHK : '';
    if (savedDate !== today) return emptyQuests(id, today); // 跨日重置進度
    const parseTask = (t: unknown, target: number): QuestProgress => {
      if (!t || typeof t !== 'object') return { done: 0, target, claimed: false };
      const o = t as Partial<QuestProgress>;
      const done = typeof o.done === 'number' && o.done >= 0 ? Math.min(Math.floor(o.done), target) : 0;
      return { done, target, claimed: !!o.claimed };
    };
    const tasksRaw = (raw.tasks ?? {}) as Partial<DailyQuestsState['tasks']>;
    return {
      childId: typeof raw.childId === 'string' ? raw.childId : id,
      dateHK: today,
      tasks: {
        good5: parseTask(tasksRaw.good5, TARGETS.good5),
        clearLayer: parseTask(tasksRaw.clearLayer, TARGETS.clearLayer),
        practiceGroup: parseTask(tasksRaw.practiceGroup, TARGETS.practiceGroup),
      },
      allClearClaimed: !!raw.allClearClaimed,
    };
  } catch {
    return emptyQuests(id, today);
  }
}

export function writeDailyQuests(state: DailyQuestsState, store: KeyValueStore = browserStore()): boolean {
  try {
    store.setItem(DAILY_QUESTS_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function allTasksDone(state: DailyQuestsState): boolean {
  const { good5, clearLayer, practiceGroup } = state.tasks;
  return good5.done >= good5.target && clearLayer.done >= clearLayer.target && practiceGroup.done >= practiceGroup.target;
}

export interface QuestBumpResult {
  state: DailyQuestsState;
  /** 今次新達標並領獎嘅任務 */
  newlyClaimed: QuestId[];
  /** 金幣增量（單條 + 全完成） */
  coinsGained: number;
  /** 今次蓋咗今日印章 */
  dailySealNew: boolean;
  /** 給兒童嘅短 toast（書面） */
  toast: string | null;
}

function claimPending(state: DailyQuestsState, store: KeyValueStore): QuestBumpResult {
  const newlyClaimed: QuestId[] = [];
  let coins = 0;
  const tasks = { ...state.tasks };
  for (const id of ['good5', 'clearLayer', 'practiceGroup'] as QuestId[]) {
    const t = tasks[id];
    if (t.done >= t.target && !t.claimed) {
      tasks[id] = { ...t, claimed: true };
      newlyClaimed.push(id);
      coins += QUEST_COIN_REWARD;
    }
  }
  let next: DailyQuestsState = { ...state, tasks };
  let dailySealNew = false;
  let toast: string | null = null;
  if (newlyClaimed.length > 0) toast = QUEST_COPY.taskDone;

  if (allTasksDone(next) && !next.allClearClaimed) {
    next = { ...next, allClearClaimed: true };
    coins += QUEST_ALL_CLEAR_BONUS;
    const seal = stampDailySeal(next.dateHK, store, next.childId);
    dailySealNew = seal.isNew;
    toast = QUEST_COPY.allClear;
  }

  writeDailyQuests(next, store);
  return { state: next, newlyClaimed, coinsGained: coins, dailySealNew, toast };
}

function bump(
  id: QuestId,
  amount: number,
  store: KeyValueStore,
  now: Date,
  childId?: string,
): QuestBumpResult {
  const state = loadDailyQuests(store, now, childId);
  const t = state.tasks[id];
  const done = Math.min(t.target, t.done + amount);
  if (done === t.done) {
    return { state, newlyClaimed: [], coinsGained: 0, dailySealNew: false, toast: null };
  }
  const next: DailyQuestsState = {
    ...state,
    tasks: { ...state.tasks, [id]: { ...t, done } },
  };
  writeDailyQuests(next, store);
  return claimPending(next, store);
}

/** 練習或戰鬥寫出「好」一次 */
export function noteGoodWriting(
  store: KeyValueStore = browserStore(),
  now: Date = new Date(),
  childId?: string,
): QuestBumpResult {
  return bump('good5', 1, store, now, childId);
}

/** 打低一層（小怪或 boss） */
export function noteClearLayer(
  store: KeyValueStore = browserStore(),
  now: Date = new Date(),
  childId?: string,
): QuestBumpResult {
  return bump('clearLayer', 1, store, now, childId);
}

/** 完成一組書寫練習 */
export function notePracticeGroup(
  store: KeyValueStore = browserStore(),
  now: Date = new Date(),
  childId?: string,
): QuestBumpResult {
  return bump('practiceGroup', 1, store, now, childId);
}

/** 將任務金幣加進存檔（永不扣減） */
export function applyQuestCoins(save: SaveData, coins: number): SaveData {
  if (coins <= 0) return save;
  return {
    ...save,
    coins: save.coins + coins,
    stats: { ...save.stats, coinsEarned: save.stats.coinsEarned + coins },
  };
}
