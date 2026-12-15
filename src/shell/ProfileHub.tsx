// Profile 樞紐（B）— p1-adult-wire §3；mood: ui-redesign-profile-mood
import { SpiritAvatar } from '../SpiritAvatar';
import { GameImage } from '../GameImage';
import { CoinIcon } from '../UiArt';
import { hasFinalArt, spiritArtKey } from '../gameAssets';
import {
  DEFAULT_STARTER,
  displayStage,
  stageName,
  wholeClears,
  type SaveData,
} from '../progression';
import {
  LOGIN_ROLE_LABELS,
  type LocalSession,
  refreshPairingCode,
} from './localSession';
import { loadActiveChildSettings } from '../childSettings';
import { DailyQuestsPanel } from '../DailyQuestsPanel';

export type HubDest = 'levels' | 'practice' | 'shop' | 'adult' | 'seals';

export function ProfileHub({
  session,
  save,
  onNavigate,
  onSessionChange,
  onSwitchRole,
  onBackToMap,
  infiniteCoins = false,
}: {
  session: LocalSession;
  save: SaveData;
  onNavigate: (d: HubDest) => void;
  onSessionChange: (s: LocalSession) => void;
  onSwitchRole: () => void;
  onBackToMap: () => void;
  infiniteCoins?: boolean;
}) {
  const settings = loadActiveChildSettings();
  const active = save.active;
  const stage = active ? displayStage(save, active) : 1;
  const spiritLabel = active ? stageName(active, stage) : '尚未選擇精靈';
  const quarters = active ? save.spirits[active]?.quarters ?? 0 : 0;
  const clears = wholeClears(quarters);
  const diffLabel = settings.difficulty === 'hard' ? '困難' : '普通';

  return (
    <div className="shell-screen shell-profile screen-enter" role="main" aria-label="個人頁">
      <div className="shell-profile-inner">
        <div className="shell-profile-head">
          <button type="button" className="shell-back" onClick={onBackToMap}>
            返回地圖
          </button>
        </div>
        <article className="shell-parchment profile-card">
          <div className="profile-card-top">
            {active ? (
              <SpiritAvatar id={active} stage={stage} size={72} equipped={save.equipped} />
            ) : (
              <span className="profile-avatar-fallback" aria-hidden="true" title="預設冒險精靈">
                <GameImage artKey={spiritArtKey(DEFAULT_STARTER, 1)} size={64} alt="預設精靈" still />
              </span>
            )}
            <div className="profile-card-meta">
              <h2 className="profile-nick">{session.child.nickname}</h2>
              <p className="profile-spirit">{spiritLabel}</p>
              <p className="profile-diff">輔助難度：{diffLabel}</p>
            </div>
          </div>
          <div className="profile-stats">
            <span className="profile-pill gold" aria-label={infiniteCoins ? '無限金幣' : '金幣'}>
              {hasFinalArt() ? <CoinIcon size={18} /> : '🪙'} 金幣 {infiniteCoins ? '∞' : save.coins}
            </span>
            <span className="profile-pill xp">通關 {clears} 次</span>
          </div>
          <p className="shell-note">精靈進度・本機存檔・{LOGIN_ROLE_LABELS[session.loginRole]}</p>
        </article>

        <DailyQuestsPanel />

        <div className="profile-nav-grid" role="navigation" aria-label="主要入口">
          <button type="button" className="profile-nav-btn nav-levels" onClick={() => onNavigate('levels')}>
            選關卡
          </button>
          <button type="button" className="profile-nav-btn nav-practice" onClick={() => onNavigate('practice')}>
            書寫練習
          </button>
        </div>

        <article className="shell-parchment pairing-card" aria-label="裝置配對示範">
          <h3>裝置配對（示範）</h3>
          <div className="pairing-row">
            <div className="pairing-qr" aria-hidden="true">
              <FakeQr seed={session.pairingCode} />
            </div>
            <div className="pairing-code-block">
              <span className="pairing-label">一次性碼</span>
              <code className="pairing-code">{session.pairingCode}</code>
              <button
                type="button"
                className="shell-linkish"
                onClick={() => onSessionChange(refreshPairingCode())}
              >
                更換代碼
              </button>
            </div>
          </div>
          <p className="shell-note">示意用・非真實配對</p>
        </article>

        <button type="button" className="shell-linkish switch-role" onClick={onSwitchRole}>
          切換本機角色
        </button>
        <p className="shell-foot">個人頁・本機殼</p>
      </div>
    </div>
  );
}

/** 簡單假 QR（像素格，非真實編碼） */
function FakeQr({ seed }: { seed: string }) {
  const cells = 11;
  const bits: boolean[] = [];
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  for (let i = 0; i < cells * cells; i++) {
    h = (h * 1664525 + 1013904223) >>> 0;
    const x = i % cells;
    const y = (i / cells) | 0;
    const finder =
      (x < 3 && y < 3) || (x > cells - 4 && y < 3) || (x < 3 && y > cells - 4);
    bits.push(finder ? true : (h & 1) === 1);
  }
  return (
    <svg className="fake-qr" viewBox={`0 0 ${cells} ${cells}`} width={72} height={72} role="img" aria-label="示範二維碼">
      <rect width={cells} height={cells} fill="#f5e6c8" />
      {bits.map((on, i) =>
        on ? (
          <rect key={i} x={i % cells} y={(i / cells) | 0} width={1} height={1} fill="#2a1a10" />
        ) : null,
      )}
    </svg>
  );
}
