// ==========================================
// 今日小任務面板（Batch A｜Profile）
// ==========================================
import { useMemo } from 'react';
import {
  QUEST_COPY,
  loadDailyQuests,
  type DailyQuestsState,
  type QuestId,
} from './dailyQuests';
import { loadSealAlbum } from './sealAlbum';
import { dateHK } from './dateHK';

const ORDER: QuestId[] = ['good5', 'clearLayer', 'practiceGroup'];

const LABELS: Record<QuestId, string> = {
  good5: QUEST_COPY.good5,
  clearLayer: QUEST_COPY.clearLayer,
  practiceGroup: QUEST_COPY.practiceGroup,
};

export function DailyQuestsPanel({
  onOpenSeals,
  refreshKey = 0,
}: {
  onOpenSeals?: () => void;
  /** 從外層強制刷新（回個人頁／存檔變更） */
  refreshKey?: number;
}) {
  const state: DailyQuestsState = useMemo(() => loadDailyQuests(), [refreshKey]);
  const album = useMemo(() => loadSealAlbum(), [refreshKey]);
  const today = dateHK();
  const hasDailySeal = album.dailySeals.includes(today);
  const allDone =
    state.tasks.good5.done >= state.tasks.good5.target &&
    state.tasks.clearLayer.done >= state.tasks.clearLayer.target &&
    state.tasks.practiceGroup.done >= state.tasks.practiceGroup.target;

  return (
    <article className="shell-parchment daily-quests-card" aria-label={QUEST_COPY.title}>
      <div className="daily-quests-head">
        <h3>{QUEST_COPY.title}</h3>
        {hasDailySeal ? (
          <span className="daily-seal-badge" title="今日印章">
            💮 今日印章
          </span>
        ) : null}
      </div>
      <ul className="daily-quest-list">
        {ORDER.map((id) => {
          const t = state.tasks[id];
          const done = t.done >= t.target;
          return (
            <li key={id} className={`daily-quest-item${done ? ' done' : ''}`}>
              <span className="daily-quest-check" aria-hidden="true">
                {done ? '✅' : '○'}
              </span>
              <div className="daily-quest-body">
                <span className="daily-quest-label">{LABELS[id]}</span>
                <span className="daily-quest-progress">{QUEST_COPY.progress(t.done, t.target)}</span>
              </div>
            </li>
          );
        })}
      </ul>
      {allDone ? <p className="daily-quest-foot">{QUEST_COPY.allClear}</p> : null}
      {onOpenSeals ? (
        <button type="button" className="shell-linkish daily-quest-link" onClick={onOpenSeals}>
          查看字印圖鑑
        </button>
      ) : null}
    </article>
  );
}
