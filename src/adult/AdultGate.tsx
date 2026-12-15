// ==========================================
// 大人閘掣：長撳 3 秒先打開大人設定頁。撳住期間有進度條。
// 以下情況即刻取消 (round 5，見 longPress.ts createGuardedLongPress)：
//  放手、手指移動超過約 10px 或離開個掣、第二隻手指掂到畫面任何位置、手掌 (接觸面積大)。
// 掣上面唔顯示任何難度資料 (小朋友睇到嘅只係「大人專用」)。
// 管理員可設 instant：點一下即開（試玩用）。
// ==========================================
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ADULT_GATE_HOLD_MS, createGuardedLongPress, type PointerSample } from './longPress';

function sample(e: PointerEvent | React.PointerEvent): PointerSample {
  return {
    pointerId: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    width: e.width,
    height: e.height,
    pointerType: e.pointerType,
    isPrimary: e.isPrimary,
  };
}

export function AdultGate({
  onOpen,
  /** 管理員：點一下即開，唔使長撳（方便試玩） */
  instant = false,
  label,
  className = '',
}: {
  onOpen: () => void;
  instant?: boolean;
  label?: ReactNode;
  className?: string;
}) {
  const [holding, setHolding] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const gate = useMemo(
    () =>
      createGuardedLongPress(
        () => {
          setHolding(false);
          onOpen();
        },
        undefined,
        { onCancel: () => setHolding(false) },
      ),
    [onOpen],
  );

  // window 層記低畫面上所有 pointer：第二隻手指 / 手掌壓喺其他位都會取消
  useEffect(() => {
    if (instant) return;
    const down = (e: PointerEvent) => gate.anyPointerDown(sample(e));
    const up = (e: PointerEvent) => gate.anyPointerUp(e.pointerId);
    const reset = () => { gate.anyPointerUp(-1); gate.reset(); setHolding(false); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('blur', reset);
    document.addEventListener('visibilitychange', reset);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      window.removeEventListener('blur', reset);
      document.removeEventListener('visibilitychange', reset);
      gate.reset();
    };
  }, [gate, instant]);

  if (instant) {
    return (
      <button
        type="button"
        className={`adult-gate instant ${className}`}
        aria-label={label ? "家長專區（管理員）" : "管理員：進入大人專區"}
        title="管理員：點一下進入"
        onClick={onOpen}
        onContextMenu={(e) => e.preventDefault()}
      >
        <span className="adult-gate-label">{label ?? '🔓 大人專用'}</span>
      </button>
    );
  }

  const start = (e: React.PointerEvent) => {
    e.preventDefault();
    setHolding(gate.buttonDown(sample(e)));
  };
  const move = (e: React.PointerEvent) => {
    if (!gate.isHolding()) return;
    const r = btnRef.current?.getBoundingClientRect();
    const inside = !r || (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
    gate.buttonMove(sample(e), inside);
  };
  const stop = () => {
    gate.buttonEnd();
    setHolding(false);
  };
  const leave = () => {
    gate.buttonEnd('left');
    setHolding(false);
  };

  return (
    <button
      ref={btnRef}
      type="button"
      className={`adult-gate ${holding ? 'holding' : ''} ${className}`}
      aria-label={label ? "家長專區：按住三秒進入；鍵盤請按住空白鍵或 Enter 三秒" : "大人專用：長撳三秒進入設定"}
      title="大人專用：長撳 3 秒"
      style={{ '--hold-ms': `${ADULT_GATE_HOLD_MS}ms` } as React.CSSProperties}
      onKeyDown={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        if (e.repeat) return;
        setHolding(gate.buttonDown({ pointerId: -1, x: 0, y: 0, width: 1, height: 1, pointerType: 'mouse', isPrimary: true }));
      }}
      onKeyUp={(e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return;
        e.preventDefault();
        gate.anyPointerUp(-1);
        stop();
      }}
      onBlur={() => { gate.anyPointerUp(-1); stop(); }}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={stop}
      onPointerLeave={leave}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="adult-gate-fill" aria-hidden="true" />
      <span className="adult-gate-label">{label ?? '🔒 大人專用'}</span>
    </button>
  );
}
