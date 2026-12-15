// ==========================================
// 小朋友交字時用嘅判斷入口 (戰鬥 / 練習共用)：
// 讀目前小朋友嘅設定 (難度 + OT 檢查開關)，再交俾 judge.ts。
// 小朋友畫面只拎 tier + 一句提示；難度唔會經呢度傳出去 (畫面冇得顯示)。
// 戰鬥 mode 先套難度封頂／降級；練習保持字形 tier。
// ==========================================
import { judgeHandwriting, type Judgement } from './judge';
import { effectiveChecks, loadActiveChildSettings, type ChildSettings } from './childSettings';
import type { JudgeMode } from './otChecks';
import type { StrokePoints } from './scoring';

export interface SubmissionOptions {
  orderFree?: boolean;
  leniency?: number;
  /** 寫字格邊長 (px) */
  boardSize: number;
  /** 預設 practice。戰鬥必須傳 'battle'。 */
  mode?: JudgeMode;
}

export function judgeSubmission(
  userRaw: StrokePoints[],
  refRaw: StrokePoints[],
  opts: SubmissionOptions,
  settings: ChildSettings = loadActiveChildSettings(),
): Judgement {
  return judgeHandwriting(userRaw, refRaw, {
    orderFree: opts.orderFree,
    leniency: opts.leniency,
    boardSize: opts.boardSize,
    difficulty: settings.difficulty,
    enabled: effectiveChecks(settings),
    mode: opts.mode ?? 'practice',
  });
}