import { useCallback, useRef, useState } from 'react';
import { clearPlan, resolveAttack, AUTO_CLEAR_DELAY_MS } from './battleRules';
import { createAttackGate } from './attackGate';
import { BOSS_FLOOR, LEVELS, type PlayerHeartsMax } from './levels';
import { fullHearts, heartsAfterTier, isOutOfHearts, type HeartState } from './playerHearts';
import { ATTACK_FRAMES, ATTACK_FRAME_MS, FX_SHEET } from './gameAssets';
import type { Tier } from './scoring';
import {
  applyDefeat,
  floorMonster,
  moveTo,
  type EvolutionStage,
  type Reward,
  type SaveData,
} from './progression';

/** Strict battle phases — shared by every L1–L6 minion/boss path. */
export type BattlePhase =
  | 'DRAWING'
  | 'PARTNER_ATTACK'
  | 'PROJECTILE_FLY'
  | 'MONSTER_HIT'
  | 'MONSTER_DEFEAT'
  | 'STAGE_CLEAR';

export interface Victory {
  reward: Reward;
  levelCleared: boolean;
  monsterName: string;
}

export function battleFloorMonster(levelIdx: number, floor: number, bossMaxHp: number) {
  const m = floorMonster(levelIdx, floor);
  if (!m.isBoss) return m;
  return { ...m, maxHp: bossMaxHp === 180 ? 180 : 90 };
}

function waitMs(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('aborted', 'AbortError'));
      return;
    }
    const t = window.setTimeout(() => resolve(), ms);
    const onAbort = () => {
      window.clearTimeout(t);
      reject(new DOMException('aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export interface UseBattleStateArgs {
  save: SaveData;
  onSaveChange: (s: SaveData) => void;
  heartsMax: PlayerHeartsMax;
  bossMaxHp: number;
  visualFxEnabled: boolean;
  clearBoard: () => void;
}

/**
 * Battle state machine for ALL dungeon levels (L1–L6).
 * Owns phase, HP, hearts, floor transitions. Does NOT change resolveAttack / DAMAGE math.
 */
export function useBattleState({
  save,
  onSaveChange,
  heartsMax,
  bossMaxHp,
  visualFxEnabled,
  clearBoard,
}: UseBattleStateArgs) {
  const [phase, setPhase] = useState<BattlePhase>('DRAWING');
  const [stageIdx, setStageIdx] = useState(save.dungeon.levelIdx);
  const [floor, setFloor] = useState(save.dungeon.floor);
  const [qIdx, setQIdx] = useState(save.dungeon.itemIdx);
  const [hp, setHp] = useState(() => battleFloorMonster(save.dungeon.levelIdx, save.dungeon.floor, bossMaxHp).maxHp);
  const [hearts, setHearts] = useState<HeartState>(() => fullHearts(heartsMax));
  const [heartsFailed, setHeartsFailed] = useState(false);
  const [victory, setVictory] = useState<Victory | null>(null);
  const [evolution, setEvolution] = useState<{ from: EvolutionStage; to: EvolutionStage } | null>(null);
  const [busy, setBusy] = useState(false);
  const [hitKey, setHitKey] = useState(0);
  const [dmgAmount, setDmgAmount] = useState(0);
  const [juiceTier, setJuiceTier] = useState<Tier | null>(null);
  const [attackPlayKey, setAttackPlayKey] = useState(0);
  /** Board remount key — bump on floor/stage change so 米字格 redraws after dialog closes. */
  const [boardEpoch, setBoardEpoch] = useState(0);

  const gateRef = useRef(createAttackGate());
  const saveRef = useRef(save);
  saveRef.current = save;
  const abortRef = useRef<AbortController | null>(null);
  const partnerDoneRef = useRef<(() => void) | null>(null);

  const monster = battleFloorMonster(stageIdx, floor, bossMaxHp);
  /** Victory dialog only in STAGE_CLEAR — never while attack FX still running. */
  const showVictory = phase === 'STAGE_CLEAR';
  const showHeartsFail = heartsFailed && phase === 'DRAWING';
  const writingLocked = phase !== 'DRAWING' || busy || heartsFailed;
  const effectHit =
    phase === 'PARTNER_ATTACK' ||
    phase === 'PROJECTILE_FLY' ||
    phase === 'MONSTER_HIT' ||
    phase === 'MONSTER_DEFEAT';
  const partnerAttacking = phase === 'PARTNER_ATTACK';
  const projectileFlying = phase === 'PROJECTILE_FLY';
  const monsterHurting = phase === 'MONSTER_HIT' || phase === 'MONSTER_DEFEAT';
  const monsterDefeatedVisual = phase === 'MONSTER_DEFEAT' || phase === 'STAGE_CLEAR';

  const cancelSequence = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    partnerDoneRef.current?.();
    partnerDoneRef.current = null;
    gateRef.current.cancel();
  }, []);

  const signalPartnerAttackComplete = useCallback(() => {
    const done = partnerDoneRef.current;
    partnerDoneRef.current = null;
    done?.();
  }, []);

  const waitPartnerAttack = useCallback(
    (signal: AbortSignal) => {
      const fallback = ATTACK_FRAMES * ATTACK_FRAME_MS + 50;
      return new Promise<void>((resolve, reject) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          partnerDoneRef.current = null;
          resolve();
        };
        partnerDoneRef.current = finish;
        const t = window.setTimeout(finish, fallback);
        const onAbort = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(t);
          partnerDoneRef.current = null;
          reject(new DOMException('aborted', 'AbortError'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
      });
    },
    [],
  );

  const goTo = useCallback(
    (level: number, fl: number, item: number, opts?: { freshDeck?: boolean }) => {
      cancelSequence();
      const next = moveTo(saveRef.current, level, fl, item, opts);
      setStageIdx(level);
      setFloor(fl);
      setQIdx(next.dungeon.itemIdx);
      setHp(battleFloorMonster(level, fl, bossMaxHp).maxHp);
      setHearts(fullHearts(heartsMax));
      setHeartsFailed(false);
      setVictory(null);
      setEvolution(null);
      setDmgAmount(0);
      setJuiceTier(null);
      setBusy(false);
      setBoardEpoch((n) => n + 1);
      setPhase('DRAWING');
      onSaveChange(next);
      // Clear ink after state committed so grid is ready when dialog closes.
      queueMicrotask(() => clearBoard());
    },
    [bossMaxHp, heartsMax, onSaveChange, cancelSequence, clearBoard],
  );

  /** 「挑戰 Boss」／下一層：same dungeon path for every level — load foe on stage, not lobby. */
  const advanceFloor = useCallback(() => {
    goTo(stageIdx, floor + 1, 0, { freshDeck: false });
  }, [goTo, stageIdx, floor]);

  const challengeBoss = advanceFloor;

  const retryStage = useCallback(() => {
    goTo(stageIdx, 0, 0);
  }, [goTo, stageIdx]);

  const startStage = useCallback(
    (i: number) => {
      goTo(i, 0, 0);
    },
    [goTo],
  );

  const syncHeartsMax = useCallback(
    (max: PlayerHeartsMax) => {
      setHearts(fullHearts(max));
      setHeartsFailed(false);
    },
    [],
  );

  /**
   * After judgement: run phase sequence for damaging hits.
   * Uses existing resolveAttack (DAMAGE.good / okay / poor) — never flat 1-heart.
   */
  const runAttackSequence = useCallback(
    async (args: {
      tier: Tier;
      token: number;
      monsterName: string;
      onAfterJudgement?: (tier: Tier) => void;
      onQuestClear?: () => { toast?: string | null; coinsGained: number; apply: (s: SaveData) => SaveData };
    }) => {
      const { tier, token, monsterName } = args;
      const out = resolveAttack(hp, tier);
      setHitKey((k) => k + 1);
      setJuiceTier(tier);
      args.onAfterJudgement?.(tier);

      if (tier === 'poor') {
        setDmgAmount(0);
        let heartsGone = false;
        setHearts((prev) => {
          const next = heartsAfterTier(prev, tier);
          heartsGone = isOutOfHearts(next);
          if (heartsGone) setHeartsFailed(true);
          return next;
        });
        const plan = clearPlan(tier);
        clearBoard();
        gateRef.current.end(token);
        setBusy(false);
        setPhase('DRAWING');
        return { out, plan, heartsGone };
      }

      // Damaging / okay-good path
      if (out.damage <= 0) {
        // good/okay with 0 damage shouldn't happen with current DAMAGE, but stay safe
        clearBoard();
        gateRef.current.end(token);
        setBusy(false);
        setPhase('DRAWING');
        return { out, plan: clearPlan(tier) };
      }

      const ac = new AbortController();
      abortRef.current = ac;
      const { signal } = ac;

      try {
        if (visualFxEnabled) {
          setAttackPlayKey((k) => k + 1);
          setPhase('PARTNER_ATTACK');
          await waitPartnerAttack(signal);

          setPhase('PROJECTILE_FLY');
          await waitMs(FX_SHEET.flightTravelMs, signal);

          setPhase('MONSTER_HIT');
          setHp(out.newHp);
          setDmgAmount(out.damage);
          // Brief hit hold (impact / flash)
          await waitMs(Math.min(400, FX_SHEET.hitVisibleMs - FX_SHEET.flightTravelMs), signal);
        } else {
          setPhase('MONSTER_HIT');
          setHp(out.newHp);
          setDmgAmount(out.damage);
          await waitMs(120, signal);
        }

        if (out.defeated) {
          setPhase('MONSTER_DEFEAT');
          const r = applyDefeat(saveRef.current, stageIdx, floor, qIdx + 1);
          let nextSave = r.save;
          if (args.onQuestClear) {
            const q = args.onQuestClear();
            if (q.coinsGained > 0) nextSave = q.apply(nextSave);
          }
          saveRef.current = nextSave;
          onSaveChange(nextSave);
          if (r.evolvedTo && r.evolvedFrom) {
            setEvolution({ from: r.evolvedFrom, to: r.evolvedTo });
          }
          setVictory({ reward: r.reward, levelCleared: r.levelCleared, monsterName });
          await waitMs(visualFxEnabled ? 280 : 80, signal);
          clearBoard();
          gateRef.current.end(token);
          setBusy(false);
          setPhase('STAGE_CLEAR');
        } else {
          // Survive: clear board, maybe advance item, back to DRAWING
          const plan = clearPlan(tier);
          // Phase sequence already waited ~attack+flight+hit; only pad if shorter than legacy delay
          const elapsedTarget = ATTACK_FRAMES * ATTACK_FRAME_MS + FX_SHEET.flightTravelMs + 200;
          const pad = Math.max(0, (plan.delayMs || AUTO_CLEAR_DELAY_MS) - elapsedTarget);
          if (pad > 0) await waitMs(pad, signal);
          clearBoard();
          if (out.advanceItem) {
            const next = moveTo(saveRef.current, stageIdx, floor, qIdx + 1, { freshDeck: false });
            setQIdx(next.dungeon.itemIdx);
            onSaveChange(next);
          }
          gateRef.current.end(token);
          setBusy(false);
          setPhase('DRAWING');
        }
      } catch (e) {
        if ((e as DOMException)?.name === 'AbortError') {
          return { out, plan: clearPlan(tier) };
        }
        throw e;
      } finally {
        if (abortRef.current === ac) abortRef.current = null;
      }
      return { out, plan: clearPlan(tier) };
    },
    [
      hp,
      visualFxEnabled,
      waitPartnerAttack,
      stageIdx,
      floor,
      qIdx,
      onSaveChange,
      clearBoard,
    ],
  );

  return {
    phase,
    setPhase,
    stageIdx,
    floor,
    qIdx,
    hp,
    hearts,
    heartsFailed,
    setHeartsFailed,
    victory,
    evolution,
    setEvolution,
    busy,
    setBusy,
    hitKey,
    setHitKey,
    dmgAmount,
    juiceTier,
    setJuiceTier,
    attackPlayKey,
    boardEpoch,
    monster,
    showVictory,
    showHeartsFail,
    writingLocked,
    effectHit,
    partnerAttacking,
    projectileFlying,
    monsterHurting,
    monsterDefeatedVisual,
    gateRef,
    saveRef,
    LEVELS,
    BOSS_FLOOR,
    goTo,
    advanceFloor,
    challengeBoss,
    retryStage,
    startStage,
    syncHeartsMax,
    runAttackSequence,
    signalPartnerAttackComplete,
    cancelSequence,
  };
}
