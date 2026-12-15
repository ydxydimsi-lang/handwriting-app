import { useEffect, useRef, useState } from 'react';
import { HandwritingBoard } from './HandwritingBoard';
import type { BoardHandle, OTConfig } from './HandwritingBoard';
import { LEVELS } from './levels';
import { getGuide } from './charGuide';
import { getReference } from './strokeData';
import type { Tier } from './scoring';
import { judgeSubmission } from './childJudge';
import { newRecordSessionId, recordSubmission } from './records/recorder';
import { isSameAttempt, itemKey, safeRecord } from './records/recordGuard';
import type { Judgement } from './judge';
import { feedbackSentence, BATCH_A_TEXT } from './feedback';
import { WriteJuice, SoftToast } from './WriteJuice';
import { stampFirstGood, stampFirstOk } from './sealAlbum';
import { playSfx } from './audio';
import { noteGoodWriting, notePracticeGroup, applyQuestCoins } from './dailyQuests';
import { TargetGlyph } from './TargetGlyph';
import { PROGRESS_TEXT } from './feedback';
import { PRACTICE_DAILY_QUARTER_CAP, PRACTICE_ROUND_SIZE, practiceQuartersToday, recordPracticeSuccess, type SaveData } from './progression';
import { createAttackGate } from './attackGate';
import { clearPlan } from './battleRules';
import { keepInView } from './keepInView';
import { DEFAULT_DISPLAY_SIZE, practiceDemoPx, type DisplaySize } from './displaySize';
import {
  STRUCTURE_FILTERS,
  filterByStructure,
  structureOf,
  structureGlobalCount,
  type StructureFilterId,
} from './structureFilter';

interface Props {
  otConfig: OTConfig;
  boardSize: number;
  /** 進度存檔 (書寫練習進度)；冇就唔計進度 */
  save?: SaveData;
  onSaveChange?: (s: SaveData) => void;
  /** 描紅輪廓／淺色字（大人設定「減少輔助」時 false）；預設 true */
  showTracingGuide?: boolean;
  /** 筆順示範掣同播放（大人設定「減少輔助」時 false）；預設 true */
  showStrokeOrderDemo?: boolean;
  /** 示範／目標字大小（大人設定；預設中） */
  demoSize?: DisplaySize;
  /** 由選關卡進入時指定起始關（例如筆劃學堂 T1s = 3） */
  initialLevelIdx?: number;
  /** 由選關卡進入時隱藏頂部關卡 chip */
  hideLevelPicker?: boolean;
}

/** text：小朋友見到嘅唯一一句 (結果 + OT 提示合併，見 feedbackSentence) */
type Feedback = { kind: Tier | 'info'; text: string } | null;

/** 書寫練習模式：米字格 + 描紅 + 圖畫意思 + 筆順示範 */
export function PracticeMode({ otConfig, boardSize, save, onSaveChange, showTracingGuide = true, showStrokeOrderDemo = true, demoSize = DEFAULT_DISPLAY_SIZE, initialLevelIdx, hideLevelPicker = false }: Props) {
  const [levelIdx, setLevelIdx] = useState(() =>
    typeof initialLevelIdx === 'number' && initialLevelIdx >= 0 && initialLevelIdx < LEVELS.length ? initialLevelIdx : 5,
  ); // 預設獨體字（T3）；選關卡可指定（如 T1s）
  const [index, setIndex] = useState(0);
  const [demoSpeed, setDemoSpeed] = useState(1);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [checking, setChecking] = useState(false);
  const [reward, setReward] = useState<{ kind: 'xp' | 'cap'; text: string } | null>(null);
  const [juiceTier, setJuiceTier] = useState<Tier | null>(null);
  const [juiceKey, setJuiceKey] = useState(0);
  const [toastText, setToastText] = useState<string | null>(null);
  const [toastKey, setToastKey] = useState(0);
  const [structFilter, setStructFilter] = useState<StructureFilterId | null>(null);
  const boardRef = useRef<BoardHandle>(null);
  const saveRef = useRef(save);
  saveRef.current = save;
  // 同步鎖 (防 double-tap 交兩次)
  const gateRef = useRef(createAttackGate());
  // 寫字紀錄：每次入練習模式一個 sessionId（unmount 再入會新）
  const sessionIdRef = useRef(newRecordSessionId());
  useEffect(() => {
    if (typeof initialLevelIdx === 'number' && initialLevelIdx >= 0 && initialLevelIdx < LEVELS.length) {
      setLevelIdx(initialLevelIdx);
      setIndex(0);
      setFeedback(null);
    }
  }, [initialLevelIdx]);

  // 窄畫面：寫字格 + 「寫好了」掣自動保持喺畫面入面
  const boardWrapRef = useRef<HTMLDivElement>(null);
  const actionRowRef = useRef<HTMLDivElement>(null);

  const level = LEVELS[levelIdx];
  const levelHasStructure = level.items.some((t) => structureOf(t) != null);
  const items = filterByStructure(level.items, levelHasStructure ? structFilter : null);
  const safeIndex = items.length === 0 ? 0 : Math.min(index, items.length - 1);
  const target = items[safeIndex] ?? level.items[0];
  const guide = getGuide(target);
  const isLast = items.length === 0 || safeIndex >= items.length - 1;
  const isStrokeIntro = level.key === 'T1s';
  const visibleStructFilters = STRUCTURE_FILTERS.filter(
    (f) => f.id !== 'pin' || structureGlobalCount('pin') > 0,
  );
  // 而家顯示緊嘅字身份：寫紀錄前比對，轉咗字就唔寫舊字
  const currentItemKey = itemKey({ mode: 'practice', levelId: level.id, itemIdx: safeIndex, char: target });
  const currentItemKeyRef = useRef(currentItemKey);
  currentItemKeyRef.current = currentItemKey;

  // 轉字 / 轉 level / 離開畫面：取消未完成嘅檢查
  useEffect(() => {
    const gate = gateRef.current;
    return () => {
      gate.cancel();
      setChecking(false);
    };
  }, [target, levelIdx]);

  useEffect(() => {
    const run = () => keepInView(boardWrapRef.current, actionRowRef.current, false);
    const raf = window.requestAnimationFrame(run);
    window.addEventListener('resize', run);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', run);
    };
  }, [target, levelIdx, boardSize]);

  const selectLevel = (i: number) => {
    setLevelIdx(i);
    setIndex(0);
    setStructFilter(null); // 永遠由最易嘅第一個開始
    setFeedback(null);
  };

  const go = (delta: number) => {
    setIndex((i) => Math.min(Math.max(items.length - 1, 0), Math.max(0, i + delta)));
    setFeedback(null);
  };

  const check = async () => {
    if (gateRef.current.busy) return;
    const strokes = boardRef.current?.getStrokes() ?? [];
    if (strokes.length === 0) {
      // 啱啱「差少少」自動清咗格：保留嗰句 (佢已經叫小朋友再寫)，唔好同「請先書寫」交替閃
      setFeedback((f) => (f?.kind === 'poor' ? f : { kind: 'info', text: '請先書寫' }));
      return;
    }
    const token = gateRef.current.begin();
    if (token === null) return; // double-tap 第二下：唔理
    setChecking(true);
    // 交卷嗰刻：記低字身份 + 原始筆畫
    const startKey = currentItemKeyRef.current;
    const attemptItem = { levelId: level.id, itemIdx: index, char: target };
    const rawStrokes = boardRef.current?.getRawStrokes() ?? [];
    try {
      let judged: Judgement;
      let orderFree: boolean;
      // 評分 try：只包載入筆順 + 判斷 (紀錄唔喺入面)
      try {
        const ref = await getReference(target);
        if (!gateRef.current.isCurrent(token)) return; // 等緊期間轉咗字
        // 字形判斷 + OT；練習模式唔因難度改 tier
        judged = judgeSubmission(strokes, ref.strokes, { orderFree: ref.orderFree, leniency: level.leniency, boardSize, mode: 'practice' });
        orderFree = ref.orderFree;
      } catch {
        setFeedback({ kind: 'info', text: '暫時未能載入筆順，請檢查網絡後再試。' });
        return;
      }
      const tier = judged.tier;
      // 寫字紀錄：自己嘅 try/catch (safeRecord)，失敗都唔影響遊戲；只寫仍然係同一個字嘅交卷
      if (isSameAttempt(gateRef.current.isCurrent(token), startKey, currentItemKeyRef.current)) {
        safeRecord(() =>
          recordSubmission({
            rawStrokes,
            judged,
            mode: 'practice',
            ...attemptItem,
            sessionId: sessionIdRef.current,
            canvas: {
              sizePx: boardSize,
              dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
              grid: 'mi',
              inkWidthPx: otConfig.lineWidth ?? 8,
            },
            orderFree,
            leniency: level.leniency,
          }),
        );
      }
      setFeedback({ kind: tier, text: feedbackSentence('practice', tier, judged.hintText) });
      setJuiceTier(tier);
      setJuiceKey((k) => k + 1);
      if (clearPlan(tier).clearNow) {
        // 寫得未夠好：即刻清格再寫一次。唔再等 900ms：之前延遲清格會清走小朋友啱啱開始寫嘅
        // 新筆畫 (測試報告 r3 第 2 項)
        boardRef.current?.clear();
      } else if (saveRef.current && onSaveChange) {
        // 書寫練習進度：一組 5 個字 = +¼ 次通關，每日最多 ½ (唔會即場進化)
        const r = recordPracticeSuccess(saveRef.current, target, new Date());
        let nextSave = r.save;
        let toast: string | null = null;
        // playtest：首次「一般」淡燈；首次「好」蓋章＋每日任務
        if (tier === 'good') {
          playSfx('write-good');
          const stamp = stampFirstGood(target, 'practice');
          const quest = noteGoodWriting();
          if (quest.coinsGained > 0) nextSave = applyQuestCoins(nextSave, quest.coinsGained);
          toast = stamp.isNew ? BATCH_A_TEXT.newSeal : quest.toast;
        } else if (tier === 'okay') {
          const stamp = stampFirstOk(target, 'practice');
          if (stamp.isNew) toast = BATCH_A_TEXT.litSeal;
        }
        if (r.setCompleted) {
          const pq = notePracticeGroup();
          if (pq.coinsGained > 0) nextSave = applyQuestCoins(nextSave, pq.coinsGained);
          if (pq.toast) toast = pq.toast;
        }
        onSaveChange(nextSave);
        // 同步更新 ref：下一下 (未 re-render) 都用最新存檔
        saveRef.current = nextSave;
        if (toast) {
          setToastText(toast);
          setToastKey((k) => k + 1);
        }
        if (r.quartersGained > 0) setReward({ kind: 'xp', text: PROGRESS_TEXT.practiceSet });
        else if (r.capReached) setReward({ kind: 'cap', text: PROGRESS_TEXT.practiceCap });
        else if (r.alreadyCounted) setReward({ kind: 'cap', text: PROGRESS_TEXT.practiceAlreadyCounted });
        else setReward(null);
      } else if (tier === 'good' || tier === 'okay') {
        // 無存檔時仍可著燈／蓋章／計每日任務（本機）
        let toast: string | null = null;
        if (tier === 'good') {
          playSfx('write-good');
          const stamp = stampFirstGood(target, 'practice');
          const quest = noteGoodWriting();
          toast = stamp.isNew ? BATCH_A_TEXT.newSeal : quest.toast;
        } else {
          const stamp = stampFirstOk(target, 'practice');
          if (stamp.isNew) toast = BATCH_A_TEXT.litSeal;
        }
        if (toast) {
          setToastText(toast);
          setToastKey((k) => k + 1);
        }
      }
    } finally {
      if (gateRef.current.isCurrent(token)) {
        gateRef.current.end(token);
        setChecking(false);
      }
    }
  };

  return (
    <section className={`mode practice${isStrokeIntro ? ' stroke-intro' : ''}`}>
      {!hideLevelPicker && (
      <div className="level-row">
        {LEVELS.map((l, i) => (
          <button key={l.id} className={`chip ${i === levelIdx ? 'active' : ''}`} onClick={() => selectLevel(i)}>
            {l.key === 'T1s' ? '認識筆劃練習' : l.name}
          </button>
        ))}
      </div>
      )}

      {levelHasStructure && (
        <div className="level-row struct-row" role="tablist" aria-label="按結構篩選">
          <button
            type="button"
            className={`chip ${structFilter === null ? 'active' : ''}`}
            onClick={() => { setStructFilter(null); setIndex(0); }}
          >
            全部結構
          </button>
          {visibleStructFilters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`chip ${structFilter === f.id ? 'active' : ''}`}
              onClick={() => { setStructFilter(f.id); setIndex(0); }}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      <div className="progress">
        {isStrokeIntro ? '認識筆劃練習' : level.name}－進度：{items.length === 0 ? 0 : safeIndex + 1} / {items.length}
      </div>

      <div className="picture-card">
        <div className="picture" aria-hidden="true">{guide.picture}</div>
        <div className="picture-text">
          <div className="picture-word">
            <TargetGlyph target={target} size={practiceDemoPx(demoSize)} />
            <span className={isStrokeIntro ? 'stroke-name' : undefined}>{guide.word}</span>
          </div>
          {guide.meaning && <div className="picture-meaning">{guide.meaning}</div>}
        </div>
      </div>

      {showStrokeOrderDemo && (
      <div className="demo-row">
        <label>
          播放速度：
          <select value={demoSpeed} onChange={(e) => setDemoSpeed(Number(e.target.value))}>
            <option value={0.5}>慢速 (0.5x)</option>
            <option value={1}>正常 (1.0x)</option>
            <option value={2}>快速 (2.0x)</option>
          </select>
        </label>
        <button className="btn blue" onClick={() => boardRef.current?.playDemo()}>
          ▶️ 查看筆順
        </button>
      </div>
      )}

      <WriteJuice tier={juiceTier} pulseKey={juiceKey}>
      <div ref={boardWrapRef} className={`board-lock ${checking ? 'locked' : ''}`} aria-busy={checking}>
      <HandwritingBoard
        ref={boardRef}
        mode="practice"
        gridType="mi"
        otConfig={otConfig}
        targetChar={target}
        demoSpeed={demoSpeed}
        size={boardSize}
        showTracingGuide={showTracingGuide}
        showStrokeOrderDemo={showStrokeOrderDemo}
        onStrokesChange={() => setFeedback((f) => (f?.kind === 'info' ? null : f))}
      />
      </div>
      </WriteJuice>

      <div className={`feedback ${feedback ? feedback.kind : ''}`} role="status">
        {feedback?.text ?? (showTracingGuide ? '請跟著淺色字慢慢書寫，寫完請按「寫好了」' : '請在格內書寫，寫完請按「寫好了」')}
      </div>

      {save && (
        <div className="practice-round" aria-label={PROGRESS_TEXT.practiceRound}>
          <span>{PROGRESS_TEXT.practiceRound}</span>
          {Array.from({ length: PRACTICE_ROUND_SIZE }, (_, i) => (
            <span key={i} className={`round-dot ${i < save.practice.roundTargets.length ? 'on' : ''}`}>{i < save.practice.roundTargets.length ? '⭐' : '○'}</span>
          ))}
          <span className="practice-today" aria-label={PROGRESS_TEXT.practiceToday}>
            {PROGRESS_TEXT.practiceToday}
            {Array.from({ length: PRACTICE_DAILY_QUARTER_CAP }, (_, i) => (
              <span key={i} className={`today-slot ${i < practiceQuartersToday(save, new Date()) ? 'on' : ''}`} />
            ))}
          </span>
        </div>
      )}
      {reward && <div className={`practice-reward ${reward.kind}`} role="status">{reward.text}</div>}

      <div className="action-row" ref={actionRowRef}>
        <button className="btn gray" onClick={() => { boardRef.current?.clear(); setFeedback(null); }} disabled={checking}>
          🧽 再寫一次
        </button>
        <button className="btn green" onClick={check} disabled={checking}>
          ✅ 寫好了
        </button>
      </div>

      <div className="nav-row">
        <button className="btn nav" onClick={() => go(-1)} disabled={index === 0}>
          ⬅️ 上一字
        </button>
        <button className="btn nav" onClick={() => go(1)} disabled={isLast}>
          下一字 ➡️
        </button>
      </div>
      {isLast && feedback && feedback.kind !== 'poor' && feedback.kind !== 'info' && (
        <div className="celebrate">🎉 恭喜你，完成了這個關卡的所有字！</div>
      )}
      <SoftToast text={toastText} pulseKey={toastKey} />
    </section>
  );
}
