import { BattleLayerArt } from './BattleUi';
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, Ref } from 'react';
import HanziWriter from 'hanzi-writer';
import { CUSTOM_GUIDES } from './shapes';
import { densifyForRender, fillFreehandStroke } from './strokeSmooth';
import { hanziWriterLoader } from './strokeData';
import type { StrokePoints } from './scoring';

// ==========================================
// 1. 類型定義 (Types & Interfaces)
// ==========================================

export type GridType = 'mi' | 'nine' | 'tian' | 'blank';
/** practice = 印寫 (有描紅 + 筆順示範)；combat = 抄寫 (空白格，冇提示) */
export type BoardMode = 'practice' | 'combat';

export interface Point {
  x: number;
  y: number;
  time: number;
  pressure?: number;
}

export type Stroke = Point[];

/** 原始筆畫 (寫字紀錄用)：canvas CSS px + e.timeStamp (單調時鐘 ms) + pressure，連每筆嘅 pointerType */
export interface RawStroke {
  pointerType: string; // 'pen' | 'touch' | 'mouse' (瀏覽器原值)
  points: Point[];
}

export interface OTConfig {
  visualCuesEnabled: boolean; // 預留：起筆提示
  themeContrast: 'standard' | 'high-contrast'; // 對比度模式
  lineWidth?: number; // 筆畫線寬
  minStrokeLength?: number; // 雜訊過濾閥值
}

export interface BoardHandle {
  /** 取得學生已寫嘅筆畫 (畫布座標) */
  getStrokes: () => StrokePoints[];
  /** 同 getStrokes() 同一批筆畫 (一對一)，但帶 time / pressure / pointerType (寫字紀錄用) */
  getRawStrokes: () => RawStroke[];
  /** 清除畫布 */
  clear: () => void;
  /** 播放筆順示範 */
  playDemo: () => void;
}

export interface HandwritingBoardProps {
  ref?: Ref<BoardHandle>;
  mode?: BoardMode;
  gridType?: GridType;
  /** Battle-only approved decorative grid; logical canvas/pointer units remain unchanged. */
  combatGridArt?: boolean;
  otConfig: OTConfig;
  targetChar: string;
  demoSpeed?: number;
  size?: number;
  onStrokesChange?: (count: number) => void;
  /** 描紅輪廓／淺色字；false 時唔畫（減少輔助） */
  showTracingGuide?: boolean;
  /** 允許播放筆順示範；false 時 playDemo 無動作 */
  showStrokeOrderDemo?: boolean;
}

// ==========================================
// 2. 主組件
// ==========================================

export function HandwritingBoard({
  ref,
  mode = 'practice',
  gridType = 'mi',
  combatGridArt = false,
  otConfig,
  targetChar,
  demoSpeed = 1,
  size = 340,
  onStrokesChange,
  showTracingGuide = true,
  showStrokeOrderDemo = true,
}: HandwritingBoardProps) {
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const writerDivRef = useRef<HTMLDivElement | null>(null);
  const writerRef = useRef<HanziWriter | null>(null);

  const strokesRef = useRef<Stroke[]>([]);
  const currentStrokeRef = useRef<Stroke>([]);
  const strokeKindsRef = useRef<string[]>([]); // 同 strokesRef 一對一嘅 pointerType
  const currentKindRef = useRef<string>('mouse');
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const demoTokenRef = useRef(0); // 用嚟取消自訂路徑動畫

  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState('');

  const highContrast = otConfig.themeContrast === 'high-contrast';
  const lineWidth = otConfig.lineWidth ?? 8;
  const colors = {
    background: highContrast ? '#000000' : '#FFFFFF',
    grid: highContrast ? '#555555' : '#B85C5C',
    border: highContrast ? '#888888' : '#c43c3c', /* phase1-visual-fixes：同 CSS inset 紅，減少肉色 AA rim */
    userStroke: highContrast ? '#FF9F1C' : '#1E293B',
    guide: highContrast ? '#555555' : '#D3DBE6',
    demo: '#3B82F6',
  };

  const custom = CUSTOM_GUIDES[targetChar];
  const isPractice = mode === 'practice';
  const useCombatGridArt = combatGridArt && !isPractice && !highContrast;
  // hanzi-writer：描紅輪廓同／或筆順示範需要；兩者都關就唔建立
  const useHanziWriter = isPractice && !custom && (showTracingGuide || showStrokeOrderDemo);

  // ---------- 高解析度畫布設定 ----------
  const setupCanvas = useCallback(
    (canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null => {
      if (!canvas) return null;
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(size * dpr)) {
        canvas.width = Math.round(size * dpr);
        canvas.height = Math.round(size * dpr);
      }
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return ctx;
    },
    [size],
  );

  // ---------- 底層：米字格 + 描紅 (自訂路徑 / 字體後備) ----------
  useEffect(() => {
    const ctx = setupCanvas(gridCanvasRef.current);
    if (!ctx) return;
    const w = size;
    const h = size;
    ctx.clearRect(0, 0, w, h);
    /* P0 紅框完整度：白底唔蓋邊 3px，讓 CSS inset 紅＋canvas 內描邊齊四邊；
       唔再貼邊 stroke（outer/overflow 一切就冇左邊紅） */
    const rim = 3;
    ctx.fillStyle = colors.background;
    // combatGridArt：唔填白底，留低等 BattleLayerArt parchment；但一定畫米字線，
    // 避免下一層 remount 時 SVG <image> 未上屏只見實心白格。
    if (!useCombatGridArt) ctx.fillRect(rim, rim, w - rim * 2, h - rim * 2);

    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = rim;
    ctx.strokeRect(rim / 2, rim / 2, w - rim, h - rim);
    if (gridType !== 'blank') {
      ctx.strokeStyle = colors.grid;
      // layout-ot-accept-b：虛線加深加粗，同白底／深筆跡分明（仍虛線）
      ctx.lineWidth = 1.75;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      if (gridType === 'mi' || gridType === 'tian') {
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
      }
      if (gridType === 'mi') {
        ctx.moveTo(0, 0);
        ctx.lineTo(w, h);
        ctx.moveTo(w, 0);
        ctx.lineTo(0, h);
      }
      if (gridType === 'nine') {
        for (const f of [1 / 3, 2 / 3]) {
          ctx.moveTo(w * f, 0);
          ctx.lineTo(w * f, h);
          ctx.moveTo(0, h * f);
          ctx.lineTo(w, h * f);
        }
      }
      ctx.stroke();
    }
    ctx.restore();

    if (!isPractice) return; // 抄寫模式：空白格，冇任何提示
    if (!showTracingGuide) return; // 減少輔助：唔畫描紅

    if (custom) {
      // Level 1 圖形 / 自訂筆畫：淺色粗線描紅
      ctx.save();
      ctx.strokeStyle = colors.guide;
      ctx.lineWidth = Math.max(lineWidth * 2.2, size * 0.055);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const s of custom.strokes) {
        const dense = densifyForRender(s);
        ctx.beginPath();
        dense.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x * w, p.y * h) : ctx.lineTo(p.x * w, p.y * h)));
        ctx.stroke();
      }
      // 起筆位小圓點 (視覺提示)
      if (otConfig.visualCuesEnabled) {
        ctx.fillStyle = '#93C5FD';
        for (const s of custom.strokes) {
          ctx.beginPath();
          ctx.arc(s[0].x * w, s[0].y * h, Math.max(5, lineWidth * 0.8), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    } else if (loadFailed) {
      // 後備：網絡載入失敗時用楷體字做描紅
      ctx.save();
      ctx.fillStyle = colors.guide;
      const fontSize = Math.floor(w * 0.72);
      ctx.font = `${fontSize}px "KaiTi", "DFKai-SB", "標楷體", "Noto Serif TC", "Noto Serif CJK TC", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(targetChar, w / 2, h / 2 + fontSize * 0.03);
      ctx.restore();
    }
  }, [size, gridType, useCombatGridArt, isPractice, showTracingGuide, custom, loadFailed, targetChar, setupCanvas, lineWidth, otConfig.visualCuesEnabled, colors.background, colors.border, colors.grid, colors.guide]);

  // ---------- 中層：hanzi-writer (描紅輪廓 + 真正筆順動畫) ----------
  useEffect(() => {
    const div = writerDivRef.current;
    setLoadFailed(false);
    setNotice('');
    if (!useHanziWriter || !div) return;
    div.innerHTML = '';
    const writer = HanziWriter.create(div, targetChar, {
      width: size,
      height: size,
      padding: Math.round(size * 0.07),
      showOutline: showTracingGuide,
      showCharacter: false,
      outlineColor: colors.guide,
      strokeColor: colors.demo,
      radicalColor: null,
      strokeAnimationSpeed: demoSpeed,
      delayBetweenStrokes: Math.round(400 / demoSpeed),
      charDataLoader: hanziWriterLoader,
      onLoadCharDataError: () => setLoadFailed(true),
      renderer: 'svg',
    });
    writerRef.current = writer;
    return () => {
      writerRef.current = null;
      div.innerHTML = '';
    };
  }, [useHanziWriter, targetChar, size, demoSpeed, showTracingGuide, colors.guide, colors.demo]);

  // ---------- 上層：學生筆跡 ----------
  const redrawInk = useCallback(() => {
    const ctx = setupCanvas(inkCanvasRef.current);
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.fillStyle = colors.userStroke;
    // Phase1：perfect-freehand 只畫顯示層；raw strokesRef 不變
    for (const s of strokesRef.current) {
      fillFreehandStroke(ctx, s, { size: lineWidth });
    }
    ctx.restore();
  }, [setupCanvas, size, colors.userStroke, lineWidth]);

  const stopDemo = useCallback(() => {
    demoTokenRef.current++;
    const writer = writerRef.current;
    if (writer) {
      writer.pauseAnimation();
      writer.hideCharacter({ duration: 0 });
    }
  }, []);

  const clear = useCallback(() => {
    stopDemo();
    strokesRef.current = [];
    strokeKindsRef.current = [];
    currentStrokeRef.current = [];
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    redrawInk();
    onStrokesChange?.(0);
  }, [redrawInk, onStrokesChange, stopDemo]);

  // 轉字時自動清空
  useEffect(() => {
    clear();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetChar, mode]);

  useEffect(() => {
    redrawInk();
  }, [redrawInk]);

  // ---------- 筆順示範 ----------
  const playCustomDemo = useCallback(() => {
    if (!custom) return;
    const token = ++demoTokenRef.current;
    const ctx = setupCanvas(inkCanvasRef.current);
    if (!ctx) return;
    const strokes = custom.strokes.map((s) =>
      densifyForRender(s).map((p) => ({ x: p.x * size, y: p.y * size })),
    );
    const pxPerMs = 0.32 * demoSpeed;
    const pause = 350 / demoSpeed;
    let strokeIdx = 0;
    let startTime = performance.now();

    const drawPartial = (s: { x: number; y: number }[], len: number) => {
      ctx.beginPath();
      ctx.moveTo(s[0].x, s[0].y);
      let acc = 0;
      for (let i = 1; i < s.length; i++) {
        const seg = Math.hypot(s[i].x - s[i - 1].x, s[i].y - s[i - 1].y);
        if (acc + seg >= len) {
          const t = seg > 0 ? (len - acc) / seg : 0;
          ctx.lineTo(s[i - 1].x + (s[i].x - s[i - 1].x) * t, s[i - 1].y + (s[i].y - s[i - 1].y) * t);
          break;
        }
        ctx.lineTo(s[i].x, s[i].y);
        acc += seg;
      }
      ctx.stroke();
    };
    const lengths = strokes.map((s) => s.reduce((a, p, i) => (i ? a + Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) : 0), 0));

    const frame = (now: number) => {
      if (token !== demoTokenRef.current) return;
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.strokeStyle = colors.demo;
      ctx.lineWidth = Math.max(lineWidth * 1.4, 10);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < strokeIdx; i++) drawPartial(strokes[i], Infinity);
      const elapsed = now - startTime;
      const len = Math.min(lengths[strokeIdx], elapsed * pxPerMs);
      drawPartial(strokes[strokeIdx], len);
      ctx.restore();
      if (len >= lengths[strokeIdx]) {
        strokeIdx++;
        if (strokeIdx >= strokes.length) {
          // 播完：停一停再清走示範線
          window.setTimeout(() => {
            if (token === demoTokenRef.current) redrawInk();
          }, 1200);
          return;
        }
        window.setTimeout(() => {
          if (token !== demoTokenRef.current) return;
          startTime = performance.now();
          requestAnimationFrame(frame);
        }, pause);
        return;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }, [custom, setupCanvas, size, demoSpeed, colors.demo, lineWidth, redrawInk]);

  const playDemo = useCallback(() => {
    if (!isPractice || !showStrokeOrderDemo) return;
    clear();
    setNotice('');
    if (custom) {
      playCustomDemo();
      return;
    }
    const writer = writerRef.current;
    if (!writer || loadFailed) {
      setNotice('暫時未能載入筆順，請檢查網絡後再試。');
      return;
    }
    const token = demoTokenRef.current;
    writer.animateCharacter({
      onComplete: () => {
        window.setTimeout(() => {
          if (token === demoTokenRef.current) writerRef.current?.hideCharacter({ duration: 400 });
        }, 1200);
      },
    });
  }, [isPractice, showStrokeOrderDemo, clear, custom, playCustomDemo, loadFailed]);

  useImperativeHandle(
    ref,
    () => ({
      getStrokes: () => strokesRef.current.map((s) => s.map(({ x, y }) => ({ x, y }))),
      getRawStrokes: () =>
        strokesRef.current.map((s, i) => ({ pointerType: strokeKindsRef.current[i] ?? 'mouse', points: s.map((p) => ({ ...p })) })),
      clear,
      playDemo,
    }),
    [clear, playDemo],
  );

  // ==========================================
  // 3. Pointer 事件 (滑鼠 / 手指 / 觸控筆) + 防誤觸
  // ==========================================
  const toPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, time: e.timeStamp, pressure: e.pressure };
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== null) return; // 單點鎖定 (Palm Rejection)
    if (e.pointerType === 'touch' && e.width > 35 && e.height > 35) return; // 大面積接觸 = 手掌
    e.preventDefault();
    stopDemo();
    redrawInk();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    isDrawingRef.current = true;
    const p = toPoint(e);
    currentStrokeRef.current = [p];
    currentKindRef.current = e.pointerType || 'mouse';
    const ctx = inkCanvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.fillStyle = colors.userStroke;
      fillFreehandStroke(ctx, currentStrokeRef.current, { size: lineWidth });
      ctx.restore();
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || e.pointerId !== activePointerIdRef.current) return;
    e.preventDefault();
    const p = toPoint(e);
    const stroke = currentStrokeRef.current;
    const prev = stroke[stroke.length - 1];
    if (Math.hypot(p.x - prev.x, p.y - prev.y) < 2) return;
    stroke.push(p);
    // 即時 freehand：重畫已完成筆 + 目前筆（raw 點列只 append，唔改舊點）
    const ctx = setupCanvas(inkCanvasRef.current);
    if (ctx) {
      ctx.clearRect(0, 0, size, size);
      ctx.save();
      ctx.fillStyle = colors.userStroke;
      for (const s of strokesRef.current) {
        fillFreehandStroke(ctx, s, { size: lineWidth });
      }
      fillFreehandStroke(ctx, stroke, { size: lineWidth });
      ctx.restore();
    }
  };

  const finishDrawing = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || e.pointerId !== activePointerIdRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    isDrawingRef.current = false;
    activePointerIdRef.current = null;
    const finished = currentStrokeRef.current;
    currentStrokeRef.current = [];
    const len = finished.reduce((a, p, i) => (i ? a + Math.hypot(p.x - finished[i - 1].x, p.y - finished[i - 1].y) : 0), 0);
    const minLen = otConfig.minStrokeLength ?? 4;
    // 「點」可以好短，所以只過濾極細嘅誤觸
    if (len >= minLen || finished.length >= 3) {
      strokesRef.current = [...strokesRef.current, finished];
      strokeKindsRef.current = [...strokeKindsRef.current, currentKindRef.current];
      onStrokesChange?.(strokesRef.current.length);
    }
    redrawInk();
  };

  return (
    <div className="board-wrap">
      <div className="board" style={{ width: size, height: size }}>
        {useCombatGridArt && <BattleLayerArt layer="grid" grid />}
        <canvas ref={gridCanvasRef} className="board-layer" />
        <div ref={writerDivRef} className="board-layer board-writer" aria-hidden="true" />
        <canvas
          ref={inkCanvasRef}
          className="board-layer board-ink"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrawing}
          onPointerCancel={finishDrawing}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
      {notice && <div className="board-notice">{notice}</div>}
    </div>
  );
}
