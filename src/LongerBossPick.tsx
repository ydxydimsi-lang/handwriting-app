// 入關前首領方式選擇：只畀獲准大人睇。預設已選「預設」。只對今次關卡有效。
import { useState } from 'react';
import {
  BOSS_TAKES_MORE_WRITES_HINT,
  BOSS_TAKES_MORE_WRITES_LABEL,
  DEFAULT_BOSS_OPTION_LABEL,
} from './clinicBoss';

export function LongerBossPick({
  onStart,
  onCancel,
}: {
  onStart: (bossTakesMoreWrites: boolean) => void;
  onCancel: () => void;
}) {
  const [wantsLonger, setWantsLonger] = useState(false);
  return (
    <div className="overlay longer-boss-pick-overlay" role="dialog" aria-modal="true" aria-label="本次關卡首領">
      <div className="longer-boss-pick-card">
        <p className="longer-boss-pick-lead">請選擇本次關卡的首領方式。</p>
        <fieldset className="longer-boss-pick-options">
          <legend className="visually-hidden">本次關卡首領</legend>
          <label className="longer-boss-pick-row">
            <input
              type="radio"
              name="longer-boss-pick"
              checked={!wantsLonger}
              onChange={() => setWantsLonger(false)}
            />
            <span>{DEFAULT_BOSS_OPTION_LABEL}</span>
          </label>
          <label className="longer-boss-pick-row">
            <input
              type="radio"
              name="longer-boss-pick"
              checked={wantsLonger}
              onChange={() => setWantsLonger(true)}
            />
            <span>{BOSS_TAKES_MORE_WRITES_LABEL}</span>
          </label>
        </fieldset>
        <p className="longer-boss-pick-hint">{BOSS_TAKES_MORE_WRITES_HINT}</p>
        <div className="longer-boss-pick-actions">
          <button type="button" className="btn gray" onClick={onCancel}>
            返回
          </button>
          <button type="button" className="btn green" onClick={() => onStart(wantsLonger)}>
            開始
          </button>
        </div>
      </div>
    </div>
  );
}
