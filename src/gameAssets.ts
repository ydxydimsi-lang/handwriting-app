// ==========================================
// 美術資源清單 (唯一一個寫圖片路徑嘅地方)
// ------------------------------------------
// 圖片放喺 public/game-art/<ART_SET>/<檔名>
//   placeholder：由 /workspace/game-art/approved 定稿 sprite sheet 切出嚟
//                (scripts/make-placeholder-art.py)
//   final      ：設計師交嘅透明底定稿 (/workspace/game-art/final，
//                用 `npm run art:final` 複製入嚟)
// 切換：喺 .env 寫 VITE_ART_SET=final (或者改下面 DEFAULT_ART_SET)。
// 載入次序：ART_SET 圖 → placeholder 圖 (如有) → emoji，任何一張爛咗/
// 未交都唔會令畫面空白。
// 加新圖：喺 ART_FILES 加一行，檔名 = 設計師要交嘅檔名。
// ==========================================
import { BOSS_FLOOR, LEVELS } from './levels';
import { FINAL_IDLE } from './generated/finalArt';
import { DECORATIONS, EFFECTS, SPIRITS, SPIRIT_IDS, type EvolutionStage, type SpiritId } from './progression';

export type ArtSet = 'placeholder' | 'final';
export const DEFAULT_ART_SET: ArtSet = 'placeholder';

interface ViteEnv {
  BASE_URL?: string;
  VITE_ART_SET?: string;
}
const env: ViteEnv = (import.meta as unknown as { env?: ViteEnv }).env ?? {};
export const ART_SET: ArtSet = env.VITE_ART_SET === 'final' ? 'final' : DEFAULT_ART_SET;
const BASE_URL = env.BASE_URL ?? '/';

export interface ArtEntry {
  /** 檔名 (placeholder 同 final 用同一個名) */
  file: string;
  /** 冇圖時嘅後備 emoji */
  emoji: string;
  /** public/game-art/placeholder 入面有冇呢張圖 */
  placeholder: boolean;
  /** 畀設計師睇嘅說明 */
  note: string;
  /** 設計師交付資料夾入面嘅來源路徑 (預設 = file)；art:final 會複製 / 轉換成 file */
  source?: string;
  /** 'idle'：由 native idle sprite sheet + native 靜態圖 自動砌成同 app 正方形圖對齊嘅 sheet */
  build?: 'idle';
  /** build = 'idle' 時用嚟對齊嘅 native 靜態圖 */
  native?: string;
  /** public/ 底下嘅真實照片路徑（優先於 game-art）；例如 photos/sitting.webp */
  publicFiles?: string[];
}

const entry = (file: string, emoji: string, placeholder: boolean, note: string): ArtEntry => ({ file, emoji, placeholder, note });

/** 設計師資料夾名 (final/starters/<folder>/<prefix>-s<stage>…) */
const STARTER_FOLDER: Record<SpiritId, string> = { otter: 'water-otter', bird: 'thunder-bird', bunny: 'leaf-bunny' };

/** 待機動畫 (idle)：4 格、每格 180ms (final/MANIFEST.md) */
export const IDLE_FRAMES = 4;
export const IDLE_FRAME_MS = 180;

/** 一階伙伴攻擊 one-shot：5 完整 pose（打包後 5120×1024）；約 0.42s 對齊飛行 */
export const ATTACK_FRAMES = 5;
export const ATTACK_FRAME_MS = 84;

/** UI 素材 (final/ui/manifest.json)；art:final 會核對 frames / 9-slice 數值 */
export const UI_ART = {
  coinSpin: { frames: 6, frameMs: 100 },
  /** xp-bar-frame@4x：9-slice 8/8/8/8 (native 2px × 4) */
  barFrameSlice: 8,
  /** xp-bar-fill@4x：右邊 4px (native 1px) 唔拉伸 */
  barFillSliceRight: 4,
} as const;

const SPIRIT_EMOJI: Record<SpiritId, [string, string, string]> = {
  otter: ['🦦', '🦦', '🦦'],
  bird: ['🐤', '🦅', '🦅'],
  bunny: ['🐰', '🐇', '🐇'],
};


/**
 * 各關戰鬥環境背景（泡泡洞／墨境／鬼屋／岩洞／火山／城堡）。
 * 注意：game-art/approved/stage*.jpg 是怪物概念／進化排圖，不可當戰鬥底。
 * 真圖：final/bg/bg-lN-<theme>@4x.png → public/game-art/final/bg-lN.png（art:final）。
 * stages/*.jpg 僅作 interim 後備。
 */
export const STAGE_BG_THEMES = ['bubble', 'ink', 'haunted', 'rock', 'volcano', 'castle'] as const;
/** interim 後備（程序紋理）；真圖優先走 ART_SET=final 嘅 bg-lN.png */
export const STAGE_BG_PUBLIC: readonly string[] = [
  'game-art/stages/stage1-bubble.jpg',
  'game-art/stages/stage2-ink.jpg',
  'game-art/stages/stage3-haunted.jpg',
  'game-art/stages/stage4-rock.jpg',
  'game-art/stages/stage5-volcano.jpg',
  'game-art/stages/stage6-castle.jpg',
];

/** 所有圖片 key → 檔案。key 格式：spirit:<id>:<stage> / monster:<level>:<floor> / deco:<id> / fx:<id> / bg:<level> */
export const ART_FILES: Record<string, ArtEntry> = (() => {
  const m: Record<string, ArtEntry> = {};
  for (const id of SPIRIT_IDS) {
    for (const stage of [1, 2, 3] as const) {
      m[`spirit:${id}:${stage}`] = entry(`${id}-${stage}.png`, SPIRIT_EMOJI[id][stage - 1], true, `${SPIRITS[id].names[stage - 1]} (第${stage}階段，透明底)`);
      const dir = `starters/${STARTER_FOLDER[id]}/${id}-s${stage}`;
      m[`idle:spirit:${id}:${stage}`] = {
        ...entry(`${id}-${stage}-idle.png`, '', false, `${SPIRITS[id].names[stage - 1]} 待機動畫 (4 格 × 180ms，自動由 native sheet 砌)`),
        source: `${dir}-idle-sheet.png`,
        native: `${dir}.png`,
        build: 'idle',
      };
      // 一階攻擊 sheet（用戶交稿；s2/s3 未開）
      if (stage === 1) {
        m[`attack:spirit:${id}:1`] = entry(
          `${id}-1-attack-sheet.png`,
          SPIRIT_EMOJI[id][0],
          false,
          `${SPIRITS[id].names[0]} 攻擊動畫 (5 格 × ${ATTACK_FRAME_MS}ms，one-shot；望右)`,
        );
      }
    }
  }
  LEVELS.forEach((lv, i) => {
    const art = lv.artId; // 1–6 對應既有美術檔
    const themeIdx = art - 1;
    lv.minions.forEach((mn, f) => {
      m[`monster:${i}:${f}`] = entry(`l${art}-minion${f + 1}.png`, mn.emoji, true, `${lv.name}第${f + 1}層小怪：${mn.name}`);
    });
    m[`monster:${i}:${BOSS_FLOOR}`] = entry(`l${art}-boss.png`, lv.monster.emoji, true, `${lv.name} boss (戴皇冠)：${lv.monster.name}`);
    for (let f = 0; f <= BOSS_FLOOR; f++) {
      const base = f === BOSS_FLOOR ? `l${art}-boss` : `l${art}-minion${f + 1}`;
      const dir = `monsters/l${art}/${base}-native`;
      m[`idle:monster:${i}:${f}`] = {
        ...entry(`${base}-idle.png`, '', false, `${m[`monster:${i}:${f}`].note} 待機動畫 (4 格 × 180ms)`),
        source: `${dir}-idle-sheet.png`,
        native: `${dir}.png`,
        build: 'idle',
      };
    }
    const theme = STAGE_BG_THEMES[themeIdx] ?? STAGE_BG_THEMES[0];
    m[`bg:${i}`] = {
      ...entry(`bg-l${art}.png`, '', true, `${lv.name}戰鬥環境底（${theme}；final/bg @4x；非進化排圖）`),
      source: `bg/bg-l${art}-${theme}@4x.png`,
      publicFiles: [STAGE_BG_PUBLIC[themeIdx] ?? STAGE_BG_PUBLIC[0]],
    };
  });
  /** 有自繪 placeholder 嘅裝飾 (scripts/make-placeholder-art.py) */
  const DECO_PLACEHOLDERS = new Set(['scarf-red']);
  for (const d of DECORATIONS) m[`deco:${d.id}`] = entry(`deco-${d.id}.png`, d.emoji, DECO_PLACEHOLDERS.has(d.id), `裝飾：${d.name} (透明底，錨點見 decorAnchors.ts)`);
  for (const e of EFFECTS) {
    m[`fx:${e.id}`] = entry(`fx-${e.id}.png`, e.emoji, false, `攻擊特效：${e.name}`);
    // 7-frame one-shot sheet (final/fx-<id>-sheet.png); shop peak + battle impact fallback
    m[`fx-sheet:${e.id}`] = entry(`fx-${e.id}-sheet.png`, e.emoji, false, `攻擊特效動畫 sheet：${e.name} (7 格橫排)`);
    // spirit→monster flight (192×96, tip on RIGHT); extras until art:list catches up
    m[`fx-flight:${e.id}`] = entry(`fx-${e.id}-flight.png`, e.emoji, false, `攻擊飛行：${e.name}`);
    m[`fx-flight-sheet:${e.id}`] = entry(`fx-${e.id}-flight-sheet.png`, e.emoji, false, `攻擊飛行 sheet：${e.name} (7 格 × 192×96)`);
  }
  // shared combat VFX (flight-hit-manifest.json + hurt/manifest.json)
  m['fx:normal'] = entry('fx-normal.png', '✒️', false, '普通攻擊飛行（墨水筆尖）');
  m['fx-sheet:normal'] = entry('fx-normal-sheet.png', '✒️', false, '普通攻擊飛行 sheet (7 格 × 192×96)');
  m['fx:hit'] = entry('fx-hit.png', '💥', false, '撞擊特效 (starburst，可選；主路徑用 fx-<id>-sheet)');
  m['fx-sheet:hit'] = entry('fx-hit-sheet.png', '💥', false, '撞擊特效 sheet (7 格 × 160×160，可選)');
  m['fx:hurt-flash'] = entry('fx-hurt-flash.png', '✨', false, '受擊白閃 (可選)');
  m['fx-sheet:hurt-flash'] = entry('fx-hurt-flash-sheet.png', '✨', false, '受擊白閃 sheet (4 格 × 160×160，可選)');
  m['fx:hurt-overlay'] = entry('fx-hurt-overlay.png', '💫', false, '怪獸受擊 overlay (粉白閃)');
  m['fx-sheet:hurt-overlay'] = entry('fx-hurt-overlay-sheet.png', '💫', false, '怪獸受擊 overlay sheet (6 格 × 256×256)');
  // per-monster hurt reactions (extras; same pixel size as monster PNG)
  for (const hid of ['l1-minion1', 'l1-boss', 'l3-minion1'] as const) {
    m[`hurt:${hid}`] = entry(`hurt-${hid}.png`, '💫', false, `受擊：${hid}`);
    m[`hurt-sheet:${hid}`] = entry(`hurt-${hid}-sheet.png`, '💫', false, `受擊 sheet：${hid} (6 格橫排)`);
  }
  const ui = (key: string, file: string, source: string, emoji: string, note: string) => (m[`ui:${key}`] = { ...entry(file, emoji, false, note), source });
  ui('coin', 'ui-coin.png', 'ui/coin@4x.png', '🪙', 'UI：金幣 icon');
  ui('coin-spin', 'ui-coin-spin.png', 'ui/coin-spin-sheet@4x.png', '🪙', 'UI：金幣轉動 (6 格 × 100ms，橫排)');
  ui('xp-icon', 'ui-xp-icon.png', 'ui/xp-icon@4x.png', '⭐', 'UI：進化進度星星 icon');
  ui('xp-bar-frame', 'ui-xp-bar-frame.png', 'ui/xp-bar-frame@4x.png', '', 'UI：進度條外框 (9-slice 8/8/8/8 @4x)');
  ui('xp-bar-fill', 'ui-xp-bar-fill.png', 'ui/xp-bar-fill@4x.png', '', 'UI：進度條填色 (右 4px 唔拉伸 @4x)');
  // 橫直切換掣（平板戰鬥區左上；手機隱藏）
  ui('orient-portrait', 'ui-btn-orient-portrait.png', 'ui/btn-orient-portrait@4x.png', '📱', 'UI：直版切換掣（預留）');
  ui('orient-landscape', 'ui-btn-orient-landscape.png', 'ui/btn-orient-landscape@4x.png', '📱', 'UI：橫版切換掣（預留）');
  ui('orient-portrait-pressed', 'ui-btn-orient-portrait-pressed.png', 'ui/btn-orient-portrait-pressed@4x.png', '📱', 'UI：直版切換掣按下（預留）');
  ui('orient-landscape-pressed', 'ui-btn-orient-landscape-pressed.png', 'ui/btn-orient-landscape-pressed@4x.png', '📱', 'UI：橫版切換掣按下（預留）');
  // 戰鬥＋書寫 chrome（mockup）；檔放 public/game-art/final/ui/，見該目錄 README
  ui('write-panel-frame', 'ui-write-panel-frame.png', 'ui/write-panel-frame@4x.png', '', 'UI：書寫木框（中心透明；藤蔓／水晶已 bake）');
  ui('write-panel-fill', 'ui-write-panel-fill.png', 'ui/write-panel-fill@4x.png', '', 'UI：撕邊羊皮紙面板底（frame 下）');
  ui('write-panel-9slice', 'ui-write-panel-9slice.png', 'ui/write-panel-9slice.png', '', 'UI：（舊）書寫木框 9-slice；已由 write-panel-frame 取代');
  ui('write-panel-vine', 'ui-write-panel-vine.png', 'ui/write-panel-vine.png', '', 'UI：藤蔓／苔蘚角飾');
  ui('write-panel-crystal-l', 'ui-write-panel-corner-crystal-l.png', 'ui/write-panel-corner-crystal-l.png', '', 'UI：左上藍水晶角飾');
  ui('write-panel-crystal-r', 'ui-write-panel-corner-crystal-r.png', 'ui/write-panel-corner-crystal-r.png', '', 'UI：右上紫水晶角飾');
  ui('mi-grid', 'ui-mi-grid.png', 'ui/mi-grid.png', '', 'UI：米字格底（無字；可選）');
  ui('char-card-parchment', 'ui-char-card-parchment.png', 'ui/char-card-parchment@4x.png', '', 'UI：示範字撕邊羊皮紙底（字由 app 畫）');
  ui('char-card-frame', 'ui-char-card-frame.png', 'ui/char-card-frame.png', '', 'UI：（舊）示範字木牌框；已由 parchment 取代');
  ui('write-btn-tray', 'ui-write-btn-tray.png', 'ui/write-btn-tray@4x.png', '', 'UI：寫字底欄掣托盤（再寫一次／攻擊）');
  ui('btn-erase', 'ui-btn-erase.png', 'ui/btn-erase@4x.png', '🔄', 'UI：再寫一次金掣（空白中心疊字；canonical erase）');
  ui('btn-write-again', 'ui-btn-erase.png', 'ui/btn-erase@4x.png', '🔄', 'UI：再寫一次（alias → btn-erase）');
  ui('btn-write-again-pressed', 'ui-btn-write-again-pressed.png', 'ui/btn-write-again-pressed.png', '🔄', 'UI：再寫一次按下');
  ui('btn-attack', 'ui-btn-attack.png', 'ui/btn-attack@4x.png', '⚔️', 'UI：攻擊紅掣（空白中心疊字）');
  ui('btn-attack-pressed', 'ui-btn-attack-pressed.png', 'ui/btn-attack-pressed.png', '⚔️', 'UI：攻擊按下');
  ui('icon-rewrite', 'ui-icon-rewrite.png', 'ui/icon-rewrite.png', '🔄', 'UI：循環箭嘴 icon');
  ui('icon-swords', 'ui-icon-swords.png', 'ui/icon-swords.png', '⚔️', 'UI：交叉劍 icon');
  ui('heart-full', 'ui-heart-full.png', 'ui/heart-full.png', '❤️', 'UI：愛心滿');
  ui('heart-empty', 'ui-heart-empty.png', 'ui/heart-empty.png', '🖤', 'UI：愛心空');
  ui('hp-bar-frame', 'ui-hp-bar-frame.png', 'ui/hp-bar-frame.png', '', 'UI：華麗 HP 條外框（劍／盾）');
  ui('hp-bar-fill', 'ui-hp-bar-fill.png', 'ui/hp-bar-fill.png', '', 'UI：HP 條填色');
  ui('btn-back', 'ui-btn-back.png', 'ui/btn-back.png', '←', 'UI：返回掣');
  ui('btn-speaker', 'ui-btn-speaker.png', 'ui/btn-speaker.png', '🔊', 'UI：音量掣');
  // 玩前提示（執筆／坐姿）；檔喺 final/ 頂層，詳見 ui/tips/manifest.json
  const tip = (key: string, file: string, emoji: string, note: string) => (m[`tip:${key}`] = entry(file, emoji, false, note));
  tip('posture-sit', 'tip-posture-sit.png', '🪑', '玩前提示：坐姿（真實照片；public/photos/sitting）');
  tip('grip-tripod', 'tip-grip-tripod.png', '✏️', '玩前提示：三指執筆（真實照片；public/photos/grip）');
  tip('grip-fist', 'tip-grip-fist.png', '✊', '玩前提示：整隻手緊握（溫柔對比，可選；唔用紅交叉）');
  tip('label-sit', 'tip-label-sit.png', '', '玩前提示標籤：坐姿端正');
  tip('label-grip', 'tip-label-grip.png', '', '玩前提示標籤：三指執筆');
  tip('label-wrist', 'tip-label-wrist.png', '', '玩前提示標籤：手腕靠桌');
  tip('label-head', 'tip-label-head.png', '', '玩前提示標籤：保持距離');
  tip('labels', 'tip-labels.png', '', '玩前提示：四標籤橫條');
  m['tip:posture-sit'].publicFiles = ['photos/sitting.webp', 'photos/sitting.jpg'];
  m['tip:grip-tripod'].publicFiles = ['photos/grip.webp', 'photos/grip.jpg'];
  // 選單大廳世界背景（login / profile / stage-select）；canonical world-hub* PHOTO，唔用 redraw
  m['bg:world-hub'] = {
    ...entry('world-hub.png', '', false, '選單大廳背景（直式 PHOTO；login/profile/選關）'),
    source: 'bg/world-hub@4x.png',
  };
  m['bg:world-hub-land'] = {
    ...entry('world-hub-land.png', '', false, '選單大廳背景（橫式 PHOTO；login/profile/選關）'),
    source: 'bg/world-hub-land@4x.png',
  };
  return m;
})();

/** 玩前提示圖 key（tip:posture-sit 等） */
export const tipArtKey = (id: string): string => `tip:${id}`;


/** 用緊 final 美術先有 UI 素材 / 待機動畫 (placeholder 冇) */
export const hasFinalArt = (): boolean => ART_SET === 'final';

/** 某個圖片 key 嘅 final 圖 URL (冇就 null) */
export function finalArtUrl(key: string): string | null {
  const e = ART_FILES[key];
  return e && ART_SET === 'final' ? artDir('final') + e.file : null;
}

export const artDir = (set: ArtSet): string => `${BASE_URL}game-art/${set}/`;

/** 按優先次序回傳可嘗試嘅圖片 URL (可能係空 array → 直接用 emoji) */
export function artSources(key: string): string[] {
  const e = ART_FILES[key];
  if (!e) return [];
  const out: string[] = [];
  // tip 真實照片等：publicFiles 仍可優先（見 tip:*）；其餘 final 美術優先於後備
  const publicFirst = key.startsWith('tip:');
  if (publicFirst && e.publicFiles) {
    for (const f of e.publicFiles) out.push(`${BASE_URL}${f}`);
  }
  if (ART_SET === 'final') out.push(artDir('final') + e.file);
  if (e.placeholder) out.push(artDir('placeholder') + e.file);
  if (!publicFirst && e.publicFiles) {
    for (const f of e.publicFiles) out.push(`${BASE_URL}${f}`);
  }
  return out;
}

export const artEmoji = (key: string): string => ART_FILES[key]?.emoji ?? '❓';

export const spiritArtKey = (id: SpiritId, stage: EvolutionStage): string => `spirit:${id}:${stage}`;
export const monsterArtKey = (levelIdx: number, floor: number): string => `monster:${levelIdx}:${floor}`;
export const decoArtKey = (id: string): string => `deco:${id}`;
export const fxArtKey = (id: string): string => `fx:${id}`;
export const fxSheetArtKey = (id: string): string => `fx-sheet:${id}`;

/** final 特效 sheet 資訊 (冇 / 唔係 final → null)；幀數 / 時序跟 MANIFEST + shop/fx/manifest.json + flight-hit-manifest.json */
export const FX_SHEET = {
  frames: 7,
  /** per-effect shop peak / impact-style sheet frame duration (ms) */
  frameMs: { boom: 70, snow: 75, stars: 70, rainbow: 80, hearts: 70, sparkle: 65 } as Record<string, number>,
  flightFrames: 7,
  /** flight + normal bolt; tip on RIGHT; 192×96 app */
  flightFrameMs: { boom: 70, snow: 70, stars: 70, rainbow: 75, hearts: 70, sparkle: 65, normal: 70 } as Record<string, number>,
  flightSize: { w: 180, h: 90 }, // display size (~2×; OT hit-and-style-a: clearer flight)
  /** shop / themed impact burst display size (px); was 72→132 — OT: bigger + higher contrast hit */
  impactSize: 176,
  /** CSS fx-fly duration; impact / hurt mount after this (ms) */
  flightTravelMs: 420,
  /** from hit start until unmount flight+impact+hurt (flightTravelMs + boom ~0.75s) */
  hitVisibleMs: 1200,
  hitFrames: 7,
  hitFrameMs: 70,
  /** optional generic hurt-flash (spirit-side); 4 frames */
  hurtFlashFrames: 4,
  hurtFlashFrameMs: 70,
  /** monster hurt overlay + per-monster sheets (hurt/manifest.json) */
  hurtFrames: 6,
  hurtFrameMs: 90,
} as const;

/** monsters that have dedicated hurt sheets (levelIdx:floor → base id) */
export const HURT_MONSTER_IDS: Record<string, string> = {
  '0:0': 'l1-minion1',
  [`0:${BOSS_FLOOR}`]: 'l1-boss',
  '5:0': 'l3-minion1', // T3 獨體字（artId 3）
};

function sheetInfo(key: string, frames: number, frameMs: number): { url: string; frames: number; frameMs: number } | null {
  if (ART_SET !== 'final' || !ART_FILES[key]) return null;
  return { url: artDir('final') + ART_FILES[key].file, frames, frameMs };
}

export function fxSheetFor(id: string): { url: string; frames: number; frameMs: number } | null {
  return sheetInfo(`fx-sheet:${id}`, FX_SHEET.frames, FX_SHEET.frameMs[id] ?? 70);
}

/** spirit→monster flight sheet for a shop effect; falls back to normal bolt */
export function fxFlightFor(effectId: string): { url: string; frames: number; frameMs: number; w: number; h: number } | null {
  const ms = FX_SHEET.flightFrameMs[effectId] ?? FX_SHEET.flightFrameMs.normal;
  const sheet = sheetInfo(`fx-flight-sheet:${effectId}`, FX_SHEET.flightFrames, ms) ?? sheetInfo('fx-sheet:normal', FX_SHEET.flightFrames, FX_SHEET.flightFrameMs.normal);
  if (!sheet) return null;
  return { ...sheet, w: FX_SHEET.flightSize.w, h: FX_SHEET.flightSize.h };
}

/** optional generic starburst — NOT for shop FX landings (use fxImpactFor) */
export function fxHitSheet(): { url: string; frames: number; frameMs: number } | null {
  return sheetInfo('fx-sheet:hit', FX_SHEET.hitFrames, FX_SHEET.hitFrameMs);
}

/** impact after flight: themed fx-<id>-sheet; normal → null (caller uses ink wash) */
export function fxImpactFor(effectId: string): { url: string; frames: number; frameMs: number } | null {
  if (!effectId || effectId === 'normal') return null;
  return fxSheetFor(effectId);
}

export function fxHurtFlashSheet(): { url: string; frames: number; frameMs: number } | null {
  return sheetInfo('fx-sheet:hurt-flash', FX_SHEET.hurtFlashFrames, FX_SHEET.hurtFlashFrameMs);
}

export function fxHurtOverlaySheet(): { url: string; frames: number; frameMs: number } | null {
  return sheetInfo('fx-sheet:hurt-overlay', FX_SHEET.hurtFrames, FX_SHEET.hurtFrameMs);
}

/** per-monster hurt sheet if this floor has one */
export function fxHurtFor(levelIdx: number, floor: number): { url: string; frames: number; frameMs: number; monsterId: string } | null {
  const mid = HURT_MONSTER_IDS[`${levelIdx}:${floor}`];
  if (!mid) return null;
  const sheet = sheetInfo(`hurt-sheet:${mid}`, FX_SHEET.hurtFrames, FX_SHEET.hurtFrameMs);
  return sheet ? { ...sheet, monsterId: mid } : null;
}
export const bgArtKey = (levelIdx: number): string => `bg:${levelIdx}`;
/** 選單大廳世界背景（直／橫）；只回 world-hub*，唔會係 redraw */
export const worldHubArtKey = (orient: 'portrait' | 'landscape' = 'portrait'): string =>
  orient === 'landscape' ? 'bg:world-hub-land' : 'bg:world-hub';
/** 橫直切換掣（portrait | landscape | *-pressed） */
export const orientArtKey = (kind: 'portrait' | 'landscape' | 'portrait-pressed' | 'landscape-pressed'): string => `ui:orient-${kind}`;

export interface IdleInfo {
  url: string;
  frames: number;
  frameMs: number;
  /** app 正方形圖嘅邊長 (px) */
  size: number;
  /** sheet 每格每邊多出嘅透明位 (px，同 size 同一單位) */
  pad: number;
  /** 每格頭部上下移 (% 圖框)，裝飾跟住郁 */
  bob: number[];
}

/** 九關共用 1–6 美術：monster 一律經 artId 對應舊 FINAL_IDLE（唔可用 levelIdx 直讀，否則 T1b–T3 會播錯主題） */
function finalIdleEntry(key: string): (typeof FINAL_IDLE)[string] | undefined {
  const m = /^monster:(\d+):(\d+)$/.exec(key);
  if (m) {
    const lv = LEVELS[Number(m[1])];
    if (!lv) return undefined;
    return FINAL_IDLE[`monster:${lv.artId - 1}:${m[2]}`];
  }
  return FINAL_IDLE[key];
}

export const attackArtKey = (id: SpiritId, stage: EvolutionStage): string => `attack:spirit:${id}:${stage}`;

export interface AttackInfo {
  url: string;
  frames: number;
  frameMs: number;
}

/** 一階伙伴攻擊 one-shot sheet（冇 / 非 final / 非 s1 → null） */
export function attackFor(id: SpiritId, stage: EvolutionStage): AttackInfo | null {
  if (ART_SET !== 'final' || stage !== 1) return null;
  const key = attackArtKey(id, stage);
  if (!ART_FILES[key]) return null;
  return { url: artDir('final') + ART_FILES[key].file, frames: ATTACK_FRAMES, frameMs: ATTACK_FRAME_MS };
}

/** spirit / monster key 嘅 final 待機動畫 (冇 / 唔係 final 美術 → null，用靜態圖) */
export function idleFor(key: string): IdleInfo | null {
  if (ART_SET !== 'final') return null;
  const m = finalIdleEntry(key);
  if (!m || !ART_FILES[`idle:${key}`]) return null;
  return { url: artDir('final') + m.file, frames: m.frames, frameMs: m.frameMs, size: m.size, pad: m.pad, bob: m.bob };
}
