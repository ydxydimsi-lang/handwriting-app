// ==========================================
// 大人設定頁：難度 + OT 檢查開關 + 玩前提示
// P1：老師只讀；可嵌入 AdultHub
// ==========================================
import { useState } from 'react';
import {
  effectiveChecks,
  loadActiveChildSettings,
  saveActiveChildSettings,
  withCheck,
  withDefaultChecks,
  withDifficulty,
  withDemoSize,
  withGridSize,
  withHeartsMax,
  withVisualFxEnabled,
  type ChildSettings,
} from '../childSettings';
import { PLAYER_HEARTS_OPTIONS, type PlayerHeartsMax } from '../levels';
import { OT_CHECK_DEFAULTS, OT_CHECK_IDS, OT_CHECK_LABELS, type Difficulty, type OtCheckId } from '../otChecks';
import {
  DISPLAY_SIZE_IDS,
  DISPLAY_SIZE_LABELS,
  type DisplaySize,
} from '../displaySize';
import {
  getPreplayTipForceAlways,
  setPreplayTipForceAlways,
} from '../preplayTip';
import { formatHkDateTime } from './recordsView';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  normal: '普通（有描紅同筆順示範）',
  hard: '困難（減少輔助：隱藏描紅同筆順示範）',
};

/** 點解預設關 (大人睇) */
const DEFAULT_OFF_REASON: Partial<Record<OtCheckId, string>> = {
  order: '預設關：寫對的字仍約有 7–9% 可能被判筆順不符',
  strokeCount: '預設關：寫對的字仍約有 5% 可能被判筆畫數目不符',
  offCentre: '預設關；開啟後只出提示「請寫在格中」，不會改評級（位置中立）',
};

export function AdultSettings({
  onClose,
  onOpenRecords,
  readOnly = false,
  embedded = false,
}: {
  onClose: () => void;
  onOpenRecords?: () => void;
  /** 老師 MVP：只讀 */
  readOnly?: boolean;
  /** 嵌入大人樞紐時隱藏外層標題／關閉 */
  embedded?: boolean;
}) {
  const [settings, setSettings] = useState<ChildSettings>(() => loadActiveChildSettings());
  const [saveFailed, setSaveFailed] = useState(false);
  const [forceTip, setForceTip] = useState(() => getPreplayTipForceAlways());
  const checks = effectiveChecks(settings);

  const update = (next: ChildSettings) => {
    if (readOnly) return;
    setSettings(next);
    setSaveFailed(!saveActiveChildSettings(next));
  };

  const updateForceTip = (on: boolean) => {
    if (readOnly) return;
    setForceTip(on);
    if (!setPreplayTipForceAlways(on)) setSaveFailed(true);
  };

  return (
    <div className={embedded ? 'adult-settings-embed' : 'adult-page'} role={embedded ? undefined : 'dialog'} aria-label="大人設定">
      {!embedded && (
        <div className="adult-head">
          <h2>大人設定</h2>
          <button type="button" className="adult-close" onClick={onClose}>
            返回
          </button>
        </div>
      )}

      {readOnly && (
        <p className="adult-note" role="status">
          目前角色為老師（示範）：設定為只讀，請由治療師或家長調整。
        </p>
      )}

      <fieldset className="adult-section" disabled={readOnly}>
        <legend>難度</legend>
        {(['normal', 'hard'] as const).map((d) => (
          <label key={d} className="adult-row">
            <input
              type="radio"
              name="difficulty"
              checked={settings.difficulty === d}
              disabled={readOnly}
              onChange={() => update(withDifficulty(settings, d, 'adult'))}
            />
            <span>{DIFFICULTY_LABELS[d]}</span>
          </label>
        ))}
        <p className="adult-note">
          兒童畫面不會顯示難度。輔助：普通保留描紅／筆順示範，困難則隱藏。評級：練習模式不因難度改變；打怪時普通難度下漏筆／加筆／部件太遠最多「一般」，困難難度可以由這三項評為「差」。
        </p>
      </fieldset>


      <fieldset className="adult-section" disabled={readOnly}>
        <legend>生命（愛心）</legend>
        {PLAYER_HEARTS_OPTIONS.map((n) => (
          <label key={n} className="adult-row">
            <input
              type="radio"
              name="heartsMax"
              checked={settings.heartsMax === n}
              disabled={readOnly}
              onChange={() => update(withHeartsMax(settings, n as PlayerHeartsMax, 'adult'))}
            />
            <span>{n === 3 ? '3 顆愛心（預設）' : '5 顆愛心（較年幼／多試機會）'}</span>
          </label>
        ))}
        <p className="adult-note">
          戰鬥中每次寫得未達標會失去一顆愛心；愛心用完即本場結束。不會改變字形評級或怪獸傷害。
        </p>
      </fieldset>

      <fieldset className="adult-section" disabled={readOnly}>
        <legend>示範字大小</legend>
        {DISPLAY_SIZE_IDS.map((id) => (
          <label key={id} className="adult-row">
            <input
              type="radio"
              name="demoSize"
              checked={settings.demoSize === id}
              disabled={readOnly}
              onChange={() => update(withDemoSize(settings, id as DisplaySize, 'adult'))}
            />
            <span>{DISPLAY_SIZE_LABELS[id]}{id === 'md' ? '（預設）' : ''}</span>
          </label>
        ))}
        <p className="adult-note">
          調整練習圖卡與戰鬥上方目標字的顯示大小。不影響評級門檻；困難模式不會改動此設定。
        </p>
      </fieldset>

      <fieldset className="adult-section" disabled={readOnly}>
        <legend>書寫格大小</legend>
        {DISPLAY_SIZE_IDS.map((id) => (
          <label key={id} className="adult-row">
            <input
              type="radio"
              name="gridSize"
              checked={settings.gridSize === id}
              disabled={readOnly}
              onChange={() => update(withGridSize(settings, id as DisplaySize, 'adult'))}
            />
            <span>{DISPLAY_SIZE_LABELS[id]}{id === 'md' ? '（預設）' : ''}</span>
          </label>
        ))}
        <p className="adult-note">
          調整米字格邊長。評級仍按佔格比例計算，不會因格變大或變小而改門檻。
        </p>
      </fieldset>

      <fieldset className="adult-section" disabled={readOnly}>
        <legend>書寫檢查（提示；打怪時筆畫數目／部件距離可隨難度影響評級）</legend>
        {OT_CHECK_IDS.map((id) => (
          <label key={id} className="adult-row">
            <input
              type="checkbox"
              role="switch"
              checked={checks[id]}
              disabled={readOnly}
              onChange={(e) => update(withCheck(settings, id, e.target.checked, 'adult'))}
            />
            <span>
              {OT_CHECK_LABELS[id]}
              <small className="adult-default">
                {OT_CHECK_DEFAULTS[id] ? '（預設開）' : `（${DEFAULT_OFF_REASON[id] ?? '預設關'}）`}
              </small>
            </span>
          </label>
        ))}
        {!readOnly && (
          <button type="button" className="adult-reset" onClick={() => update(withDefaultChecks(settings, 'adult'))}>
            檢查開關還原預設
          </button>
        )}
      </fieldset>

      <fieldset className="adult-section" disabled={readOnly}>
        <legend>視覺特效（Phase1 OT）</legend>
        <label className="adult-row">
          <input
            type="checkbox"
            role="switch"
            checked={!settings.visualFxEnabled}
            disabled={readOnly}
            onChange={(e) => update(withVisualFxEnabled(settings, !e.target.checked, 'adult'))}
          />
          <span>
            特效關
            <small className="adult-default">關閉戰鬥 shake／白閃／粒子／飛行拖尾；預設開（輕量）。系統「減少動態效果」亦會自動關閉。</small>
          </span>
        </label>
        <p className="adult-note">
          強度固定為輕；書寫進行中不會晃動或閃光。關閉後玩法與評分不變。
        </p>
      </fieldset>

      <fieldset className="adult-section" disabled={readOnly}>
        <legend>玩前提示（執筆／坐姿）</legend>
        <label className="adult-row">
          <input
            type="checkbox"
            role="switch"
            checked={forceTip}
            disabled={readOnly}
            onChange={(e) => updateForceTip(e.target.checked)}
          />
          <span>
            每次進入練習／地下城都顯示
            <small className="adult-default">開啟後忽略「今日不再顯示」；供治療師／家長強制提醒姿勢</small>
          </span>
        </label>
        <p className="adult-note">
          兒童不可自行永久關閉此提示；「今日不再顯示」只隱藏至當日香港時間 23:59。
        </p>
      </fieldset>

      {!embedded && (
        <fieldset className="adult-section">
          <legend>書寫紀錄</legend>
          <p className="adult-note">可查看每次交卷的筆跡、電腦判斷與書寫檢查結果。只可刪除，不可改內容。</p>
          {onOpenRecords && (
            <button type="button" className="adult-reset" onClick={onOpenRecords}>
              打開書寫紀錄
            </button>
          )}
        </fieldset>
      )}

      {saveFailed && (
        <p className="adult-error">未能儲存設定（瀏覽器可能處於私隱模式）。本次仍可使用，但重新開啟後會還原。</p>
      )}
      {settings.updatedAt && (
        <p className="adult-note">最後更改：{formatHkDateTime(settings.updatedAt)}（香港時間）</p>
      )}
    </div>
  );
}
