// 兒童可見回饋：書面專業繁中（copy-style-guide.md OT 定稿）
// 不顯示分數、px、筆畫數；不改評分／扣血口徑
import type { Tier } from './scoring';

/** OT 定稿可輪換句（練習／戰鬥共用核心意思；戰鬥可加極短冒險前綴） */
export const FEEDBACK_POOLS = {
  practice: {
    good: ['字形清楚，繼續保持。', '這次寫得很穩。'],
    okay: ['再試一次，留意筆畫方向。', '字形大致正確，可以再寫工整一點。'],
    poor: ['再練習一次，慢慢寫。', '先看筆順示範，再寫一次。'],
  },
  battle: {
    good: ['擊中了！寫得很棒', '字形清楚，繼續保持。'],
    okay: ['寫得很好', '字形大致正確。'],
    poor: ['再試一次', '再練習一次，慢慢寫。'],
  },
} as const satisfies Record<'practice' | 'battle', Record<Tier, readonly string[]>>;

/** 目前 UI 用各級首句（確定性；輪換可改為由池抽取） */
export const BATTLE_FEEDBACK: Record<Tier, string> = {
  good: FEEDBACK_POOLS.battle.good[0],
  okay: FEEDBACK_POOLS.battle.okay[0],
  poor: FEEDBACK_POOLS.battle.poor[0],
};

export const PRACTICE_FEEDBACK: Record<Tier, string> = {
  good: FEEDBACK_POOLS.practice.good[0],
  okay: FEEDBACK_POOLS.practice.okay[0],
  poor: FEEDBACK_POOLS.practice.poor[0],
};

// ---------- OT 檢查提示：兒童只見「一句」= 短前綴 + 提示 ----------
export const BATTLE_HINT_LEAD: Record<Tier, string> = {
  good: '擊中了！',
  okay: '寫得很好，',
  poor: '再試一次，',
};
export const PRACTICE_HINT_LEAD: Record<Tier, string> = {
  good: '寫得很棒！',
  okay: '寫得很好，',
  poor: '再試一次，',
};

/** 兒童見到的唯一一句回饋（無第二行） */
export function feedbackSentence(mode: 'battle' | 'practice', tier: Tier, hint?: string | null): string {
  if (!hint) return (mode === 'battle' ? BATTLE_FEEDBACK : PRACTICE_FEEDBACK)[tier];
  return (mode === 'battle' ? BATTLE_HINT_LEAD : PRACTICE_HINT_LEAD)[tier] + hint;
}

// ---------- 進度／獎勵（正面簡短書面；通關次數、金幣數字可顯示） ----------
export const PROGRESS_TEXT = {
  minionDefeated: (name: string) => `🎉 你打敗了${name}！`,
  bossDefeated: (name: string) => `👑 你打敗了${name}！`,
  clearGain: (clears: number) => `🏁 通關 +${clears} 次`,
  coinGain: (coins: number) => `🪙 金幣 +${coins}`,
  bossAhead: '三隻小怪都打倒了，Boss 出現了！',
  nextFloor: '下一層 ➡️',
  evolveTitle: '✨ 進化了！✨',
  evolveBody: (from: string, to: string) => `${from}進化成${to}！`,
  allCleared: '🏆 全部關卡完成，你是寫字小英雄！',
  pickStarter: '請選一隻精靈一起冒險！',
  shopHint: '打倒 Boss 可獲得金幣，用來購買新物品！',
  bought: (name: string) => `已購買${name}！`,
  needMoreCoins: '再多打幾次 Boss 就可以購買！',
  practiceSet: '⭐ 完成一組練習，進化進度加了一小格！',
  practiceCap: '🌟 今日練習進度已滿，繼續書寫也很棒！',
  practiceRound: '本組練習',
  practiceToday: '今日',
  practiceAlreadyCounted: '這個字在本組已計算，請試寫另一個字！',
  evoToGo: (clears: number) => `再通關 ${clears} 次就進化`,
  evoPending: '下次通關就會進化！',
  evoMaxed: '已經是最強形態！',
  totalClears: (clears: number) => `已通關 ${clears} 次`,
  heartsGone: '生命用完了，再試一次吧',
  heartsRetry: '再試一次',
  heartLost: '失去一顆愛心',
} as const;

// ---------- Batch A：印章／每日任務短句（書面） ----------
export const BATCH_A_TEXT = {
  litSeal: '亮起來了！',
  newSeal: '新印章！',
  practiced: '已練習',
  collected: '已收集',
  missing: '尚未收集',
  questDone: '任務完成，獲得金幣。',
  allQuestsDone: '今日任務全部完成，蓋上今日印章。',
  sealsNav: '字印圖鑑',
  dailyQuestsTitle: '今日小任務',
} as const;
