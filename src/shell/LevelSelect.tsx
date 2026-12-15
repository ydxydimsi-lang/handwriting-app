// 選關卡（C）— p1-adult-wire §4；mood: ui-redesign-stageselect-mood
// 大卡片＋每關訓練重點（書面繁中）
import type { SaveData } from '../progression';
import { moveTo } from '../progression';
import { isStageUnlocked, stageMetas } from './stageMeta';

export function LevelSelect({
  save,
  onBack,
  onEnterLevel,
}: {
  save: SaveData;
  onBack: () => void;
  onEnterLevel: (nextSave: SaveData, levelIdx: number) => void;
}) {
  const stages = stageMetas();

  return (
    <div className="shell-screen shell-levels screen-enter" role="main" aria-label="選擇關卡">
      <div className="shell-levels-inner">
        <div className="shell-levels-head">
          <button type="button" className="shell-back" onClick={onBack}>
            返回
          </button>
          <h1 className="shell-banner compact">選擇關卡</h1>
        </div>

        <div className="level-map-grid" role="list">
          {stages.map((st) => {
            const unlocked = isStageUnlocked(st.levelIdx, save.clearedLevels);
            const cleared = save.clearedLevels.includes(st.id);
            return (
              <article
                key={st.id}
                role="listitem"
                className={`level-map-card tone-${st.tone}${unlocked ? '' : ' locked'}${cleared ? ' cleared' : ''}`}
                style={st.bgUrl ? { ['--stage-bg' as string]: `url(${st.bgUrl})` } : undefined}
              >
                <div className="level-map-top">
                  <span className="level-map-num">{st.focusTag}</span>
                  {cleared && (
                    <span className="level-map-star" aria-label="已通關">
                      ★
                    </span>
                  )}
                </div>
                <h2 className="level-map-name">{st.mapName}</h2>
                <p className="level-map-tag">{st.focusTag}</p>
                <p className="level-map-focus">{st.focus}</p>
                {unlocked ? (
                  <button
                    type="button"
                    className="level-map-enter"
                    onClick={() => onEnterLevel(moveTo(save, st.levelIdx, 0, 0), st.levelIdx)}
                  >
                    進入
                  </button>
                ) : (
                  <p className="level-map-lock">
                    <span aria-hidden="true">🔒</span> 鎖
                    <small>尚未開放</small>
                  </p>
                )}
              </article>
            );
          })}
        </div>
        <p className="shell-foot">冒險地圖・九關・可按能力選擇・每關訓練重點如上</p>
      </div>
    </div>
  );
}
