// ==========================================
// 寫完即時 juice（Batch A + Phase1）— 輕量；唔蓋米字格
// OT：預設輕；特效關／prefers-reduced-motion → 全關；寫錯唔加驚嚇
// ==========================================
import { useEffect, useState, type ReactNode } from 'react';
import type { Tier } from './scoring';

const JUICE_MS = 480;
const JUICE_MS_OKAY = 400;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 包住 board-lock：成功粒子沿外框；差則溫柔搖；pointer-events:none，唔擋筆跡 */
export function WriteJuice({
  tier,
  pulseKey,
  children,
  /** Phase1 OT：大人「特效關」→ false；預設 true（輕） */
  visualFxEnabled = true,
}: {
  tier: Tier | null;
  /** 每次交卷遞增，重播動畫 */
  pulseKey: number;
  children: ReactNode;
  visualFxEnabled?: boolean;
}) {
  const [active, setActive] = useState<Tier | null>(null);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    setReduced(prefersReducedMotion());
  }, []);

  const fxOn = visualFxEnabled && !reduced;

  useEffect(() => {
    if (!tier || pulseKey <= 0) {
      // Floor advance / goTo nulls tier — drop leftover success glow immediately.
      if (!tier) setActive(null);
      return;
    }
    setActive(tier);
    const ms = !fxOn ? 160 : tier === 'okay' ? JUICE_MS_OKAY : JUICE_MS;
    const t = window.setTimeout(() => setActive(null), ms);
    return () => window.clearTimeout(t);
  }, [pulseKey, tier, fxOn]);

  // 成功：短促明確回饋；poor：只溫柔搖（唔閃、唔粒子）；特效關／reduced → 全靜
  const showSparkle = fxOn && (active === 'good' || active === 'okay');
  const showShake = fxOn && active === 'poor';
  const showSuccessGlow = fxOn && (active === 'good' || active === 'okay');

  return (
    <div
      className={`write-juice${showSparkle ? ' juice-sparkle' : ''}${showShake ? ' juice-shake' : ''}${showSuccessGlow ? ' juice-success' : ''}${!fxOn ? ' juice-reduced' : ''}${active === 'good' ? ' juice-good' : ''}${active === 'okay' ? ' juice-okay' : ''}`}
      data-juice={active ?? ''}
      data-fx={fxOn ? 'light' : 'off'}
    >
      {children}
      {showSparkle ? (
        <div className="write-juice-fx" aria-hidden="true">
          {Array.from({ length: active === 'good' ? 10 : 6 }, (_, i) => (
            <span key={`${pulseKey}-${i}`} className={`juice-dot d${i % 8}`} />
          ))}
          <span className="juice-ring" />
        </div>
      ) : null}
    </div>
  );
}

/** 血條旁飄字：只顯示整數傷害（唔顯示公式） */
export function DamageFloater({ amount, pulseKey }: { amount: number; pulseKey: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (amount <= 0 || pulseKey <= 0) return;
    setShow(true);
    const t = window.setTimeout(() => setShow(false), prefersReducedMotion() ? 200 : 700);
    return () => window.clearTimeout(t);
  }, [amount, pulseKey]);
  if (!show || amount <= 0) return null;
  return (
    <span className="dmg-float" key={pulseKey} aria-hidden="true">
      −{amount}
    </span>
  );
}

/** 短 toast（印章／任務／寫錯再試）；書面繁中
 *  placement=write-center：置中米字格／寫字區（OT wrong-feedback）
 *  時長 ~2.2s（落喺 1.5–2.5s）
 */
export function SoftToast({
  text,
  pulseKey,
  placement = 'viewport',
}: {
  text: string | null;
  pulseKey: number;
  placement?: 'viewport' | 'write-center';
}) {
  const [visible, setVisible] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!text || pulseKey <= 0) return;
    setMsg(text);
    setVisible(true);
    const t = window.setTimeout(() => setVisible(false), 2200);
    return () => window.clearTimeout(t);
  }, [text, pulseKey]);
  if (!visible || !msg) return null;
  const placeClass = placement === 'write-center' ? ' soft-toast-write-center' : '';
  return (
    <div className={`soft-toast${placeClass}`} role="status">
      {msg}
    </div>
  );
}
