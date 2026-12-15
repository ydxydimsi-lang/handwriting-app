/**
 * 窄／矮／平板畫面：確保「寫字格 → 攻擊／寫好了结」成段在可視區內，兒童不必自行捲動。
 * 純函數 planScroll／calcBoardSize 方便測試；keepInView 才動 window。
 */

/** 窄畫面 (< 900px)；闊於此仍用上戰鬥／下書寫，但寫字格可稍大 */
export const NARROW_MAX_WIDTH = 899;

/** 寫字格最小／最大邊長 (px) */
export const BOARD_MIN = 160;
export const BOARD_MAX = 380;
/** 平板／闊屏上限（上戰鬥下書寫仍要留 arena） */
export const BOARD_MAX_WIDE = 420;

/**
 * 依可視區計寫字格邊長。
 * layout-ot-plaque-c-fix2：吃滿寫面洞且清木框／藤；四邊紅可見；目標 ≥280（平板／闊屏 ≥320）。
 * - 手機直：writeShare 對齊 CSS 38/62；wood 頂 16cqh；stack 底 pad 清 mid 唇；tray ≥64
 * - 手機橫矮：CSS 左右 38/62，高度幾乎滿；reserve 收窄令格 ≥280（tray 保持 compact）
 * - 平板／闊屏：加大 framePad 估測清唇；橫版硬頂 360→324
 */
export function calcBoardSize(vw: number, vh: number): number {
  const narrow = vw <= NARROW_MAX_WIDTH;
  const landscape = vw > vh;
  // layout-ot-plaque-c：窄直側並排示範牌（max~38）＋左 inset 清唇；board≥280；sideTarget 64
  // 橫矮手機 side=0；木框 chrome 橫向略收
  // layout-ot-demo-side：平板窄直側牌 ≥64 墨水 → sideTarget 100→120（board 仍 ≥320）
  const sideTarget = narrow ? (landscape && vh < 600 ? 0 : vw <= 500 ? 64 : 120) : 48;
  const frameChromeX = narrow ? (vw <= 500 ? 36 : 44) : 32;
  const maxBoard = narrow ? BOARD_MAX : BOARD_MAX_WIDE;
  let byWidth = Math.min(maxBoard, Math.max(BOARD_MIN, vw - frameChromeX - sideTarget));

  let reserve: number;
  if (landscape && vh < 600 && narrow) {
    // 橫放手機：CSS 左右分欄，寫面近滿高；plaque 同行；compact tray
    // reserve≈110 → board≥280（390 高）；再低會頂穿 feedback／tray
    reserve = Math.min(150, Math.max(110, vh - 280));
  } else if (!landscape) {
    // 直向：OT 書寫 ~62%（對齊 CSS 38/62；舊 phone 0.58 低估洞高）
    // board = writeHalf - writeChrome（任意 writeShare 都啱）
    const topChrome = narrow ? 44 : 56;
    const usable = Math.max(BOARD_MIN * 2, vh - topChrome);
    const writeShare = narrow ? 0.62 : 0.5;
    const writeHalf = Math.round(usable * writeShare);
    let writeChrome: number;
    if (narrow && vw > 500) {
      // layout-ot-plaque-c-fix2：wood 頂～16cqh＋底 8cqh；mid 唇 reserve；貼 floor ≥320
      // （舊 +140 → board 334 裁 stack ~5px）
      const framePadY = Math.round(writeHalf * 0.22);
      writeChrome = framePadY + 154;
      const holeW = Math.max(BOARD_MIN, vw - Math.round(vw * 0.11) - sideTarget);
      byWidth = Math.min(byWidth, holeW);
    } else if (narrow) {
      // layout-ot-plaque-c-fix2：inner 16cqh 清頂紅／藤；tray~126＋mid 唇 reserve；
      // board 貼 floor 280（舊 136 → stack 裁底 3px 食紅邊）
      const framePadY = Math.round(writeHalf * 0.16);
      writeChrome = framePadY + (vh <= 700 ? 135 : 141);
    } else {
      writeChrome = 168;
    }
    const arenaHalf = usable - writeHalf;
    reserve = topChrome + arenaHalf + writeChrome;
  } else if (!narrow) {
    // 平板／桌面橫向但未用左右分欄偏好時，仍預留上半對峙
    const topChrome = 56;
    const usable = Math.max(BOARD_MIN * 2, vh - topChrome);
    const writeHalf = Math.round(usable * 0.5);
    reserve = topChrome + writeHalf + 132;
  } else if (vh <= 600) {
    reserve = 340;
  } else if (vh <= 750) {
    reserve = 380;
  } else if (vh <= 900) {
    reserve = 420;
  } else {
    reserve = 460;
  }
  return Math.max(BOARD_MIN, Math.min(byWidth, vh - reserve));
}

export function planScroll(
  top: number,
  bottom: number,
  viewportH: number,
  scrollY: number,
  margin = 8,
): number | null {
  const t = top - margin;
  const b = bottom + margin;
  if (t >= 0 && b <= viewportH) return null;
  if (b - t > viewportH) return Math.max(0, scrollY + t);
  if (t < 0) return Math.max(0, scrollY + t);
  return Math.max(0, scrollY + (b - viewportH));
}

/**
 * 將 topEl→bottomEl 捲入可視區。
 * bottomInset：底部固定欄高度；若 bottomEl 本身是 fixed，改用 topEl 底對齊。
 */
export function keepInView(
  topEl: Element | null,
  bottomEl: Element | null,
  smooth = true,
  bottomInset = 0,
): void {
  if (!topEl || !bottomEl || typeof window === 'undefined') return;
  const a = topEl.getBoundingClientRect();
  const b = bottomEl.getBoundingClientRect();
  const bottomFixed =
    typeof window.getComputedStyle === 'function' &&
    window.getComputedStyle(bottomEl).position === 'fixed';
  const contentBottom = bottomFixed ? a.bottom : b.bottom;
  const viewH = Math.max(0, window.innerHeight - (bottomFixed ? b.height : bottomInset));
  const y = planScroll(a.top, contentBottom, viewH, window.scrollY);
  if (y === null) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: y, behavior: smooth && !reduce ? 'smooth' : 'auto' });
}

export function isNarrow(): boolean {
  return typeof window !== 'undefined' && window.innerWidth <= NARROW_MAX_WIDTH;
}

/** 平板／闊屏 (≥ 900px)：可顯示橫直切換掣 */
export function isTablet(): boolean {
  return typeof window !== 'undefined' && window.innerWidth > NARROW_MAX_WIDTH;
}

export type BattleLayout = 'portrait' | 'landscape';

const LAYOUT_KEY = 'hw-battle-layout';

/** 讀取／寫入本次 session 嘅戰鬥橫直偏好（預設橫版＝左戰鬥／右書寫） */
export function loadBattleLayout(): BattleLayout {
  if (typeof sessionStorage === 'undefined') return 'landscape';
  try {
    const v = sessionStorage.getItem(LAYOUT_KEY);
    if (v === 'portrait') return 'portrait';
    if (v === 'landscape') return 'landscape';
    return 'landscape';
  } catch {
    return 'landscape';
  }
}

export function saveBattleLayout(layout: BattleLayout): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(LAYOUT_KEY, layout);
  } catch {
    /* ignore quota / private mode */
  }
}

/**
 * 冒險島只做橫版：左戰鬥／右書寫。直向切換已刪。
 */
export function resolveBattleLayout(
  _vw: number,
  _vh: number,
  _preference: BattleLayout,
): BattleLayout {
  return 'landscape';
}

/**
 * 平板橫版（戰鬥左／寫字右）：右側約 60% 闊（OT）、幾乎滿高；
 * 扣木框洞 pad＋範字卡＋評語＋攻擊列，格仔同攻擊掣一齊入洞。
 * layout-ot-plaque-c-fix2：硬頂 360→324，目標 ≥320；紅框四邊入洞（含底 mid 唇）。
 */
export function calcBoardSizeForLayout(vw: number, vh: number, layout: BattleLayout): number {
  if (layout === 'landscape' && vw > NARROW_MAX_WIDTH) {
    // layout-ot-demo-side：側牌 ≥64 墨水清唇；sidePlaque 96→120；board 硬頂仍 320
    const sidePlaque = 120;
    const byW = Math.floor(vw * 0.6) - 48 - sidePlaque;
    const panelH = vh - 52;
    const framePadY = Math.round(panelH * 0.24);
    // tray~130 + mid 唇 + feedback-row chrome；feedback overlay
    const byH = panelH - framePadY - 18 - 130 - 36;
    return Math.max(BOARD_MIN, Math.min(BOARD_MAX_WIDE, 320, byW, byH));
  }
  // 橫視口但 stack（idea／portrait 偏好）：寫半 ~62%，唔好用 landscape calc 估大格
  if (layout === 'portrait' && vw > vh && vw > NARROW_MAX_WIDTH) {
    const topChrome = 52;
    const usable = Math.max(BOARD_MIN * 2, vh - topChrome);
    const writeHalf = Math.round(usable * 0.62);
    const framePadY = Math.round(writeHalf * 0.16);
    // tray 抬高預留 slot≥64
    const writeChrome = framePadY + 156;
    const byH = writeHalf - writeChrome;
    const byW = Math.min(BOARD_MAX_WIDE, vw - 96);
    return Math.max(BOARD_MIN, Math.min(BOARD_MAX_WIDE, byW, byH));
  }
  // 直版／窄機：同 calcBoardSize（已扣木框＋寫半區），保證米字格落入 writing panel
  return calcBoardSize(vw, vh);
}

/** 慣用手：右利＝示範左／格右（預設）；左利＝示範右／格左，寫字手唔遮示範 */
export type WriteHandedness = 'right' | 'left';

const HAND_KEY = 'hw-write-handedness';

/** 讀取／寫入本次 session 嘅慣用手（預設右利＝demo LEFT） */
export function loadWriteHandedness(): WriteHandedness {
  if (typeof sessionStorage === 'undefined') return 'right';
  try {
    const v = sessionStorage.getItem(HAND_KEY);
    if (v === 'left') return 'left';
    if (v === 'right') return 'right';
    return 'right';
  } catch {
    return 'right';
  }
}

export function saveWriteHandedness(hand: WriteHandedness): void {
  if (typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(HAND_KEY, hand);
  } catch {
    /* ignore quota / private mode */
  }
}
