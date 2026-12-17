import { BattleDemoCard, BattleLayerArt, BattleStatusCard, useBattleWritingFit } from './BattleUi';
import { BATTLE_UI_ART } from './battleUiLayout';
import { battleHeroBackPresentation } from './heroBacks';
import { isStageOneScene, stageOneBackground, stageOneHeroSize, STAGE_ONE_ART, STAGE_ONE_NATIVE, STAGE_ONE_OTTER, STAGE_ONE_SLIME, usesStageOneOtter, usesStageOneSlime } from './stageOneScene';
import { useStageOneLanding } from './useStageOneLanding';
import { isStageTwoScene, stageTwoBackground } from './stageTwoScene';
import { useStageTwoLanding } from './useStageTwoLanding';
import { isStageThreeScene, stageThreeBackground } from './stageThreeScene';
import { useStageThreeLanding } from './useStageThreeLanding';
import { isStageFourScene, stageFourBackground } from './stageFourScene';
import { useStageFourLanding } from './useStageFourLanding';
import { isInkSwampScene, inkSwampBackground } from './inkSwampScene';
import { useInkSwampLanding } from './useInkSwampLanding';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { HandwritingBoard } from './HandwritingBoard';
import type { BoardHandle, OTConfig } from './HandwritingBoard';
import { PLAYER_HEARTS_DEFAULT, type PlayerHeartsMax } from './levels';
import { AUTO_CLEAR_DELAY_MS } from './battleRules';
import { currentBattleTarget } from './battleDeck';
import { getReference } from './strokeData';
import type { Tier } from './scoring';
import { judgeSubmission } from './childJudge';
import { newRecordSessionId, recordSubmission } from './records/recorder';
import { isSameAttempt, itemKey, safeRecord } from './records/recordGuard';
import type { Judgement } from './judge';
import { feedbackSentence, BATTLE_FEEDBACK, PROGRESS_TEXT, BATCH_A_TEXT } from './feedback';
import { WriteJuice, SoftToast } from './WriteJuice';
import { stampFirstGood, stampFirstOk } from './sealAlbum';
import { playSfx } from './audio';
import { noteGoodWriting, noteClearLayer, applyQuestCoins } from './dailyQuests';
import { battleDemoPx, DEFAULT_DISPLAY_SIZE, scaleBoardSize, type DisplaySize } from './displaySize';
import {
  calcBoardSizeForLayout,
  isNarrow,
  isTablet,
  keepInView,
  loadWriteHandedness,
  saveWriteHandedness,
  type BattleLayout,
  type WriteHandedness,
} from './keepInView';
import { GameImage } from './GameImage';
import { SpiritAvatar } from './SpiritAvatar';
import { EvolutionOverlay } from './EvolutionOverlay';
import { EvolutionMeterView } from './EvolutionMeter';
import { CoinSpin } from './UiArt';
import { bgArtKey, artSources, hasFinalArt, monsterArtKey, idleFor } from './gameAssets';
import { warmSheetImage } from './sheetImageCache';
import {
  QUARTERS_PER_CLEAR,
  displayStage,
  stageName,
  type SaveData,
} from './progression';
import { monsterHeartCounts } from './monsterHearts';
import { BattleNameplate, HudHeart } from './battleHud';
import { useBattleState } from './useBattleState';
import { HitFxLayer, MonsterHurt } from './battleFx';

interface Props {
  otConfig: OTConfig;
  boardSize: number;
  save: SaveData;
  onSaveChange: (s: SaveData) => void;
  /** P1：由選關卡進入時隱藏頂部關卡 chip */
  hideLevelPicker?: boolean;
  /** 玩家愛心上限（由 App 經大人設定傳入；預設 3） */
  heartsMax?: PlayerHeartsMax;
  /** 戰鬥上方目標字大小（大人設定；預設中） */
  demoSize?: DisplaySize;
  /** 書寫格大小倍率（大人設定；平板橫版 layoutBoard 要再套一次） */
  gridSize?: DisplaySize;
  /** Phase1 OT：視覺特效；false＝特效關（無 shake／白閃／粒子） */
  visualFxEnabled?: boolean;
  /** 今次地下城首領最大血量（由 App 傳入有效值；缺省／非 180 = 90）。只影響首領，唔影響小怪。 */
  bossMaxHp?: number;
  /** 開始新一關／再玩呢關：交返 App 重新選擇（同一關內下一層唔好用呢個）。 */
  onRequestNewDungeon?: (levelIdx: number) => void;
}

/** text：小朋友見到嘅唯一一句 (結果 + OT 提示合併，見 feedbackSentence) */
type Feedback = { kind: Tier | 'info'; text: string } | null;

/**
 * BattleScreen — L1–L6 shared battle composition.
 * SpriteAnimator (hero attack) + useBattleState phase machine + HandwritingBoard + HUD.
 * Scoring lock: resolveAttack / DAMAGE / THRESHOLDS unchanged (not 1-heart-per-hit).
 */
export function BattleScreen({ otConfig, boardSize, save, onSaveChange, hideLevelPicker = false, heartsMax = PLAYER_HEARTS_DEFAULT, demoSize = DEFAULT_DISPLAY_SIZE, gridSize = DEFAULT_DISPLAY_SIZE, visualFxEnabled = true, bossMaxHp = 90, onRequestNewDungeon }: Props) {
  const boardRef = useRef<BoardHandle>(null);
  const clearBoard = useCallback(() => {
    boardRef.current?.clear();
  }, []);

  const battle = useBattleState({
    save,
    onSaveChange,
    heartsMax,
    bossMaxHp,
    visualFxEnabled,
    clearBoard,
  });
  const {
    phase,
    stageIdx,
    floor,
    qIdx,
    hp,
    hearts,
    heartsFailed,
    victory,
    evolution,
    setEvolution,
    setBusy,
    hitKey,
    dmgAmount,
    juiceTier,
    attackPlayKey,
    boardEpoch,
    monster,
    showVictory,
    writingLocked,
    effectHit,
    partnerAttacking,
    monsterHurting,
    monsterDefeatedVisual,
    gateRef,
    saveRef,
    LEVELS,
    BOSS_FLOOR,
    goTo,
    advanceFloor,
    startStage,
    syncHeartsMax,
    runAttackSequence,
    signalPartnerAttackComplete,
  } = battle;

  useEffect(() => {
    syncHeartsMax(heartsMax);
  }, [heartsMax, syncHeartsMax]);

  const [feedback, setFeedback] = useState<Feedback>(null);
  const [juiceKey, setJuiceKey] = useState(0);
  const [toastText, setToastText] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);
  const [writeToastText, setWriteToastText] = useState<string | null>(null);
  const [writeToastKey, setWriteToastKey] = useState(0);

  const sessionIdRef = useRef(newRecordSessionId());
  const writeRowRef = useRef<HTMLDivElement>(null);
  const actionRowRef = useRef<HTMLDivElement>(null);
  const arenaFieldRef = useRef<HTMLDivElement>(null);
  const spiritRef = useRef<HTMLDivElement>(null);
  const monsterRef = useRef<HTMLDivElement>(null);
  /** Writing chrome may treat small board as compact; arena actor scale must follow viewport, not boardSize
   *  (tablet landscape hard-caps board at 320 → boardSize<380 was wrongly shrinking L2–L6 heroes to ~64px). */
  const viewNarrow = isNarrow();
  const narrow = boardSize < 380 || viewNarrow;
  const [tablet, setTablet] = useState(() => isTablet());
  const [handedness, setHandedness] = useState<WriteHandedness>(() => loadWriteHandedness());
  const [chromeTr, setChromeTr] = useState<Element | null>(null);
  useLayoutEffect(() => {
    setChromeTr(document.querySelector('.battle-overlay-tr'));
  }, []);
  const [layoutBoard, setLayoutBoard] = useState(() =>
    calcBoardSizeForLayout(
      typeof window !== 'undefined' ? window.innerWidth : 1024,
      typeof window !== 'undefined' ? window.innerHeight : 768,
      'landscape',
    ),
  );
  const { ref: writingFrameRef, fit: writingFit } = useBattleWritingFit();
  const requestedPadSize = (!tablet && !narrow)
    ? boardSize
    : (() => {
        const scaled = scaleBoardSize(layoutBoard, gridSize);
        if (tablet) return scaled;
        const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
        const landscape = vw > vh;
        const side = landscape && vh < 600 ? 0 : vw <= 500 ? 64 : 120;
        const frameX = vw <= 500 ? 36 : 44;
        return Math.min(scaled, Math.max(160, vw - frameX - side));
      })();
  const padSize = writingFit.scale > 0 ? Math.min(requestedPadSize, writingFit.maxGrid) : requestedPadSize;

  useEffect(() => {
    const sync = () => {
      const nextTablet = isTablet();
      setTablet(nextTablet);
      setLayoutBoard(calcBoardSizeForLayout(window.innerWidth, window.innerHeight, 'landscape'));
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);

  const stage = LEVELS[stageIdx];
  const target = currentBattleTarget(save.dungeon.deck, qIdx, stage.items);
  const foeHearts = monsterHeartCounts(hp, monster.maxHp);
  const heroStageLabel = save.active ? stageName(save.active, displayStage(save, save.active)) : null;
  const activeLayout: BattleLayout = 'landscape';
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const adventureScale = Math.max(vw / STAGE_ONE_NATIVE.width, vh / STAGE_ONE_NATIVE.height);
  const adventureHero = stageOneHeroSize(adventureScale, floor);
  const adventureMonster = floor === 3 ? 248 : 200;
  const inkScene = isInkSwampScene(stageIdx, activeLayout, vw, vh);
  const stageTwoOn = isStageTwoScene(stageIdx, activeLayout, vw, vh);
  const originalBgSrc = inkSwampBackground(inkScene, artSources(bgArtKey(stageIdx))[0]);
  const sectionRef = useRef<HTMLElement>(null);
  const heroKey = save.active ? `spirit:${save.active}:${displayStage(save, save.active)}` : '';
  const landingRenderKey = hitKey + boardEpoch * 1000;
  const inkLanding = useInkSwampLanding({ enabled: inkScene && !stageTwoOn, sectionRef, fieldRef: arenaFieldRef,
    heroRef: spiritRef, monsterRef,
    heroKey, floor, renderKey: landingRenderKey });
  const firstScene = useStageOneLanding({ enabled: isStageOneScene(stageIdx, activeLayout, vw, vh), sectionRef, fieldRef: arenaFieldRef,
    heroRef: spiritRef, monsterRef, heroKey, floor, renderKey: landingRenderKey });
  const secondScene = useStageTwoLanding({ enabled: stageTwoOn, sectionRef, fieldRef: arenaFieldRef,
    heroRef: spiritRef, monsterRef, heroKey, floor, renderKey: landingRenderKey });
  const stageThreeOn = isStageThreeScene(stageIdx, activeLayout, vw, vh);
  const thirdScene = useStageThreeLanding({ enabled: stageThreeOn, sectionRef, fieldRef: arenaFieldRef,
    heroRef: spiritRef, monsterRef, heroKey, floor, renderKey: landingRenderKey });
  const stageFourOn = isStageFourScene(stageIdx, activeLayout, vw, vh);
  const fourthScene = useStageFourLanding({ enabled: stageFourOn, sectionRef, fieldRef: arenaFieldRef,
    heroRef: spiritRef, monsterRef, heroKey, floor, renderKey: landingRenderKey });
  const bgSrc = stageFourBackground(fourthScene.enabled, stageThreeBackground(thirdScene.enabled, stageOneBackground(firstScene.enabled, stageTwoBackground(secondScene.enabled, originalBgSrc))));
  const firstOtter = firstScene.enabled && usesStageOneOtter(heroKey);
  const firstSlime = firstScene.enabled && usesStageOneSlime(floor);
  const baseActorLanding = firstScene.enabled ? firstScene.positions : secondScene.enabled ? secondScene.positions : inkLanding;
  const actorLanding = fourthScene.enabled ? fourthScene.positions : thirdScene.enabled ? thirdScene.positions : baseActorLanding;
  const heroLogicalSize = firstOtter ? STAGE_ONE_OTTER.width * firstScene.projection.scale : firstScene.enabled ? firstScene.heroSize : secondScene.enabled ? secondScene.heroSize : thirdScene.enabled ? thirdScene.heroSize : fourthScene.enabled ? fourthScene.heroSize : adventureHero;
  const backHero = battleHeroBackPresentation(heroKey, heroLogicalSize,
    firstOtter ? STAGE_ONE_OTTER.height * firstScene.projection.scale : undefined);
  const currentItemKey = itemKey({ mode: 'battle', levelId: stage.id, floor, itemIdx: qIdx, char: target });
  const currentItemKeyRef = useRef(currentItemKey);
  currentItemKeyRef.current = currentItemKey;

  useEffect(() => {
    const gate = gateRef.current;
    return () => {
      gate.cancel();
      battle.cancelSequence();
    };
  }, []);

  useEffect(() => {
    // Atomic floor/stage change: remounted board must show 米字格, not a blank white flash.
    // Also drop residual hit copy / write toast — otherwise 「擊中了！」sticks into the next floor / boss.
    boardRef.current?.clear();
    setFeedback(null);
    setWriteToastText(null);
    setJuiceKey((k) => k + 1); // end any lingering WriteJuice glow tied to prior tier
  }, [boardEpoch]);

  // Pre-decode current + next floor foe sheets／靜態圖 + 米字 grid-layer，令下一層／Boss 首 paint 已有墨。
  useEffect(() => {
    const floors = [floor, Math.min(floor + 1, BOSS_FLOOR)];
    for (const f of floors) {
      const key = monsterArtKey(stageIdx, f);
      const idle = idleFor(key);
      if (idle?.url) void warmSheetImage(idle.url);
      for (const src of artSources(key)) void warmSheetImage(src);
    }
    void warmSheetImage(`${BATTLE_UI_ART}grid-layer.png`);
  }, [stageIdx, floor]);

  useEffect(() => {
    if (showVictory) return;
    const run = () => keepInView(writeRowRef.current, actionRowRef.current, false);
    const raf = window.requestAnimationFrame(run);
    window.addEventListener('resize', run);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', run);
    };
  }, [stageIdx, floor, qIdx, showVictory, boardSize, padSize]);

  const attack = async () => {
    if (writingLocked || showVictory || heartsFailed || gateRef.current.busy || phase !== 'DRAWING') return;
    const strokes = boardRef.current?.getStrokes() ?? [];
    if (strokes.length === 0) {
      setFeedback((f) => (f?.kind === 'poor' ? f : { kind: 'info', text: '請先書寫' }));
      return;
    }
    const token = gateRef.current.begin();
    if (token === null) return;
    setBusy(true);
    const startKey = currentItemKeyRef.current;
    const attemptItem = { levelId: stage.id, itemIdx: qIdx, floor, char: target };
    const rawStrokes = boardRef.current?.getRawStrokes() ?? [];
    let judged: Judgement;
    let orderFree: boolean;
    try {
      const ref = await getReference(target);
      judged = judgeSubmission(strokes, ref.strokes, { orderFree: ref.orderFree, leniency: stage.leniency, boardSize: padSize, mode: 'battle' });
      orderFree = ref.orderFree;
    } catch {
      if (!gateRef.current.isCurrent(token)) return;
      gateRef.current.end(token);
      setFeedback({ kind: 'info', text: '暫時未能載入筆順，請檢查網絡後再試。' });
      setBusy(false);
      return;
    }
    if (!gateRef.current.isCurrent(token)) return;
    const tier: Tier = judged.tier;
    const hint = judged.hintText;
    if (isSameAttempt(gateRef.current.isCurrent(token), startKey, currentItemKeyRef.current)) {
      safeRecord(() =>
        recordSubmission({
          rawStrokes,
          judged,
          mode: 'battle',
          ...attemptItem,
          sessionId: sessionIdRef.current,
          canvas: {
            sizePx: padSize,
            dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
            grid: 'mi',
            inkWidthPx: otConfig.lineWidth ?? 8,
          },
          orderFree,
          leniency: stage.leniency,
        }),
      );
    }
    const sentence = feedbackSentence('battle', tier, hint);
    const battleGate = judged.battle;
    if (tier === 'poor') {
      const poorHint = battleGate?.hint;
      setFeedback({ kind: 'poor', text: poorHint ? feedbackSentence('battle', 'poor', poorHint) : '' });
      setWriteToastText(poorHint ? feedbackSentence('battle', 'poor', poorHint) : BATTLE_FEEDBACK.poor);
      setWriteToastKey((k) => k + 1);
    } else if (battleGate && !battleGate.pass) {
      const retryText = feedbackSentence('battle', 'poor', battleGate.hint ?? hint);
      setFeedback({ kind: 'poor', text: retryText });
      setWriteToastText(retryText);
      setWriteToastKey((k) => k + 1);
      window.setTimeout(() => {
        if (!gateRef.current.isCurrent(token)) return;
        clearBoard();
        gateRef.current.end(token);
        setBusy(false);
      }, AUTO_CLEAR_DELAY_MS);
      return;
    } else {
      setFeedback({ kind: tier, text: sentence });
    }
    setJuiceKey((k) => k + 1);

    // Seals / quests / SFX around judgement (damage applied later in MONSTER_HIT phase)
    if (tier === 'good') {
      playSfx('write-good');
      const stamp = stampFirstGood(target, 'battle');
      const quest = noteGoodWriting();
      let nextSave = saveRef.current;
      if (quest.coinsGained > 0) nextSave = applyQuestCoins(nextSave, quest.coinsGained);
      if (nextSave !== saveRef.current) {
        saveRef.current = nextSave;
        onSaveChange(nextSave);
      }
      const toast = stamp.isNew ? BATCH_A_TEXT.newSeal : quest.toast;
      if (toast) {
        setToastText(toast);
        setToastKey((k) => k + 1);
      }
    } else if (tier === 'okay') {
      const stamp = stampFirstOk(target, 'battle');
      if (stamp.isNew) {
        setToastText(BATCH_A_TEXT.litSeal);
        setToastKey((k) => k + 1);
      }
    }

    if (tier === 'poor') {
      // hearts updated inside runAttackSequence; surface fail copy here after
      const poorResult = await runAttackSequence({
        tier,
        token,
        monsterName: monster.name,
      });
      if (poorResult.heartsGone) {
        setFeedback({ kind: 'info', text: PROGRESS_TEXT.heartsGone });
      }
      return;
    }

    playSfx('hit');
    const clearQHolder: { toast?: string | null } = {};
    const result = await runAttackSequence({
      tier,
      token,
      monsterName: monster.name,
      onQuestClear: () => {
        const clearQ = noteClearLayer();
        clearQHolder.toast = clearQ.toast;
        return {
          toast: clearQ.toast,
          coinsGained: clearQ.coinsGained,
          apply: (s) => applyQuestCoins(s, clearQ.coinsGained),
        };
      },
    });
    if (clearQHolder.toast) {
      setToastText(clearQHolder.toast);
      setToastKey((k) => k + 1);
    }
    // Surviving hit: clear bottom feedback like legacy goTo-next-item path
    if (result.out && !result.out.defeated && result.out.damage > 0) {
      setFeedback(null);
    }
  };

  const reducedMotion =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hitJuiceOn = visualFxEnabled && !reducedMotion && (phase === 'MONSTER_HIT' || phase === 'PROJECTILE_FLY') && dmgAmount > 0;
  // During PARTNER_ATTACK dmg not yet applied — still allow arena attack class via effectHit
  const shakeOn = visualFxEnabled && !reducedMotion && phase === 'MONSTER_HIT' && dmgAmount > 0;
  const hitTier = juiceTier === 'okay' ? 'okay' : 'good';
  useLayoutEffect(() => {
    const el = arenaFieldRef.current;
    if (!el || !shakeOn) return;
    el.classList.remove('arena-hit-shake');
    void el.offsetWidth;
    el.classList.add('arena-hit-shake');
  }, [hitKey, shakeOn]);


  return (
    <section
      ref={sectionRef}
      className={`mode battle battle-ui-v2${(stageIdx === 0 || stageIdx === 1 || stageIdx === 2) ? ' stage-one-battle' : ''}${stageIdx === 4 ? ' stage-two-battle' : ''}${stageIdx === 5 ? ' haunted-battle' : ''}${firstScene.enabled ? ' stage-one-landscape' : ''}${secondScene.enabled ? ' stage-two-landscape' : ''}${thirdScene.enabled ? ' stage-three-landscape' : ''}${fourthScene.enabled ? ' stage-four-landscape' : ''}${stageIdx === 5 && activeLayout === 'landscape' && vw > vh ? ' haunted-landscape' : ''}${inkScene ? ' ink-swamp-landscape' : ''}${narrow ? ' battle-narrow' : ''}${tablet ? ' battle-tablet' : ''}${bgSrc ? ' battle-fullbleed' : ''}`}
      style={bgSrc ? { backgroundImage: `url(${bgSrc})`, ...((firstScene.enabled || secondScene.enabled || thirdScene.enabled || fourthScene.enabled) ? { backgroundPosition: `${(firstScene.enabled ? firstScene : secondScene.enabled ? secondScene : thirdScene.enabled ? thirdScene : fourthScene).projection.offsetX}px ${(firstScene.enabled ? firstScene : secondScene.enabled ? secondScene : thirdScene.enabled ? thirdScene : fourthScene).projection.offsetY}px` } : {}) } : undefined}
      aria-label={stage.name}
    >
      {!hideLevelPicker && (
        <div className="level-row">
          {LEVELS.map((l, i) => (
            <button key={l.id} className={`chip ${i === stageIdx ? 'active' : ''}`} onClick={() => startStage(i)}>
              {l.name}{save.clearedLevels.includes(l.id) ? ' ⭐' : ''}
            </button>
          ))}
        </div>
      )}

      <div className={`battle-layout dungeon-split layout-${activeLayout}`}>
        <div className="dungeon-top">
        <div className={`arena lv-${stage.artId}${bgSrc ? ' has-bg arena-bg-inherit' : ''}${monster.isBoss ? ' boss-floor' : ''}`}>
          {/* 戰鬥內隱藏關卡名／層數進化條；進度狀態仍由 dungeon state 驅動 */}
          {/* battle-hud-tray：預留 art HUD 托盤鉤（spirit＋hearts＋HP）；未有資產時透明 */}
          <div className="battle-hud-tray">
          {/* data-battle-platform-hook：對戰台 preview hook；未設 data-battle-platforms=on，唔接 final */}
          <div
            ref={arenaFieldRef}
            data-battle-platform-hook="preview-only"
            className={`arena-field arena-duel${effectHit && visualFxEnabled ? ' fx-playing' : ''}${shakeOn ? ` arena-hit-shake is-${hitTier}` : ''}`}
            data-fx-pulse={hitJuiceOn ? hitKey : undefined}
          >
            <div ref={spiritRef} style={actorLanding?.hero} className={`arena-spirit ${partnerAttacking ? 'attack' : ''}`}>
              <div className="player-hearts player-hearts-overhead battle-layout-placeholder" aria-hidden="true" role="status" aria-label={`生命 ${hearts.current} / ${hearts.max}`}>
                {Array.from({ length: hearts.max }, (_, i) => (
                  <span key={i} className={`player-heart${i < hearts.current ? '' : ' empty'}`} aria-hidden="true">
                    <HudHeart variant="hero" filled={i < hearts.current} />
                  </span>
                ))}
              </div>
              {save.active ? (
                <SpiritAvatar key={heroKey} sceneImage={backHero?.image} id={save.active} stage={displayStage(save, save.active)} size={backHero?.width ?? heroLogicalSize} equipped={save.equipped} attacking={partnerAttacking} attackPlayKey={attackPlayKey} onAttackComplete={signalPartnerAttackComplete} />
              ) : null}
              {heroStageLabel ? <BattleNameplate kind="hero" text={heroStageLabel} layoutOnly /> : null}
            </div>
            {(phase === 'PROJECTILE_FLY' || phase === 'MONSTER_HIT' || phase === 'MONSTER_DEFEAT') && visualFxEnabled && (
              <HitFxLayer
                key={`fx${hitKey}`}
                effectId={save.equipped.effect || 'normal'}
                fieldRef={arenaFieldRef}
                spiritRef={spiritRef}
                monsterRef={monsterRef}
                motion={phase === 'PROJECTILE_FLY' || phase === 'MONSTER_HIT'}
                tier={hitTier}
              />
            )}
            <div
              ref={monsterRef}
              style={actorLanding?.monster}
              className={`monster ${monster.isBoss ? 'boss' : 'minion'} ${monsterHurting ? 'hit' : ''}`}
              aria-label={monster.name}
            >
              <span className={`monster-art${monsterDefeatedVisual ? ' defeated' : ''}`} key={`foe-art-${stageIdx}-${floor}-${boardEpoch}`}>
                {firstSlime ? <img className="game-img scene-foe" src={`${STAGE_ONE_ART}slime-84.png`} width={STAGE_ONE_SLIME.width * firstScene.projection.scale} height={STAGE_ONE_SLIME.height * firstScene.projection.scale} alt={monster.name} draggable={false} /> : <GameImage artKey={monsterArtKey(stageIdx, floor)} size={firstScene.enabled ? firstScene.monsterSize : secondScene.enabled ? secondScene.monsterSize : thirdScene.enabled ? thirdScene.monsterSize : fourthScene.enabled ? fourthScene.monsterSize : adventureMonster} alt={monster.name} />}
                {monsterHurting && visualFxEnabled && (
                  <MonsterHurt levelIdx={stageIdx} floor={floor} size={firstScene.enabled ? (firstSlime ? STAGE_ONE_SLIME.width * firstScene.projection.scale : firstScene.monsterSize) : secondScene.enabled ? secondScene.monsterSize : thirdScene.enabled ? thirdScene.monsterSize : fourthScene.enabled ? fourthScene.monsterSize : adventureMonster} />
                )}
              </span>
            </div>
          </div>
          <div aria-hidden="true" className={`monster-hud battle-layout-placeholder${monster.isBoss ? ' is-boss' : ''}${dmgAmount > 0 && hitKey > 0 ? ' is-hit' : ''}`}>
            <div className="monster-hearts" role="status" aria-label="怪獸生命">
              <div className="monster-hearts-row">
                {Array.from({ length: foeHearts.max }, (_, i) => (
                  <span key={i} className={`monster-heart${i < foeHearts.filled ? '' : ' empty'}`} aria-hidden="true">
                    <HudHeart variant="monster" filled={i < foeHearts.filled} />
                  </span>
                ))}
              </div>
            </div>
            <BattleNameplate kind="monster" text={monster.name} boss={monster.isBoss} />
          </div>
          {/* Hidden original HUD boxes retain actor layout/landing measurements, not a second visible HUD. */}
          <div className="battle-status-overlay">
            {heroStageLabel && <BattleStatusCard kind="hero" name={heroStageLabel} max={hearts.max} filled={hearts.current} />}
            <BattleStatusCard kind="monster" name={monster.name} max={foeHearts.max} filled={foeHearts.filled} boss={monster.isBoss} />
          </div>
          </div>
        </div>
        </div>

        <div ref={writingFrameRef} className="dungeon-bottom writing-frame writing-frame-wood">
        <div className="battle-writing-fit" style={{
          width: writingFit.width || '100%', height: writingFit.height || '100%',
          '--battle-grid-x': `${(handedness === 'left' ? writingFit.gridLeftX : writingFit.gridRightX) + (writingFit.gridSlot - padSize) / 2}px`,
          '--battle-grid-y': `${writingFit.gridY + (writingFit.gridSlot - padSize) / 2}px`,
          '--battle-pad-size': `${padSize}px`,
          '--battle-card-x': `${(handedness === 'left' ? writingFit.cardRightX : writingFit.cardLeftX) + (writingFit.cardSlotWidth - writingFit.cardWidth) / 2}px`,
          '--battle-card-y': `${writingFit.cardY}px`,
          '--battle-card-width': `${writingFit.cardWidth}px`, '--battle-card-height': `${writingFit.cardHeight}px`,
          '--battle-card-font': `${Math.min(12, writingFit.cardWidth * .12)}px`,
          '--battle-ui-scale': writingFit.scale,
        } as CSSProperties}>
        <BattleLayerArt layer="parchment" />
        <BattleLayerArt layer="frame" />
        <div className="writing-frame-inner writing-panel">
          {heartsFailed && phase === 'DRAWING' ? (
            <div className="victory hearts-fail" role="dialog" aria-label="生命用完">
              <div className="victory-title celebrate">{PROGRESS_TEXT.heartsGone}</div>
              <div className="action-row">
                <button type="button" className="btn green big" onClick={() => goTo(stageIdx, 0, 0)}>
                  {PROGRESS_TEXT.heartsRetry}
                </button>
              </div>
            </div>
          ) : showVictory ? (
            <div className="victory">
              <div className="victory-title">
                {victory && (victory.levelCleared ? PROGRESS_TEXT.bossDefeated(victory.monsterName) : PROGRESS_TEXT.minionDefeated(victory.monsterName))}
              </div>
              {victory?.levelCleared && (
                <>
                  <div className="reward-row">
                    <span className="reward xp">{PROGRESS_TEXT.clearGain(victory.reward.quarters / QUARTERS_PER_CLEAR)}</span>
                    {victory.reward.coins > 0 && (
                      <span className="reward coin">
                        {hasFinalArt() ? <CoinSpin size={30} /> : null}
                        {hasFinalArt() ? PROGRESS_TEXT.coinGain(victory.reward.coins).replace(/^🪙\s*/u, '') : PROGRESS_TEXT.coinGain(victory.reward.coins)}
                      </span>
                    )}
                  </div>
                  {save.active && <EvolutionMeterView save={save} id={save.active} />}
                </>
              )}
              <div className="action-row">
                {!victory?.levelCleared ? (
                  <button className="btn green big" onClick={() => { setFeedback(null); setWriteToastText(null); advanceFloor(); }}>
                    {floor + 1 === BOSS_FLOOR ? '👑 挑戰 Boss ➡️' : PROGRESS_TEXT.nextFloor}
                  </button>
                ) : (
                  <>
                    <button className="btn gray" onClick={() => onRequestNewDungeon ? onRequestNewDungeon(stageIdx) : goTo(stageIdx, 0, 0)}>
                      🔁 再玩一次
                    </button>
                    {stageIdx < LEVELS.length - 1 ? (
                      <button className="btn green big" onClick={() => onRequestNewDungeon ? onRequestNewDungeon(stageIdx + 1) : goTo(stageIdx + 1, 0, 0)}>
                        下一關 ➡️
                      </button>
                    ) : (
                      <div className="celebrate">{PROGRESS_TEXT.allCleared}</div>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* beauty：寫字手掣 portal → battle-overlay-tr（全螢幕掣左側）；預設右手＝示範左 */}
              {chromeTr && createPortal(
                <div className="write-handedness battle-ui-v2-hands" style={{ backgroundImage: `url(${BATTLE_UI_ART}v1d-hand-${handedness}.png)` }} role="group" aria-label="寫字手">
                  <span className="write-handedness-label">寫字手</span>
                  <button
                    type="button"
                    className={`write-hand-btn${handedness === 'left' ? ' is-active' : ''}`}
                    aria-pressed={handedness === 'left'}
                    onClick={() => {
                      setHandedness('left');
                      saveWriteHandedness('left');
                    }}
                  >
                    <span className="battle-control-label">左手</span>
                  </button>
                  <button
                    type="button"
                    className={`write-hand-btn${handedness === 'right' ? ' is-active' : ''}`}
                    aria-pressed={handedness === 'right'}
                    onClick={() => {
                      setHandedness('right');
                      saveWriteHandedness('right');
                    }}
                  >
                    <span className="battle-control-label">右手</span>
                  </button>
                </div>,
                chromeTr,
              )}
              {/* writeStackRef：格 + 評語；攻擊掣喺寫字藍框底（in-flow） */}
              <div className="write-stack" ref={writeRowRef}>
              <div className={`write-row write-hand-${handedness}`}>
                <BattleDemoCard target={target} size={Math.min(battleDemoPx(demoSize, narrow), writingFit.cardWidth > 0 ? writingFit.cardWidth * .84 : 64)} />

                {/* 評分 / 自動清格期間鎖住格仔：唔會寫咗一半俾自動清格清走 */}
                <WriteJuice tier={juiceTier} pulseKey={juiceKey} visualFxEnabled={visualFxEnabled}>
                <div className={`board-lock ${writingLocked ? 'locked' : ''}`} aria-busy={writingLocked}>
                <HandwritingBoard
                  key={`board-${boardEpoch}-${floor}-${stageIdx}`}
                  ref={boardRef}
                  mode="combat"
                  gridType="mi"
                  combatGridArt
                  showTracingGuide={false}
                  showStrokeOrderDemo={false}
                  otConfig={otConfig}
                  targetChar={target}
                  size={padSize}
                />
                {/* OT wrong-feedback：toast 掛 board-lock，翻轉後仍置中米字格 */}
                <SoftToast text={writeToastText} pulseKey={writeToastKey} placement="write-center" />
                </div>
                </WriteJuice>
              </div>

              <div className={`feedback ${feedback ? feedback.kind : ''}`} role="status">
                {feedback?.text ?? ''}
              </div>
              </div>

              <div className="action-row write-btn-tray" ref={actionRowRef} aria-label="書寫操作托盤">
                <button type="button" className="btn btn-write-again tray-slot tray-slot-erase btn-wood-hook" onClick={() => { boardRef.current?.clear(); setFeedback(null); }} disabled={writingLocked}>
                  <span className="battle-control-label">再寫一次</span>
                </button>
                <button type="button" className="btn btn-attack tray-slot tray-slot-attack btn-wood-hook" onClick={attack} disabled={writingLocked}>
                  <span className="battle-control-label">攻擊</span>
                </button>
              </div>
            </>
          )}
        </div>
        </div>
        </div>
      </div>

      {evolution && save.active && <EvolutionOverlay id={save.active} from={evolution.from} stage={evolution.to} onClose={() => setEvolution(null)} />}
      <SoftToast text={toastText} pulseKey={toastKey} />
    </section>
  );
}
