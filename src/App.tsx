import { useCallback, useEffect, useState } from 'react';
import { getOrCreateChildId, loadActiveAssistance, loadActiveChildSettings } from './childSettings';
import { AdultGate } from './adult/AdultGate';
import { AdultHub } from './adult/AdultHub';
import type { OTConfig } from './HandwritingBoard';
import { PracticeMode } from './PracticeMode';
import { BattleMode } from './BattleMode';
import { Shop } from './Shop';
import { StatusBar } from './StatusBar';
import { CoinIcon, FullscreenToggleButton } from './UiArt';
import { hasFinalArt } from './gameAssets';
import { AudioMuteFab } from './AudioMuteFab';
import { bgmForScreen } from './audio';
import { PreplayPostureTip } from './PreplayPostureTip';
import { LongerBossPick } from './LongerBossPick';
import {
  bossForPlay,
  canSeeOrSetLongerBossPick,
  clearCurrentDungeonRun,
  startDungeonRunFromPick,
  DEFAULT_BOSS_HP,
} from './clinicBoss';
import {
  isPreplayTipMode,
  setPreplayTipHideUntilToday,
  shouldShowPreplayTip,
} from './preplayTip';
import { chooseStarter, moveTo, type SaveData, type SpiritId } from './progression';
import { loadSave, writeSave } from './saveData';
import { calcBoardSize } from './keepInView';
import { DEFAULT_DISPLAY_SIZE, scaleBoardSize, type DisplaySize } from './displaySize';
import { PartnerSelect } from './shell/PartnerSelect.tsx';
import { EntryFlow } from './shell/EntryFlow';
import { ProfileHub, type HubDest } from './shell/ProfileHub';
import { WorldMap } from './WorldMap.tsx';
import { StructureDojoPlugin } from './islands/01-structure-dojo/StructureDojoPlugin';
import { MapToolbar } from './shell/MapToolbar';
import { utilityBackScreen, type UtilityOrigin, type MapUtility } from './shell/mapNavigation';
import { SealAlbumPage } from './SealAlbumPage';
import { LevelSelect } from './shell/LevelSelect';
import { stagePlayMode } from './shell/stageMeta';
import {
  clearSessionEntered,
  loadSession,
  sessionIsAdmin,
  setAdultZoneRole,
  type AdultRole,
  type LocalSession,
} from './shell/localSession';
import { applyAdminPlaytestUnlock, topUpAdminCoins } from './shell/adminPlaytest';

/** P1 導航：login → map（未揀伙伴則地圖上彈窗）→（冒險島）profile → levels|practice|shop|battle；大人樞紐 overlay */
type AppScreen = 'login' | 'map' | 'profile' | 'levels' | 'practice' | 'battle' | 'shop' | 'seals' | 'structure';

const otConfig: OTConfig = {
  visualCuesEnabled: true,
  themeContrast: 'standard',
  lineWidth: 9,
  minStrokeLength: 4,
};

function useBoardSize(gridSize: DisplaySize): number {
  const calc = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const scaled = scaleBoardSize(calcBoardSize(vw, vh), gridSize);
    // 窄屏橫排範字：gridSize 放大後仍要塞得落可用闊（木框 chrome），唔好裁米字格
    if (vw > 899) return scaled;
    const landscape = vw > vh;
    // layout-ot-accept-b：同 keepInView sideTarget
    const side = landscape && vh < 600 ? 0 : vw <= 500 ? 64 : 100;
    const frameX = vw <= 500 ? 36 : 44;
    const maxW = Math.max(160, vw - frameX - side);
    return Math.min(scaled, maxW);
  };
  const [size, setSize] = useState(calc);
  useEffect(() => {
    const onResize = () => setSize(calc());
    window.addEventListener('resize', onResize);
    // gridSize 變更時即時重算
    setSize(calc());
    return () => window.removeEventListener('resize', onResize);
  }, [gridSize]);
  return size;
}

function resolveSaveForSession(entered: boolean, isAdmin: boolean): SaveData {
  const r = loadSave();
  if (r.status !== 'ok' && r.status !== 'new') console.info(`[存檔] ${r.status}`);
  return isAdmin && entered ? applyAdminPlaytestUnlock(r.save) : r.save;
}

function resolveScreen(entered: boolean, _starter?: SaveData['starter']): AppScreen {
  if (!entered) return 'login';
  return 'map';
}

function App() {
  const [session, setSession] = useState<LocalSession>(() => loadSession());
  const [save, setSave] = useState<SaveData>(() => {
    const s0 = loadSession();
    return resolveSaveForSession(s0.entered, sessionIsAdmin(s0));
  });
  const [screen, setScreen] = useState<AppScreen>(() => {
    const s0 = loadSession();
    const s = resolveSaveForSession(s0.entered, sessionIsAdmin(s0));
    return resolveScreen(s0.entered, s.starter);
  });
  const [showEntrySplash, setShowEntrySplash] = useState(() => !loadSession().entered);
  const [adultOpen, setAdultOpen] = useState(false);
  const [mapPan, setMapPan] = useState(0);
  const [utilityOrigin, setUtilityOrigin] = useState<UtilityOrigin>('profile');
  const [assistance, setAssistance] = useState(() => loadActiveAssistance());
  const [heartsMax, setHeartsMax] = useState(() => loadActiveChildSettings().heartsMax);
  const [demoSize, setDemoSize] = useState<DisplaySize>(() => loadActiveChildSettings().demoSize ?? DEFAULT_DISPLAY_SIZE);
  const [gridSize, setGridSize] = useState<DisplaySize>(() => loadActiveChildSettings().gridSize ?? DEFAULT_DISPLAY_SIZE);
  const [visualFxEnabled, setVisualFxEnabled] = useState(() => loadActiveChildSettings().visualFxEnabled !== false);
  const boardSize = useBoardSize(gridSize);
  const [tipOpen, setTipOpen] = useState(false);
  /** 由選關卡進入練習時鎖定起始關（筆劃學堂）；Hub「書寫練習」則清空 */
  const [practiceLevelIdx, setPracticeLevelIdx] = useState<number | undefined>(undefined);
  /** 入關前首領選擇（只放記憶體；獲准大人先見到） */
  const [pendingDungeon, setPendingDungeon] = useState<{ levelIdx: number; nextSave: SaveData } | null>(null);
  const [bossMaxHp, setBossMaxHp] = useState<90 | 180>(DEFAULT_BOSS_HP);
  const [battleRunKey, setBattleRunKey] = useState(0);
  const admin = sessionIsAdmin(session);

  useEffect(() => {
    if (!adultOpen) {
      const s = loadActiveChildSettings();
      setAssistance(loadActiveAssistance());
      setHeartsMax(s.heartsMax);
      setDemoSize(s.demoSize);
      setGridSize(s.gridSize);
      setVisualFxEnabled(s.visualFxEnabled !== false);
    }
  }, [adultOpen]);

  useEffect(() => {
    writeSave(save);
  }, [save]);

  /** 管理員：任何存檔變更後補回金幣 */
  const patchSave = useCallback(
    (updater: SaveData | ((prev: SaveData) => SaveData)) => {
      setSave((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        return admin ? topUpAdminCoins(next) : next;
      });
    },
    [admin],
  );

  const openAdult = useCallback(() => setAdultOpen(true), []);

  const goProfile = useCallback(() => {
    if (!save.starter) return;
    clearCurrentDungeonRun();
    setPendingDungeon(null);
    setBossMaxHp(DEFAULT_BOSS_HP);
    setScreen('profile');
    setTipOpen(false);
  }, [save.starter]);

  const goMap = useCallback(() => {
    setPendingDungeon(null);
    setScreen('map');
    setTipOpen(false);
  }, []);

  const goMapUtility = useCallback((dest: MapUtility) => {
    if (!save.starter) return;
    setUtilityOrigin('map');
    setScreen(dest);
    setTipOpen(false);
  }, [save.starter]);

  const goUtilityBack = useCallback(() => {
    setScreen(utilityBackScreen(utilityOrigin));
    setTipOpen(false);
  }, [utilityOrigin]);

  /** 由 Profile 進入各模式；練習／戰鬥可能彈玩前提示 */
  const goFromHub = useCallback((dest: HubDest) => {
    setUtilityOrigin('profile');
    if (dest === 'adult') {
      setAdultOpen(true);
      return;
    }
    if (dest === 'levels') {
      clearCurrentDungeonRun();
      setPendingDungeon(null);
      setBossMaxHp(DEFAULT_BOSS_HP);
      setScreen('levels');
      setTipOpen(false);
      return;
    }
    if (dest === 'seals') {
      setScreen('seals');
      setTipOpen(false);
      return;
    }
    if (dest === 'practice') setPracticeLevelIdx(undefined);
    clearCurrentDungeonRun();
    setPendingDungeon(null);
    setBossMaxHp(DEFAULT_BOSS_HP);
    setScreen(dest);
    if (isPreplayTipMode(dest) && shouldShowPreplayTip()) setTipOpen(true);
    else setTipOpen(false);
  }, []);

  /** 選關卡進入：筆劃學堂（T1s）→ 練習（唔出首領選擇）；其餘 → 戰鬥前或先出大人選擇 */
  const beginBattle = useCallback((next: SaveData, wantsLonger: boolean) => {
    const run = startDungeonRunFromPick({
      childId: getOrCreateChildId(),
      adultRole: session.adultRole,
      bossTakesMoreWrites: wantsLonger,
    });
    setBossMaxHp(bossForPlay(run).hp);
    setBattleRunKey((k) => k + 1);
    patchSave(next);
    setPracticeLevelIdx(undefined);
    setPendingDungeon(null);
    setScreen('battle');
    if (shouldShowPreplayTip()) setTipOpen(true);
    else setTipOpen(false);
  }, [patchSave, session.adultRole]);

  const enterFromLevel = useCallback((next: SaveData, levelIdx: number) => {
    const mode = stagePlayMode(levelIdx);
    if (mode === 'practice') {
      clearCurrentDungeonRun();
      setPendingDungeon(null);
      setBossMaxHp(DEFAULT_BOSS_HP);
      patchSave(next);
      setPracticeLevelIdx(levelIdx);
      setScreen('practice');
      if (shouldShowPreplayTip()) setTipOpen(true);
      else setTipOpen(false);
      return;
    }
    if (canSeeOrSetLongerBossPick(session.adultRole)) {
      setPendingDungeon({ levelIdx, nextSave: next });
      setTipOpen(false);
      return;
    }
    // 小朋友自己玩：冇選擇、唔開較難 run
    beginBattle(next, false);
  }, [beginBattle, patchSave, session.adultRole]);

  const confirmBossPick = useCallback((wantsLonger: boolean) => {
    if (!pendingDungeon) return;
    beginBattle(pendingDungeon.nextSave, wantsLonger);
  }, [beginBattle, pendingDungeon]);

  const cancelBossPick = useCallback(() => {
    setPendingDungeon(null);
  }, []);

  const requestNewDungeon = useCallback((levelIdx: number) => {
    clearCurrentDungeonRun();
    setBossMaxHp(DEFAULT_BOSS_HP);
    const next = moveTo(save, levelIdx, 0, 0);
    if (canSeeOrSetLongerBossPick(session.adultRole)) {
      setPendingDungeon({ levelIdx, nextSave: next });
      setScreen('levels');
      setTipOpen(false);
      return;
    }
    beginBattle(next, false);
  }, [beginBattle, save, session.adultRole]);

  const dismissTip = useCallback(() => setTipOpen(false), []);
  const hideTipToday = useCallback(() => {
    setPreplayTipHideUntilToday();
    setTipOpen(false);
  }, []);

  const onLoginEnter = useCallback((s: LocalSession, opts?: { openAdult?: boolean }) => {
    setSession(s);
    setShowEntrySplash(false);
    if (opts?.openAdult) setAdultOpen(true);
    setSave((prev) => {
      const next = sessionIsAdmin(s) ? applyAdminPlaytestUnlock(prev) : prev;
      setScreen('map');
      return next;
    });
  }, []);

  const onChooseStarter = useCallback(
    (id: SpiritId) => {
      patchSave((prev) => chooseStarter(prev, id));
      setScreen('map');
    },
    [patchSave],
  );

  const onAdultRoleChosen = useCallback((role: Exclude<AdultRole, 'admin'>) => {
    setSession(setAdultZoneRole(role));
  }, []);

  const switchRole = useCallback(() => {
    clearCurrentDungeonRun();
    setPendingDungeon(null);
    setBossMaxHp(DEFAULT_BOSS_HP);
    setSession(clearSessionEntered());
    setShowEntrySplash(false);
    setScreen('login');
    setAdultOpen(false);
  }, []);

  // —— 登入殼（唔喺呢度揀精靈） ——
  if (screen === 'login' || !session.entered) {
    return (
      <>
        <EntryFlow
          initial={session}
          showSplash={showEntrySplash}
          onSplashDone={() => setShowEntrySplash(false)}
          onEnter={onLoginEnter}
        />
        {!showEntrySplash && (
          <div className="shell-chrome-tr" role="toolbar" aria-label="畫面工具列">
            <FullscreenToggleButton />
          </div>
        )}
      </>
    );
  }

  // —— 海島地圖（學生登入後入口；未揀伙伴則在活地圖上顯示鎖定彈窗） ——
  if (screen === 'map') {
    return (
      <>
        <WorldMap
          onEnterIsland={(id) => {
            if (id === 'adventure') goProfile();
            else if (id === 'structure') {
              if (!save.starter) return;
              setScreen('structure');
              setTipOpen(false);
            }
          }}
          pan={mapPan}
          setPan={setMapPan}
          toolbar={<MapToolbar onShop={() => goMapUtility('shop')} onSeals={() => goMapUtility('seals')}
            onAdult={openAdult} admin={admin} />} />
        {!save.starter && <PartnerSelect onChoose={onChooseStarter} />}
        <div className="shell-chrome-tr" role="toolbar" aria-label="畫面工具列">
          <FullscreenToggleButton />
        </div>
        <div className="map-audio-control"><AudioMuteFab bgm="menu" /></div>
        {adultOpen && (
          <div className="adult-overlay overlay-enter">
            <AdultHub role={session.adultRole} loginRole={session.loginRole}
              onClose={() => setAdultOpen(false)} onAdultRoleChosen={onAdultRoleChosen} />
          </div>
        )}
      </>
    );
  }

  // —— 結構島道場（獨立模組預覽；純色背景，未接新島景美術） ——
  if (screen === 'structure') {
    return (
      <>
        <StructureDojoPlugin save={save} onBackToMap={goMap} />
        <div className="shell-chrome-tr" role="toolbar" aria-label="畫面工具列">
          <FullscreenToggleButton />
        </div>
        <div className="map-audio-control"><AudioMuteFab bgm="menu" /></div>
      </>
    );
  }

  // —— Profile 樞紐 ——
  if (screen === 'profile') {
    return (
      <>
        <ProfileHub
          session={session}
          save={save}
          infiniteCoins={admin}
          onNavigate={goFromHub}
          onSessionChange={setSession}
          onSwitchRole={switchRole}
          onBackToMap={goMap}
        />
        <div className="shell-chrome-tr" role="toolbar" aria-label="畫面工具列">
          <FullscreenToggleButton />
        </div>
        <AudioMuteFab bgm="menu" />
        {adultOpen && (
          <div className="adult-overlay overlay-enter">
            <AdultHub
              role={session.adultRole}
              loginRole={session.loginRole}
              onClose={() => setAdultOpen(false)}
              onAdultRoleChosen={onAdultRoleChosen}
            />
          </div>
        )}
      </>
    );
  }

  // —— 字印圖鑑 ——
  if (screen === 'seals') {
    return (
      <>
        <SealAlbumPage onBack={goUtilityBack} />
        <div className="shell-chrome-tr" role="toolbar" aria-label="畫面工具列">
          <FullscreenToggleButton />
        </div>
        <AudioMuteFab bgm="menu" />
      </>
    );
  }

  // —— 選關 ——
  if (screen === 'levels') {
    return (
      <>
        <LevelSelect save={save} onBack={goProfile} onEnterLevel={enterFromLevel} />
        {pendingDungeon && canSeeOrSetLongerBossPick(session.adultRole) ? (
          <LongerBossPick onStart={confirmBossPick} onCancel={cancelBossPick} />
        ) : null}
        <div className="shell-chrome-tr" role="toolbar" aria-label="畫面工具列">
          <FullscreenToggleButton />
        </div>
        <AudioMuteFab bgm="menu" />
        {adultOpen && (
          <div className="adult-overlay overlay-enter">
            <AdultHub
              role={session.adultRole}
              loginRole={session.loginRole}
              onClose={() => setAdultOpen(false)}
              onAdultRoleChosen={onAdultRoleChosen}
            />
          </div>
        )}
      </>
    );
  }

  // —— 練習／戰鬥／商店 ——
  const playMode = screen as 'practice' | 'battle' | 'shop';
  const inBattle = playMode === 'battle';
  return (
    <div className={`app shell-app mode-${playMode} screen-enter`}>
      {inBattle ? (
        <>
          <button type="button" className="battle-overlay-back" onClick={goProfile} aria-label="返回個人頁">
            返回
          </button>
          <div className="battle-overlay-tr" role="toolbar" aria-label="戰鬥工具列">
            <FullscreenToggleButton />
            <div className="battle-overlay-coins coins" aria-label={admin ? '無限金幣' : '金幣'}>
              {hasFinalArt() ? <CoinIcon size={20} /> : '🪙'} {admin ? '∞' : save.coins}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="shell-play-chrome">
            <button type="button" className="shell-back" onClick={playMode === 'shop' ? goUtilityBack : goProfile}>
              {playMode === 'shop' && utilityOrigin === 'map' ? '返回地圖' : '返回個人頁'}
            </button>
            <h1 className="title compact">小手寫字大冒險</h1>
          </div>
          <div className="shell-chrome-tr" role="toolbar" aria-label="畫面工具列">
            <FullscreenToggleButton />
          </div>
          <StatusBar save={save} infiniteCoins={admin} />
        </>
      )}
      {playMode === 'practice' ? (
        <PracticeMode
          otConfig={otConfig}
          boardSize={boardSize}
          save={save}
          onSaveChange={patchSave}
          showTracingGuide={assistance.showTracingGuide}
          showStrokeOrderDemo={assistance.showStrokeOrderDemo}
          demoSize={demoSize}
          initialLevelIdx={practiceLevelIdx}
          hideLevelPicker={typeof practiceLevelIdx === 'number'}
        />
      ) : inBattle ? (
        <BattleMode
          key={battleRunKey}
          otConfig={otConfig}
          boardSize={boardSize}
          save={save}
          onSaveChange={patchSave}
          hideLevelPicker
          heartsMax={heartsMax}
          demoSize={demoSize}
          gridSize={gridSize}
          visualFxEnabled={visualFxEnabled}
          bossMaxHp={bossMaxHp}
          onRequestNewDungeon={requestNewDungeon}
        />
      ) : (
        <Shop save={save} onChange={patchSave} infiniteCoins={admin} />
      )}
      <AudioMuteFab bgm={bgmForScreen(playMode)} />
      <AdultGate onOpen={openAdult} instant={admin} />
      {tipOpen && !adultOpen && isPreplayTipMode(playMode) && (
        <PreplayPostureTip onGotIt={dismissTip} onHideToday={hideTipToday} />
      )}
      {adultOpen && (
        <div className="adult-overlay overlay-enter">
          <AdultHub
              role={session.adultRole}
              loginRole={session.loginRole}
              onClose={() => setAdultOpen(false)}
              onAdultRoleChosen={onAdultRoleChosen}
            />
        </div>
      )}
    </div>
  );
}

export default App;
