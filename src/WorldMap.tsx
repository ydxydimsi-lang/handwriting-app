import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode, type Dispatch, type SetStateAction } from 'react';
import {
  ARROW_LEFT_SRC,
  ARROW_RIGHT_SRC,
  ARROW_SIZE,
  BACKGROUND_SRC,
  DRAW_ORDER_BACK_TO_FRONT,
  FRAME_COUNT,
  FRAME_DURATION_MS,
  ISLAND_BY_ID,
  MAP_UI,
  VIEWPORT_HEIGHT,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  applyPointerPan,
  applyWheelDeltaX,
  cssToWorld,
  fitHeightViewport,
  clampPan,
  mapArrowPositions,
  hitIsland,
  isClickNotDrag,
  pointerDeltaToWorld,
  shouldCaptureWheel,
  showLeftArrow,
  showRightArrow,
  type IslandDef,
  type IslandId,
} from './worldMap';

const PAN_ANIM_MS = 480;

export function WorldMap({
  onEnterIsland,
  pan,
  setPan,
  toolbar,
}: {
  /** 可進入島：adventure → 個人頁；structure → 結構島道場 */
  onEnterIsland: (id: Extract<IslandId, 'adventure' | 'structure'>) => void;
  pan: number;
  setPan: Dispatch<SetStateAction<number>>;
  toolbar: ReactNode;
}) {
  const [fit, setFit] = useState(() =>
    typeof window === 'undefined'
      ? fitHeightViewport(VIEWPORT_WIDTH_FALLBACK, VIEWPORT_HEIGHT)
      : fitHeightViewport(window.innerWidth, Math.max(1, window.innerHeight)),
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  const displayPan = clampPan(pan, fit.maxPan);
  const panRef = useRef(displayPan);
  panRef.current = displayPan;
  const dragRef = useRef<{
    pointerId: number;
    lastX: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const panAnimRef = useRef<number | null>(null);

  useEffect(() => {
    const updateFit = () => {
      setFit(fitHeightViewport(window.innerWidth, Math.max(1, window.innerHeight)));
    };
    updateFit();
    window.addEventListener('resize', updateFit);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateFit);
    return () => {
      window.removeEventListener('resize', updateFit);
      vv?.removeEventListener('resize', updateFit);
    };
  }, []);

  useEffect(() => {
    setPan((prev) => clampPan(prev, fit.maxPan));
    dragRef.current = null;
  }, [fit.maxPan, fit.scale, setPan]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(
    () => () => {
      if (panAnimRef.current != null) cancelAnimationFrame(panAnimRef.current);
    },
    [],
  );

  const viewportCssSize = useCallback(() => {
    const el = viewportRef.current;
    if (!el) return { w: fit.width, h: fit.height };
    const r = el.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }, [fit.width, fit.height]);

  const animatePanTo = useCallback(
    (target: number) => {
      if (panAnimRef.current != null) cancelAnimationFrame(panAnimRef.current);
      const to = clampPan(target, fit.maxPan);
      if (reducedMotion) {
        setPan(to);
        return;
      }
      const from = panRef.current;
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / PAN_ANIM_MS);
        const eased = t * (2 - t);
        setPan(from + (to - from) * eased);
        if (t < 1) panAnimRef.current = requestAnimationFrame(step);
        else panAnimRef.current = null;
      };
      panAnimRef.current = requestAnimationFrame(step);
    },
    [fit.maxPan, reducedMotion, setPan],
  );

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const el = viewportRef.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      lastX: e.clientX,
      originX: e.clientX,
      originY: e.clientY,
      moved: false,
    };
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const { w } = viewportCssSize();
    const cssDx = e.clientX - drag.lastX;
    drag.lastX = e.clientX;
    const designDx = pointerDeltaToWorld(e.clientX - drag.originX, w, fit.visibleWorldWidth);
    const designDy = pointerDeltaToWorld(e.clientY - drag.originY, w, fit.visibleWorldWidth);
    if (!isClickNotDrag(designDx, designDy)) drag.moved = true;
    if (cssDx !== 0) {
      if (panAnimRef.current != null) {
        cancelAnimationFrame(panAnimRef.current);
        panAnimRef.current = null;
      }
      setPan((prev) => applyPointerPan(prev, cssDx, w, fit.visibleWorldWidth, fit.maxPan));
    }
  };

  const finishPointer = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    const el = viewportRef.current;
    if (el?.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    if (drag.moved || e.type === 'pointercancel') return;
    const rect = el?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const world = cssToWorld(
      e.clientX - rect.left,
      e.clientY - rect.top,
      panRef.current,
      rect.width,
      rect.height,
      fit.visibleWorldWidth,
      fit.maxPan,
    );
    const hit = hitIsland(world.x, world.y);
    if (hit?.enterable && (hit.id === 'adventure' || hit.id === 'structure')) {
      onEnterIsland(hit.id);
    }
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheelNative = (e: WheelEvent) => {
      if (!shouldCaptureWheel(e.deltaX, e.deltaY)) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const w = r.width > 0 ? r.width : fit.width;
      setPan((prev) => applyWheelDeltaX(prev, e.deltaX, w, e.deltaMode, fit.visibleWorldWidth, fit.maxPan));
    };
    el.addEventListener('wheel', onWheelNative, { passive: false });
    return () => el.removeEventListener('wheel', onWheelNative);
  }, [fit.width, fit.visibleWorldWidth, fit.maxPan, setPan]);

  const leftOn = showLeftArrow(displayPan, fit.maxPan);
  const rightOn = showRightArrow(displayPan, fit.maxPan);
  const arrows = mapArrowPositions(fit.visibleWorldWidth);

  /** 右箭：滑向結構島中心；左箭：滑回 0 */
  const panTowardStructure = () => {
    const island = ISLAND_BY_ID.structure;
    const center = island.x + island.width / 2 - fit.visibleWorldWidth / 2;
    animatePanTo(center);
  };

  return (
    <div className="world-map-screen" role="main" aria-label={MAP_UI.title}>
      <div
        ref={viewportRef}
        className="world-map-fit"
        style={{ width: fit.width, height: fit.height }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
      >
        <div
          className="world-map-viewport"
          style={{
            width: fit.visibleWorldWidth,
            height: VIEWPORT_HEIGHT,
            transform: `scale(${fit.scale})`,
          }}
        >
          <div
            className="world-map-world"
            style={{
              width: WORLD_WIDTH,
              height: WORLD_HEIGHT,
              transform: `translate(${-displayPan}px, 0)`,
            }}
          >
            <img
              className="world-map-bg"
              src={BACKGROUND_SRC}
              alt=""
              draggable={false}
              width={WORLD_WIDTH}
              height={WORLD_HEIGHT}
            />
            {DRAW_ORDER_BACK_TO_FRONT.map((id) => {
              const island = ISLAND_BY_ID[id];
              return <IslandLayer key={id} island={island} reducedMotion={reducedMotion} />;
            })}
            {DRAW_ORDER_BACK_TO_FRONT.map((id) => {
              const island = ISLAND_BY_ID[id];
              return <IslandCaption key={`caption-${id}`} island={island} />;
            })}
          </div>
          {leftOn ? (
            <button
              type="button"
              className="world-map-arrow-btn world-map-arrow-btn-left"
              aria-label="向左查看"
              style={{ left: arrows.left.x, top: arrows.left.y, width: ARROW_SIZE, height: ARROW_SIZE }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                animatePanTo(0);
              }}
            >
              <img
                className="world-map-arrow world-map-arrow-left"
                src={ARROW_LEFT_SRC}
                alt=""
                aria-hidden="true"
                draggable={false}
                width={ARROW_SIZE}
                height={ARROW_SIZE}
              />
            </button>
          ) : null}
          {rightOn ? (
            <button
              type="button"
              className="world-map-arrow-btn world-map-arrow-btn-right"
              aria-label="向右查看結構島"
              style={{ left: arrows.right.x, top: arrows.right.y, width: ARROW_SIZE, height: ARROW_SIZE }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                panTowardStructure();
              }}
            >
              <img
                className="world-map-arrow world-map-arrow-right"
                src={ARROW_RIGHT_SRC}
                alt=""
                aria-hidden="true"
                draggable={false}
                width={ARROW_SIZE}
                height={ARROW_SIZE}
              />
            </button>
          ) : null}
          <div className="world-map-copy" aria-hidden="false">
            <p className="world-map-title">{MAP_UI.title}</p>
            <p className="world-map-instruction">{MAP_UI.instruction}</p>
          </div>
        </div>
      </div>
      {toolbar}
    </div>
  );
}

const VIEWPORT_WIDTH_FALLBACK = 1280;

function IslandLayer({ island, reducedMotion }: { island: IslandDef; reducedMotion: boolean }) {
  return (
    <div
      className="world-map-island"
      data-island={island.id}
      style={{
        left: island.x,
        top: island.y,
        width: island.width,
        height: island.height,
      }}
    >
      {reducedMotion ? (
        <img src={island.stillSrc} alt="" draggable={false} width={island.width} height={island.height} />
      ) : (
        <span className="world-map-island-sheet" aria-hidden="true">
          <img
            src={island.sheetSrc}
            alt=""
            draggable={false}
            style={{
              width: `${FRAME_COUNT * 100}%`,
              animationDuration: `${FRAME_COUNT * FRAME_DURATION_MS}ms`,
              animationTimingFunction: `steps(${FRAME_COUNT})`,
            }}
          />
        </span>
      )}
    </div>
  );
}

function IslandCaption({ island }: { island: IslandDef }) {
  const enterLabel =
    island.id === 'structure'
      ? MAP_UI.enterStructure
      : island.id === 'adventure'
        ? MAP_UI.enterAdventure
        : island.displayNameZh;
  return (
    <p
      className={`world-map-caption${island.enterable ? ' is-enterable' : ''}`}
      style={{
        left: island.x + island.width / 2,
        top: island.y + island.height - 18,
      }}
      aria-label={island.enterable ? enterLabel : `${island.displayNameZh}，${MAP_UI.preparing}`}
    >
      <span className="world-map-caption-name">{island.displayNameZh}</span>
      {island.enterable ? null : <span className="world-map-caption-status">{MAP_UI.preparing}</span>}
    </p>
  );
}
