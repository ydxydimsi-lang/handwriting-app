import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  ADULT_EXTRA_CHARS,
  ALL_STRUCTURES,
  buildAdultLevel,
  buildCatalog,
  DOJO_LEVELS,
  getLevelQuestions,
  structureNameZh,
  type GlyphDef,
  type LevelDef,
  type StructureKind,
} from './catalog';
import {
  advanceQuestion,
  applyCutResult,
  createDojoRun,
  enclosureCutEdges,
  evaluateCut,
  evaluateEnclosureEdges,
  type DojoRun,
} from './cutEngine';
import { STRUCTURE_COPY } from './copy';
import { type SaveData, type SpiritId } from '../progression';
import {
  DOJO_GLYPH_FONT,
  dojoAssets,
  fxKindForStructure,
  monsterForLevel,
  monsterLabelForLevel,
  preloadDojoImages,
  SLASH_HIT_AT_MS,
  splitAxisForStructure,
  splitRatioFromLine,
  type SplitAxis,
} from './assets';
import { SamuraiSlashSprite } from './SamuraiSlashSprite';
import { createSlicedCharacterImages, SLICE_SIZE, type SlicedCharacterImages } from './slicedCharacter';
import { spiritName } from '../progression';
import { DojoSlashFx, type SlashFxEvent } from './DojoSlashFx';
import { BattleFrame } from '../components/BattleFrame';
import { CanvasStage, clientToNorm, fittedContainRect, type NormPoint } from '../core/CanvasStage';
import { auditedZone, zoneProgress } from '../islands/01-structure-dojo/cutZones';

type View = 'levels' | 'play' | 'adult';
type HitPhase = 'idle' | 'winding' | 'split' | 'done';

const ADULT_HOLD_MS = 2000;

function seamCenter(glyph: GlyphDef, cutId: string): { x: number; y: number; line: { x: number; y: number }[] } {
  const task = glyph.tasks.find((t) => t.id === cutId) ?? glyph.tasks[0]!;
  const line = task.line;
  const x = line.reduce((s, p) => s + p.x, 0) / line.length;
  const y = line.reduce((s, p) => s + p.y, 0) / line.length;
  return { x, y, line };
}


/** 選關木牌位置（% ，跟 01-level-composition-reference 石板路由左下到右上） */
const LEVEL_SIGN_POS: Record<number, { x: number; y: number }> = {
  1: { x: 22.5, y: 63 },
  2: { x: 36.5, y: 74 },
  3: { x: 32.5, y: 45 },
  4: { x: 45.5, y: 43 },
  5: { x: 55.5, y: 55 },
  6: { x: 66.5, y: 64 },
  7: { x: 52.5, y: 27 },
  8: { x: 69.5, y: 23 },
  9: { x: 77.5, y: 39 },
  10: { x: 89.5, y: 41 },
};

function signNameLines(name: string): string[] {
  if (name === '練習左右與上下') return ['練習左右', '與上下'];
  if (name === '練習左中右與上中下') return ['練習左中右', '與上中下'];
  if (name === '練習包圍與品字') return ['練習包圍', '與品字'];
  return [name];
}


/** scroll-blank.png（2048）入面紙面範圍，唔計木軸同透明邊 */
const SCROLL_PAPER = { l: 356 / 2048, t: 338 / 2048, w: (1690 - 356) / 2048, h: (1732 - 338) / 2048 };
/** 紙面四角花紋留白 */
const PAPER_INSET = 0.08;
/** 所有關卡、所有字共用同一個正方形字格，佔紙面最短邊嘅比例 */
const GLYPH_FILL = 0.9;

interface GlyphBox { x: number; y: number; w: number; h: number }

function paperBoxFromFitted(fitted: GlyphBox): GlyphBox {
  const px = fitted.x + SCROLL_PAPER.l * fitted.w;
  const py = fitted.y + SCROLL_PAPER.t * fitted.h;
  const pw = SCROLL_PAPER.w * fitted.w;
  const ph = SCROLL_PAPER.h * fitted.h;
  return {
    x: px + pw * PAPER_INSET,
    y: py + ph * PAPER_INSET,
    w: pw * (1 - PAPER_INSET * 2),
    h: ph * (1 - PAPER_INSET * 2),
  };
}

/** 每關、每隻字同一個置中正方形，唔跟個別墨水外框放大縮小 */
function sharedGlyphFrame(paper: GlyphBox): GlyphBox {
  const side = Math.min(paper.w, paper.h) * GLYPH_FILL;
  return {
    x: paper.x + (paper.w - side) / 2,
    y: paper.y + (paper.h - side) / 2,
    w: side,
    h: side,
  };
}

/** 420 字圖整張鋪上共用字格，筆畫粗幼同字格大細對所有字一樣 */
function placedGlyphStyle(box: GlyphBox): CSSProperties {
  return {
    position: 'absolute',
    inset: 'auto',
    left: box.x,
    top: box.y,
    width: box.w,
    height: box.h,
    objectFit: 'fill',
  };
}

/** 小朋友把刀由紙面拉過成個字。只留穿過字格嗰段，唔好因為起手喺紙外就當冇切過。 */
function focusStroke(pts: { x: number; y: number }[]): { x: number; y: number }[] {
  const lo = -30;
  const hi = 1030;
  const inside = (p: { x: number; y: number }) => p.x >= lo && p.x <= hi && p.y >= lo && p.y <= hi;
  let a = -1;
  let b = -1;
  for (let i = 0; i < pts.length; i++) if (inside(pts[i]!)) { a = i; break; }
  for (let i = pts.length - 1; i >= 0; i--) if (inside(pts[i]!)) { b = i; break; }
  if (a < 0 || b < a) {
    return pts.map((p) => ({
      x: Math.min(hi, Math.max(lo, p.x)),
      y: Math.min(hi, Math.max(lo, p.y)),
    }));
  }
  const core = pts.slice(a, b + 1);
  return core.length >= 2 ? core : pts;
}

/** 左中右／上中下：任務 0 係較左／較上嗰條縫，任務 1 係另一條。 */
function orderedCuts(slice: SlicedCharacterImages): number[] {
  return [...slice.cuts].sort((a, b) => a - b);
}

function seamPxForTask(glyph: GlyphDef, slice: SlicedCharacterImages, taskIndex: number): number | null {
  const z = auditedZone(glyph.char, taskIndex);
  if (z) return z.position * SLICE_SIZE;
  if (glyph.structure === 'PIN' && taskIndex === 1 && slice.pinCutX != null) return slice.pinCutX;
  const cuts = orderedCuts(slice);
  if (!cuts.length) return null;
  return cuts[Math.min(taskIndex, cuts.length - 1)] ?? null;
}

/** 已核對的字跟字庫切縫。其餘仍跟畫面上的空白縫，並放寬學前容許。 */
function glyphOnVisualSeam(glyph: GlyphDef, slice: SlicedCharacterImages | null, tolerance: number): GlyphDef {
  const halfWidth = Math.max(58, Math.round(tolerance * 1000));
  if (!slice || glyph.structure === 'SEMI' || glyph.structure === 'ENCLOSED') {
    return { ...glyph, tasks: glyph.tasks.map((task) => ({ ...task, halfWidth: Math.max(task.halfWidth, halfWidth) })) };
  }
  const tasks = glyph.tasks.map((task, i) => {
    const z = auditedZone(glyph.char, i);
    const widened = Math.max(task.halfWidth, halfWidth);
    if (z) {
      const line = z.axis === 'horizontal'
        ? [{ x: z.start * 1000, y: z.position * 1000 }, { x: z.end * 1000, y: z.position * 1000 }]
        : [{ x: z.position * 1000, y: z.start * 1000 }, { x: z.position * 1000, y: z.end * 1000 }];
      return { ...task, line, halfWidth: widened };
    }
    const cut = seamPxForTask(glyph, slice, i);
    if (cut == null) return { ...task, halfWidth: widened };
    const v = (cut / SLICE_SIZE) * 1000;
    const vertical = glyph.structure === 'PIN' ? i === 1 : slice.axis === 'vertical';
    const line = vertical
      ? [{ x: v, y: 60 }, { x: v, y: 940 }]
      : [{ x: 60, y: v }, { x: 940, y: v }];
    return { ...task, line, halfWidth: widened };
  });
  return { ...glyph, tasks };
}

function enclosureEdgesForSlice(glyph: GlyphDef, slice: SlicedCharacterImages | null) {
  if (glyph.structure !== 'SEMI' && glyph.structure !== 'ENCLOSED') return [];
  const u = (px: number) => (px / SLICE_SIZE) * 1000;
  if (slice?.gutterEdges?.length) {
    return slice.gutterEdges.map((line) => line.map((p) => ({ x: u(p.x), y: u(p.y) })));
  }
  const rect = slice?.innerRect;
  if (!rect) return [];
  return enclosureCutEdges(glyph.structure, glyph.char, {
    x: u(rect.x),
    y: u(rect.y),
    r: u(rect.x + rect.w),
    b: u(rect.y + rect.h),
  });
}

function seamStyle(cut: number, axis: 'vertical' | 'horizontal', box: GlyphBox): CSSProperties {
  const t = cut / SLICE_SIZE;
  if (axis === 'horizontal') {
    return { top: box.y + t * box.h, left: box.x, width: box.w, height: 4, bottom: 'auto', right: 'auto', transform: 'none' };
  }
  return { left: box.x + t * box.w, top: box.y, height: box.h, width: 4, bottom: 'auto', right: 'auto', transform: 'none' };
}

const SLICE_TEST_CHARS: { char: string; structure: StructureKind; label: string }[] = [
  { char: '他', structure: 'LR', label: '左右' },
  { char: '思', structure: 'TB', label: '上下' },
  { char: '樹', structure: 'LMR', label: '左中右' },
  { char: '做', structure: 'LMR', label: '左中右' },
  { char: '街', structure: 'LMR', label: '左中右' },
  { char: '高', structure: 'TMB', label: '上中下' },
  { char: '意', structure: 'TMB', label: '上中下' },
  { char: '同', structure: 'SEMI', label: '半包圍' },
  { char: '國', structure: 'ENCLOSED', label: '全包圍' },
  { char: '品', structure: 'PIN', label: '品字' },
];

function makeTestGlyph(char: string, structure: StructureKind, catalog: Record<string, GlyphDef>): GlyphDef {
  const hit = catalog[char];
  if (hit) return hit;
  const y = 500;
  return {
    char,
    structure,
    structureNameZh: structure === 'TB' ? '上下結構' : '左右結構',
    parts: [
      { id: 'T', polygon: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y }, { x: 0, y }], shift: [0, -28] },
      { id: 'B', polygon: [{ x: 0, y }, { x: 1000, y }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }], shift: [0, 28] },
    ],
    tasks: [{
      id: 'tb',
      line: [{ x: 60, y }, { x: 940, y }],
      groups: ['T', 'B'],
      forbidden: [],
      allowedBridges: [],
      halfWidth: 58,
      endpointRadius: 110,
      coverage: 0.68,
      maxDeviation: 110,
      inRatio: 0.72,
      detour: 1.85,
    }],
    path: '',
    contours: [],
    bounds: [0, 0, 1000, 1000],
    review: 'SLICE_TEST_FALLBACK',
  };
}

const previewPose = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('dojoPose') : null;
const previewLocked = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('dojoLocked') === '1';

export function StructureDojo({
  save,
  onBackToMap,
  slashTolerance = 0.09,
  onHitMonster,
  onPlayerHurt,
  onStageClear,
}: {
  save: SaveData;
  onBackToMap: () => void;
  slashTolerance?: number;
  onHitMonster?: () => void;
  onPlayerHurt?: () => void;
  onStageClear?: () => void;
}) {
  const catalog = useMemo(() => buildCatalog(), []);
  const [view, setView] = useState<View>('levels');
  const [testOpen, setTestOpen] = useState(false);
  const [testChar, setTestChar] = useState<string | null>(null);
  const [testPhase, setTestPhase] = useState<'idle' | 'partial' | 'split'>('idle');
  const [run, setRun] = useState<DojoRun | null>(null);
  const [levelMeta, setLevelMeta] = useState<LevelDef | null>(null);
  const [shake, setShake] = useState(false);
  const [adultSelected, setAdultSelected] = useState<StructureKind[]>([...ALL_STRUCTURES]);
  const [adultCount, setAdultCount] = useState(8);
  const [holding, setHolding] = useState(false);
  const holdRef = useRef<number | null>(null);

  const [slashMode, setSlashMode] = useState<'idle' | 'slash'>(previewPose === 'slash' ? 'slash' : 'idle');
  const [slashKey, setSlashKey] = useState(0);
  const [hitPhase, setHitPhase] = useState<HitPhase>('idle');
  const [splitAxis, setSplitAxis] = useState<SplitAxis>('vertical');
  const [monsterGone, setMonsterGone] = useState(false);
  const [sliced, setSliced] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [bannerText, setBannerText] = useState('');
  const [locked, setLocked] = useState(false);
  const [fxEvent, setFxEvent] = useState<SlashFxEvent | null>(null);
  const [fxKey, setFxKey] = useState(0);
  const [trail, setTrail] = useState<NormPoint[]>([]);
  const [stageSize, setStageSize] = useState({ w: 800, h: 500 });
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const glyphBoxRef = useRef<GlyphBox | null>(null);
  const paperRef = useRef<GlyphBox | null>(null);
  const sliceRef = useRef<SlicedCharacterImages | null>(null);
  const [glyphBox, setGlyphBox] = useState<GlyphBox | null>(null);
  const drawing = useRef(false);
  const pointsRef = useRef<{ x: number; y: number }[]>([]);
  const trailRef = useRef<NormPoint[]>([]);
  const pendingHit = useRef<{
    next: DojoRun;
    feedback: 'hit' | 'partial';
    message: string;
    cutId: string;
    glyph: GlyphDef;
  } | null>(null);

  const spiritId = (save.active ?? save.starter ?? 'otter') as SpiritId;
  const q = run ? run.questions[run.cursor] : null;
  const glyph = q ? catalog[q.char] : null;

  useEffect(() => {
    preloadDojoImages();
  }, []);

  const measureGlyphBox = useCallback(() => {
    const scroll = scrollRef.current;
    const img = scroll?.querySelector('img.structure-dojo-scroll-img');
    if (!scroll || !(img instanceof HTMLImageElement)) return;
    const s = scroll.getBoundingClientRect();
    if (s.width < 8 || s.height < 8) return;
    const fitted = fittedContainRect(s.width, s.height, img.naturalWidth || 2048, img.naturalHeight || 2048);
    paperRef.current = paperBoxFromFitted(fitted);
    const frame = sharedGlyphFrame(paperRef.current);
    glyphBoxRef.current = frame;
    setGlyphBox(frame);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setStageSize({ w: r.width, h: r.height });
      measureGlyphBox();
    });
    ro.observe(el);
    measureGlyphBox();
    return () => ro.disconnect();
  }, [view, measureGlyphBox]);

  const resetCharVisual = useCallback(() => {
    setHitPhase('idle');
    setMonsterGone(false);
    setSliced(false);
    setShowBanner(false);
    setLocked(false);
    if (previewPose !== 'slash') setSlashMode('idle');
    setFxEvent({ kind: 'clearPersistent' });
    setFxKey((k) => k + 1);
    pointsRef.current = [];
    pendingHit.current = null;
  }, []);

  const startLevel = useCallback(
    (level: LevelDef, charsOverride?: string[]) => {
      const chars = charsOverride ?? getLevelQuestions(level.id, 6).map((w) => w.char);
      setLevelMeta(level);
      setRun(createDojoRun(level.id, chars));
      
      resetCharVisual();
      setShake(false);
      setView('play');
    },
    [resetCharVisual],
  );

  const replayLevel = useCallback(() => {
    if (!levelMeta) return;
    if (levelMeta.id === 100) {
      const adult = buildAdultLevel(adultSelected, catalog, adultCount);
      startLevel(adult, adult.chars);
      return;
    }
    startLevel(levelMeta);
  }, [levelMeta, adultSelected, catalog, adultCount, startLevel]);

  useEffect(() => {
    resetCharVisual();
  }, [run?.cursor, run?.levelId, resetCharVisual, levelMeta]);

  const toScrollLocal = (clientX: number, clientY: number) => {
    const el = scrollRef.current;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    const canvas = el.querySelector('canvas');
    const norm = clientToNorm(clientX, clientY, r, canvas instanceof HTMLCanvasElement ? canvas : null);
    const box = glyphBoxRef.current;
    if (box && box.w > 0 && box.h > 0) {
      return {
        norm,
        x1000: ((norm.normX * r.width - box.x) / box.w) * 1000,
        y1000: ((norm.normY * r.height - box.y) / box.h) * 1000,
      };
    }
    return { norm, x1000: norm.normX * 1000, y1000: norm.normY * 1000 };
  };

  const pointToStage = (p: { x: number; y: number }) => {
    const stage = stageRef.current;
    const scroll = scrollRef.current;
    const stageR = stage?.getBoundingClientRect();
    const scrollR = scroll?.getBoundingClientRect();
    const ox = stageR && scrollR ? scrollR.left - stageR.left : 0;
    const oy = stageR && scrollR ? scrollR.top - stageR.top : 0;
    const box = glyphBoxRef.current;
    if (box && box.w > 0 && box.h > 0) {
      return { x: ox + box.x + (p.x / 1000) * box.w, y: oy + box.y + (p.y / 1000) * box.h };
    }
    return {
      x: ox + (p.x / 1000) * (scrollR?.width ?? 1),
      y: oy + (p.y / 1000) * (scrollR?.height ?? 1),
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!run || !glyph || q?.done || run.complete || locked || hitPhase !== 'idle') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const pt = toScrollLocal(e.clientX, e.clientY);
    if (!pt) return;
    drawing.current = true;
    pointsRef.current = [{ x: pt.x1000, y: pt.y1000 }];
    trailRef.current = [pt.norm];
    setTrail(trailRef.current.slice());
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!drawing.current) return;
    const pt = toScrollLocal(e.clientX, e.clientY);
    if (!pt) return;
    const last = pointsRef.current[pointsRef.current.length - 1];
    if (last && Math.hypot(pt.x1000 - last.x, pt.y1000 - last.y) < 2) return;
    pointsRef.current.push({ x: pt.x1000, y: pt.y1000 });
    trailRef.current = [...trailRef.current, pt.norm];
    setTrail(trailRef.current.slice());
  };

  const triggerSplit = useCallback(() => {
    const pending = pendingHit.current;
    if (!pending) return;
    const { next, feedback: fb, message, cutId, glyph: g } = pending;
    const { line } = seamCenter(g, cutId);
    const stroke = pointsRef.current;
    const alongEdge = (g.structure === 'SEMI' || g.structure === 'ENCLOSED') && stroke.length > 1;
    let axis = splitAxisForStructure(g.structure, line);
    if (alongEdge) {
      const dx = Math.abs(stroke[stroke.length - 1]!.x - stroke[0]!.x);
      const dy = Math.abs(stroke[stroke.length - 1]!.y - stroke[0]!.y);
      axis = dy >= dx ? 'vertical' : 'horizontal';
    }
    const ratio = splitRatioFromLine(line, axis);
    setSplitAxis(axis);
    if (fb === 'hit') {
      setHitPhase('split');
      setSliced(true);
    }
    const multiEdge = g.structure === 'SEMI' || g.structure === 'ENCLOSED';
    setShowBanner(true);
    setBannerText(fb === 'hit' ? g.structureNameZh + (multiEdge ? '：切開了！' : '：一刀切！') : message);
    if (fb === 'partial') setBannerText(message);

    const box = glyphBoxRef.current;
    const slice = sliceRef.current;
    const taskIndex = Math.max(0, g.tasks.findIndex((t) => t.id === cutId));
    const cut = slice ? seamPxForTask(g, slice, taskIndex) : null;
    const seam = alongEdge
      ? stroke.reduce((s, p) => s + (axis === 'vertical' ? p.x : p.y), 0) / stroke.length
      : cut != null ? (cut / SLICE_SIZE) * 1000 : ratio * 1000;
    const at = pointToStage(
      axis === 'vertical' ? { x: seam, y: 500 } : { x: 500, y: seam },
    );
    const x = at.x;
    const y = at.y;
    const span = box ? (axis === 'vertical' ? box.h : box.w) : undefined;
    const kind = fxKindForStructure(g.structure);
    setFxEvent({
      kind: 'hit',
      axis: kind === 'cross' ? 'cross' : axis,
      x,
      y,
      span,
      persistent: fb === 'partial',
    });
    setFxKey((k) => k + 1);

    if (fb === 'hit') {
      onHitMonster?.();
      setMonsterGone(true);
      window.setTimeout(() => {
        const advanced = advanceQuestion(next);
        setRun(advanced);
        resetCharVisual();
        if (advanced.complete) {
          setBannerText(STRUCTURE_COPY.complete);
          onStageClear?.();
        }
      }, 680);
    } else {
      // partial: keep persistent slash, unlock for second cut after anim
      window.setTimeout(() => {
        setRun(next);
        setHitPhase('idle');
        setLocked(false);
        if (previewPose !== 'slash') setSlashMode('idle');
        pendingHit.current = null;
      }, 450);
    }
  }, [levelMeta?.rule, onHitMonster, onStageClear, resetCharVisual]);

  const finishStroke = () => {
    if (!drawing.current || !run || !glyph || !q) return;
    drawing.current = false;
    trailRef.current = [];
    setTrail([]);
    const pts = focusStroke(pointsRef.current);
    const edges =
      glyph.structure === 'SEMI' || glyph.structure === 'ENCLOSED'
        ? enclosureEdgesForSlice(glyph, sliceRef.current)
        : [];
    let result = evaluateCut(
      pts,
      activeGlyph?.char === glyph.char ? glyphOnVisualSeam(glyph, sliceRef.current, slashTolerance) : glyph,
      q.accepted,
    );
    if (edges.length && result.kind !== 'ignore' && result.kind !== 'blocked') {
      result = evaluateEnclosureEdges(pts, edges, q.accepted);
    }
    const applied = applyCutResult(run, glyph, result, edges.length || undefined);

    if (applied.feedback === 'miss') {
      onPlayerHurt?.();
      setShake(true);
      setShowBanner(true);
      setBannerText(applied.message);
      window.setTimeout(() => setShake(false), 280);
      window.setTimeout(() => setShowBanner(false), 1100);
      setFxEvent({ kind: 'miss', points: pts.map(pointToStage) });
      setFxKey((k) => k + 1);
      return;
    }
    if (applied.feedback === 'ignore') {
      if (result.kind === 'ignore' && result.reason === 'already-cut') {
        setShowBanner(true);
        setBannerText('這一刀切過了，請切另一邊。');
        window.setTimeout(() => setShowBanner(false), 1100);
      }
      return;
    }

    // hit or partial — causality: lock, wind-up, split at frame 3
    setLocked(true);
    setHitPhase('winding');
    pendingHit.current = {
      next: applied.run,
      feedback: applied.feedback,
      message: applied.message,
      cutId: result.kind === 'accept' ? result.cutId : glyph.tasks[0]!.id,
      glyph,
    };
    setSlashMode('slash');
    setSlashKey((k) => k + 1);
    // safety timer if sprite callback misses
    window.setTimeout(() => {
      if (pendingHit.current && hitPhaseRef.current === 'winding') triggerSplit();
    }, SLASH_HIT_AT_MS + 40);
  };

  const hitPhaseRef = useRef(hitPhase);
  hitPhaseRef.current = hitPhase;

  const startHold = () => {
    setHolding(true);
    holdRef.current = window.setTimeout(() => {
      setHolding(false);
      setView('adult');
    }, ADULT_HOLD_MS);
  };
  const endHold = () => {
    setHolding(false);
    if (holdRef.current != null) {
      window.clearTimeout(holdRef.current);
      holdRef.current = null;
    }
  };

  const testMeta = testChar ? SLICE_TEST_CHARS.find((c) => c.char === testChar) ?? null : null;
  const activeGlyph = testMeta ? makeTestGlyph(testMeta.char, testMeta.structure, catalog) : glyph;
  const slicedImgs = useMemo(() => (activeGlyph ? createSlicedCharacterImages(activeGlyph) : null), [activeGlyph]);
  sliceRef.current = slicedImgs;
  const displayAxis = slicedImgs?.axis ?? splitAxis;
  const glyphStyle = glyphBox ? placedGlyphStyle(glyphBox) : undefined;

  const accepted = q?.accepted ?? [];
  const hintTasks = glyph && q?.hint ? glyph.tasks.filter((t) => !accepted.includes(t.id)) : [];
  const enclosureHint = glyph && q?.hint ? enclosureEdgesForSlice(glyph, slicedImgs) : [];
  const levelId = levelMeta?.id ?? 1;
  const monsterSrc = monsterForLevel(levelId);
  const showSplit = testChar ? testPhase === 'split' : sliced;
  const testPartial = !!testChar && testPhase === 'partial';
  const shownChar = testChar ?? q?.char ?? '';

  useLayoutEffect(() => {
    measureGlyphBox();
  }, [measureGlyphBox, view, shownChar, showSplit, testPhase]);
  const multiCut = (activeGlyph?.tasks.length ?? 1) > 1 || activeGlyph?.structure === 'LMR' || activeGlyph?.structure === 'TMB' || activeGlyph?.structure === 'PIN';

  return (
    <div className="structure-dojo structure-dojo-layered" role="main" aria-label={STRUCTURE_COPY.dojoTitle}>
      <img className="structure-dojo-bg" src={dojoAssets.bg} alt="" draggable={false} />

      <header className="structure-dojo-bar structure-dojo-bar-overlay">
        <button type="button" className="structure-dojo-back" onClick={onBackToMap}>
          {STRUCTURE_COPY.backToMap}
        </button>
        <h1 className="structure-dojo-title">{STRUCTURE_COPY.dojoTitle}</h1>
        <button
          type="button"
          className={`structure-dojo-adult ${holding ? 'is-holding' : ''}`}
          aria-label={`${STRUCTURE_COPY.adultCorner}：${STRUCTURE_COPY.adultLockHint}`}
          title={STRUCTURE_COPY.adultLockHint}
          onPointerDown={(e) => {
            e.preventDefault();
            startHold();
          }}
          onPointerUp={endHold}
          onPointerCancel={endHold}
          onPointerLeave={endHold}
          onContextMenu={(e) => e.preventDefault()}
        >
          <span aria-hidden="true">·</span>
        </button>
      </header>

      {view === 'levels' && (
        <section className="structure-dojo-levelmap" aria-label={STRUCTURE_COPY.levelSelect}>
          <img className="structure-dojo-levelmap-bg" src={dojoAssets.levelMapBg} alt="" draggable={false} />
          <button type="button" className="structure-dojo-map-back" style={{ backgroundImage: `url(${dojoAssets.levelBackBtn})` }} onClick={onBackToMap}>
            <span>{STRUCTURE_COPY.backToMap}</span>
          </button>
          <div className="structure-dojo-map-title" style={{ backgroundImage: `url(${dojoAssets.levelTitleScroll})` }}>
            <span>結構島・武士切字道場</span>
          </div>
          <button
            type="button"
            className={`structure-dojo-map-adult ${holding ? 'is-holding' : ''}`}
            style={{ backgroundImage: `url(${dojoAssets.levelAdultBtn})` }}
            aria-label={`${STRUCTURE_COPY.adultCorner}／${STRUCTURE_COPY.adultDojo}：${STRUCTURE_COPY.adultLockHint}`}
            title={STRUCTURE_COPY.adultLockHint}
            onClick={() => setView('adult')}
          >
            <span>大人設定／進階道場</span>
          </button>
          {DOJO_LEVELS.map((lv) => {
            const pos = LEVEL_SIGN_POS[lv.id] ?? { x: 50, y: 50 };
            const locked = previewLocked && lv.id >= 7;
            return (
              <button
                key={lv.id}
                type="button"
                className={`structure-dojo-level-btn structure-dojo-map-sign ${locked ? 'is-locked' : 'is-open'}`}
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                  backgroundImage: `url(${locked ? dojoAssets.levelSignLocked : dojoAssets.levelSignOpen})`,
                }}
                onClick={() => {
                  if (!locked) startLevel(lv);
                }}
                aria-label={`${lv.id} ${lv.name}${locked ? ' 尚未開啟' : ''}`}
              >
                <span className="structure-dojo-map-sign-text">
                  <span className="structure-dojo-map-sign-num">{lv.id}</span>
                  <span className="structure-dojo-map-sign-name">{signNameLines(lv.name).map((line) => <span key={line}>{line}</span>)}</span>
                  {locked ? <span className="structure-dojo-map-sign-lock">尚未開啟</span> : null}
                </span>
              </button>
            );
          })}
        </section>
      )}

      {view === 'adult' && (
        <section className="structure-dojo-adult-panel structure-dojo-panel" aria-label={STRUCTURE_COPY.adultDojo}>
          <h2>{STRUCTURE_COPY.adultDojo}</h2>
          <p className="structure-dojo-adult-note">僅供大人設定。小朋友無法更改。</p>
          <fieldset>
            <legend>{STRUCTURE_COPY.adultStructures}</legend>
            {ALL_STRUCTURES.map((s) => (
              <label key={s} className="structure-dojo-check">
                <input
                  type="checkbox"
                  checked={adultSelected.includes(s)}
                  onChange={() => {
                    setAdultSelected((prev) =>
                      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s],
                    );
                  }}
                />
                {structureNameZh(s)}
              </label>
            ))}
          </fieldset>
          <p className="structure-dojo-adult-extra">進階字庫含：{ADULT_EXTRA_CHARS.join('、')}</p>
          <div className="structure-dojo-adult-actions">
            <label className="structure-dojo-check">
              題數
              <input
                type="number"
                min={4}
                max={12}
                value={adultCount}
                onChange={(e) => setAdultCount(Math.max(4, Math.min(12, Number(e.target.value) || 8)))}
              />
            </label>
            <button
              type="button"
              disabled={adultSelected.length === 0}
              onClick={() => {
                const adult = buildAdultLevel(adultSelected, catalog, adultCount);
                startLevel(adult, adult.chars);
              }}
            >
              {STRUCTURE_COPY.adultStart}
            </button>
            <button type="button" onClick={() => setView('levels')}>
              {STRUCTURE_COPY.backToLevels}
            </button>
          </div>
        </section>
      )}

      {view === 'play' && run && glyph && q && (
        <section className={`structure-dojo-play structure-dojo-play-ref ${shake ? 'is-shake' : ''}`} aria-label={levelMeta?.name ?? ''}>
          {/* 頂列：關卡牌 | 提示捲軸 | 進度＋暫停 */}
          <div className="structure-dojo-hud-top">
            <button type="button" className="structure-dojo-back structure-dojo-back-inline" onClick={onBackToMap}>
              {STRUCTURE_COPY.backToMap}
            </button>
            <div className="structure-dojo-ui-title" style={{ backgroundImage: `url(${dojoAssets.titlePlaque})` }}>
              <span>{levelMeta?.title ?? levelMeta?.name}</span>
            </div>
            <div className="structure-dojo-ui-hint" style={{ backgroundImage: `url(${dojoAssets.hintScroll})` }}>
              <span>{STRUCTURE_COPY.swipeHint}</span>
            </div>
            <div className="structure-dojo-hud-top-right">
              <div className="structure-dojo-ui-progress" style={{ backgroundImage: `url(${dojoAssets.progressPlaque})` }}>
                <span className="structure-dojo-ui-progress-char" style={{ fontFamily: DOJO_GLYPH_FONT }}>
                  {shownChar}
                </span>
                <span className="structure-dojo-ui-progress-dots" aria-label={`進度 ${run.cursor + 1}/${run.chars.length}`}>
                  {run.chars
                    .map((_, i) =>
                      i < run.cursor || run.questions[i]?.done ? '●' : i === run.cursor ? '◎' : '○',
                    )
                    .join(' ')}
                </span>
              </div>
              <button
                type="button"
                className="structure-dojo-pause-btn"
                aria-label="返回關卡"
                title="返回關卡"
                onClick={() => {
                  setView('levels');
                  setRun(null);
                }}
              >
                ‖
              </button>
              <button
                type="button"
                className="structure-dojo-mini-gear"
                aria-label={`${STRUCTURE_COPY.adultCorner}：${STRUCTURE_COPY.adultLockHint}`}
                title={STRUCTURE_COPY.adultLockHint}
                onPointerDown={(e) => {
                  e.preventDefault();
                  startHold();
                }}
                onPointerUp={endHold}
                onPointerCancel={endHold}
                onPointerLeave={endHold}
                onContextMenu={(e) => e.preventDefault()}
              >
                ·
              </button>
            </div>
          </div>

          <div className="structure-dojo-slice-test" aria-label="測試切開">
            <button
              type="button"
              className="structure-dojo-slice-test-toggle"
              onClick={() => {
                setTestOpen((v) => !v);
                if (testOpen) {
                  setTestChar(null);
                  setTestPhase('idle');
                }
              }}
            >
              測試切開
            </button>
            {testOpen ? (
              <div className="structure-dojo-slice-test-panel">
                {SLICE_TEST_CHARS.map((c) => (
                  <button
                    key={c.char}
                    type="button"
                    className={testChar === c.char ? 'is-active' : ''}
                    onClick={() => {
                      setTestChar(c.char);
                      setTestPhase('idle');
                    }}
                  >
                    {c.char}
                    <small>{c.label}</small>
                  </button>
                ))}
                <button type="button" onClick={() => setTestPhase('idle')} disabled={!testChar}>待機</button>
                <button
                  type="button"
                  onClick={() => setTestPhase('partial')}
                  disabled={!testChar || !multiCut}
                >
                  第一刀
                </button>
                <button type="button" onClick={() => setTestPhase('split')} disabled={!testChar}>切開</button>
              </div>
            ) : null}
          </div>

          {/* 舞台：左精靈＋名牌 | 中捲軸 | 右怪物＋名牌 */}
          <BattleFrame stageRef={stageRef} className="structure-dojo-stage structure-dojo-stage-ref">
            <div className="structure-dojo-side structure-dojo-hero-side">
              <SamuraiSlashSprite
                spiritId={spiritId}
                mode={slashMode}
                slashKey={slashKey}
                width={171}
                onSlashFrame3={() => {
                  if (pendingHit.current) triggerSplit();
                }}
                onSlashComplete={() => { if (previewPose !== 'slash') setSlashMode('idle'); else setSlashKey((k) => k + 1); }}
              />
              <div
                className="structure-dojo-nameplate structure-dojo-nameplate-hero"
                style={{ backgroundImage: `url(${dojoAssets.namePlaque})` }}
              >
                <span>精靈武士·{spiritName(spiritId, save.spirits[spiritId]?.quarters ?? 0)}</span>
              </div>
            </div>

            <CanvasStage
              ref={scrollRef}
              className={`structure-dojo-scroll-stage ${shake ? 'is-shake' : ''} ${showSplit ? 'is-sliced' : ''}`}
              ariaLabel={glyph ? `已切 ${zoneProgress(q?.accepted ?? [], glyph.tasks.map((t) => t.id)).filter(Boolean).length} 刀` : undefined}
              points={trail}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={() => {
                drawing.current = false;
                trailRef.current = [];
                setTrail([]);
              }}
            >
              {!showSplit ? (
                <div className="structure-dojo-scroll-full">
                  <img className="structure-dojo-scroll-img" src={dojoAssets.scrollBlank} alt="" draggable={false} />
                  <div className="structure-dojo-scroll-char" aria-label={shownChar}>
                    {slicedImgs ? <img className="structure-dojo-glyph-img" src={slicedImgs.fullImg} alt="" draggable={false} style={glyphStyle} /> : null}
                  </div>
                  {testPartial && slicedImgs && glyphBox ? (
                    <div
                      className={"structure-dojo-test-seam " + (displayAxis === 'horizontal' ? 'is-h' : 'is-v')}
                      style={seamStyle(slicedImgs.cuts[0] ?? SLICE_SIZE / 2, displayAxis, glyphBox)}
                      aria-hidden="true"
                    >
                      <i className="structure-dojo-test-spark" />
                    </div>
                  ) : null}
                  {enclosureHint.length ? (
                    <svg
                      className="structure-dojo-hint-svg"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={glyphBox ? { inset: 'auto', left: glyphBox.x, top: glyphBox.y, width: glyphBox.w, height: glyphBox.h } : undefined}
                    >
                      {enclosureHint.map((line, i) => (
                        <polyline
                          key={i}
                          fill="none"
                          stroke="#d4a017"
                          strokeWidth="1.2"
                          strokeDasharray="3 2"
                          points={line.map((p) => `${p.x / 10},${p.y / 10}`).join(" ")}
                          opacity={0.85}
                        />
                      ))}
                    </svg>
                  ) : hintTasks.map((t) => (
                    <svg
                      key={t.id}
                      className="structure-dojo-hint-svg"
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={glyphBox ? { inset: 'auto', left: glyphBox.x, top: glyphBox.y, width: glyphBox.w, height: glyphBox.h } : undefined}
                    >
                      <polyline
                        fill="none"
                        stroke="#d4a017"
                        strokeWidth="1.2"
                        strokeDasharray="3 2"
                        points={t.line.map((p) => `${p.x / 10},${p.y / 10}`).join(" ")}
                        opacity={0.85}
                      />
                    </svg>
                  ))}
                </div>
              ) : (
                <div
                  className={
                    'structure-dojo-scroll-split axis-' +
                    displayAxis +
                    (testChar ? ' is-test-hold' : '') +
                    (slicedImgs?.partCImg ? ' is-triple' : '') +
                    (activeGlyph?.structure === 'PIN' ? ' is-pin' : '') +
                    (activeGlyph?.structure === 'SEMI' || activeGlyph?.structure === 'ENCLOSED' ? ' is-enclosure' : '') +
                    (activeGlyph?.char === '國' ? ' is-enc-guo' : '') +
                    (activeGlyph?.char === '同' ? ' is-enc-tong' : activeGlyph?.char === '國' ? ' is-enc-tong' : '')
                  }
                >
                  {slicedImgs?.partCImg && activeGlyph?.structure !== 'PIN' ? (
                    <img
                      className={'structure-dojo-mid-paper ' + (displayAxis === 'vertical' ? 'is-v' : 'is-h')}
                      src={displayAxis === 'vertical' ? dojoAssets.splitMidV : dojoAssets.splitMidH}
                      alt=""
                      draggable={false}
                    />
                  ) : null}
                  <div className="structure-dojo-scroll-half half-a">
                    <img
                      className={'structure-dojo-split-art ' + (displayAxis === 'vertical' ? 'is-v-left' : 'is-h-top')}
                      src={displayAxis === 'vertical' ? dojoAssets.splitVLeft : dojoAssets.splitHTop}
                      alt=""
                      draggable={false}
                    />
                  </div>
                  <div className="structure-dojo-scroll-half half-b">
                    <img
                      className={'structure-dojo-split-art ' + (displayAxis === 'vertical' ? 'is-v-right' : 'is-h-bottom')}
                      src={displayAxis === 'vertical' ? dojoAssets.splitVRight : dojoAssets.splitHBottom}
                      alt=""
                      draggable={false}
                    />
                  </div>
                  {/* 字圖保持完整字座標對齊，唔喺半邊入面重新置中 */}
                  <div className="structure-dojo-glyph-burst" aria-hidden="true">
                    {slicedImgs ? (
                      <img className="structure-dojo-glyph-img is-part-a" src={slicedImgs.partAImg} alt="" draggable={false} style={glyphStyle} />
                    ) : null}
                    {slicedImgs ? (
                      <img className="structure-dojo-glyph-img is-part-b" src={slicedImgs.partBImg} alt="" draggable={false} style={glyphStyle} />
                    ) : null}
                    {slicedImgs?.partCImg ? (
                      <img className="structure-dojo-glyph-img is-part-c" src={slicedImgs.partCImg} alt="" draggable={false} style={glyphStyle} />
                    ) : null}
                  </div>
                </div>
              )}
            </CanvasStage>

            <div
              className={`structure-dojo-side structure-dojo-monster-side ${monsterGone ? 'is-gone' : ''}`}
            >
              <img src={monsterSrc} alt="" draggable={false} className="structure-dojo-monster-img" />
              <div
                className="structure-dojo-nameplate structure-dojo-nameplate-monster"
                style={{ backgroundImage: `url(${dojoAssets.namePlaque})` }}
              >
                <span>{monsterLabelForLevel(levelId)}</span>
              </div>
            </div>

            <DojoSlashFx width={stageSize.w} height={stageSize.h} event={fxEvent} eventKey={fxKey} />
          </BattleFrame>

          {/* 底中央：結構名橫幅（切中先顯示）；唔重複頂部提示 */}
          <div className="structure-dojo-hud-bottom">
            {testChar && testPhase === 'partial' ? (
              <div className="structure-dojo-ui-banner" style={{ backgroundImage: `url(${dojoAssets.structureBanner})` }}>
                <span>還差一刀！</span>
              </div>
            ) : testChar && testPhase === 'split' ? (
              <div className="structure-dojo-ui-banner" style={{ backgroundImage: `url(${dojoAssets.structureBanner})` }}>
                <span>{(activeGlyph?.structureNameZh ?? '') + '：一刀切！'}</span>
              </div>
            ) : showBanner ? (
              <div className="structure-dojo-ui-banner" style={{ backgroundImage: `url(${dojoAssets.structureBanner})` }}>
                <span>{bannerText}</span>
              </div>
            ) : (
              <div className="structure-dojo-ui-banner is-empty" aria-hidden="true" />
            )}
            {run.complete ? (
              <div className="structure-dojo-complete-inline">
                <button type="button" className="structure-dojo-wood-btn" style={{ backgroundImage: `url(${dojoAssets.btnNext})` }} onClick={replayLevel}>
                  再玩
                </button>
                <button
                  type="button"
                  className="structure-dojo-wood-btn"
                  style={{ backgroundImage: `url(${dojoAssets.btnLevels})` }}
                  onClick={() => {
                    setView('levels');
                    setRun(null);
                  }}
                >
                  關卡
                </button>
              </div>
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}
