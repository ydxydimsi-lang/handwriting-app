// 玩前提示 modal：真實照片 + OT 短句；坐姿／三指執筆用 public/photos；語音未到就跳過。
import { useState } from 'react';
import { ART_FILES, artSources, tipArtKey } from './gameAssets';
import { PREPLAY_TIP_POINTS, PREPLAY_TIP_SHORT } from './preplayTip';

export interface PreplayPostureTipProps {
  onGotIt: () => void;
  /** 「今日不再顯示」；大人強制每次顯示時可不傳／隱藏 */
  onHideToday?: () => void;
  /** 有語音資產時先顯示；暫無資產則不顯示 */
  audioSrc?: string | null;
}

/** 主圖：真實照片優先（publicFiles）；冇圖時用 emoji 後備 */
function TipPhoto({ artId, alt, emoji }: { artId: string; alt: string; emoji: string }) {
  const key = tipArtKey(artId);
  const sources = artSources(key);
  const isPhoto = Boolean(ART_FILES[key]?.publicFiles?.length);
  const [n, setN] = useState(0);
  const src = sources[n];
  if (!src) {
    return (
      <span className="preplay-tip-square-fallback" role="img" aria-label={alt}>
        {emoji}
      </span>
    );
  }
  return (
    <img
      className={isPhoto ? 'preplay-tip-photo' : 'preplay-tip-square'}
      src={src}
      alt={alt}
      width={isPhoto ? 260 : 200}
      height={isPhoto ? 146 : 200}
      draggable={false}
      onError={() => setN((i) => i + 1)}
    />
  );
}

/**
 * 進入書寫練習／地下城前彈出。
 * 主按鈕「明白了」；次要「今日不再顯示」（可選）。
 */
export function PreplayPostureTip({ onGotIt, onHideToday, audioSrc }: PreplayPostureTipProps) {
  return (
    <div className="overlay preplay-tip-overlay" role="dialog" aria-modal="true" aria-label="執筆與坐姿">
      <div className="preplay-tip-card">
        <div className="preplay-tip-body">
          <h2 className="preplay-tip-title">寫字小提示</h2>

          <div className="preplay-tip-art-row" aria-hidden="false">
            <figure className="preplay-tip-panel preplay-tip-panel-photo">
              <TipPhoto artId="posture-sit" alt="坐姿端正：背部輕靠椅背，雙腳平放地面" emoji="🪑" />
            </figure>
            <figure className="preplay-tip-panel preplay-tip-panel-photo">
              <TipPhoto artId="grip-tripod" alt="三指執筆：以拇指、食指、中指輕握筆桿" emoji="✏️" />
            </figure>
          </div>

          <div className="preplay-tip-labels" aria-label={PREPLAY_TIP_SHORT}>
            {PREPLAY_TIP_POINTS.map((p) => (
              <span key={p.short} className="preplay-tip-label-text">
                {p.short}
              </span>
            ))}
          </div>

          <p className="preplay-tip-short">{PREPLAY_TIP_SHORT}</p>

          <ol className="preplay-tip-list">
            {PREPLAY_TIP_POINTS.map((p) => (
              <li key={p.short}>
                <strong className="preplay-tip-point-short">{p.short}</strong>
                <span className="preplay-tip-point-body">{p.body}</span>
              </li>
            ))}
          </ol>

          <div className="preplay-tip-contrast">
            <p className="preplay-tip-contrast-text">避免整隻手緊握（以三指輕握即可）</p>
          </div>

          {audioSrc ? (
            <div className="preplay-tip-audio">
              <audio controls src={audioSrc} preload="none">
                此瀏覽器暫不支援語音。
              </audio>
            </div>
          ) : null}
        </div>

        <div className="preplay-tip-actions">
          <button type="button" className="btn preplay-tip-btn primary" onClick={onGotIt}>
            明白了
          </button>
          {onHideToday ? (
            <button type="button" className="btn preplay-tip-btn secondary" onClick={onHideToday}>
              今日不再顯示
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
