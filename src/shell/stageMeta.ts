// 選關卡顯示名／色調／訓練重點（九節點：T1a/b/c + 認識筆劃 + T2–T6）
import { LEVELS } from '../levels';
import { artSources, bgArtKey } from '../gameAssets';

export interface StageMeta {
  levelIdx: number;
  id: number;
  /** 書面關名（地圖用） */
  mapName: string;
  /** 本關訓練重點（書面繁中，選關卡卡片顯示） */
  focus: string;
  /** 短標籤 */
  focusTag: string;
  tone: 'bubble' | 'ink' | 'haunted' | 'rock' | 'volcano' | 'castle';
  /** 戰鬥環境底圖（若有） */
  bgUrl: string | null;
}

const MAP_NAMES = [
  '泡泡洞窟・基礎',
  '泡泡洞窟・進階',
  '泡泡洞窟・組合',
  '筆劃學堂',
  '墨水沼澤',
  '幽靈古堡',
  '岩石峽谷',
  '火山熔岩',
  '紫晶王城',
] as const;

const TONES = [
  'bubble',
  'bubble',
  'bubble',
  'ink',
  'ink',
  'haunted',
  'rock',
  'volcano',
  'castle',
] as const;

const FOCUS_TAGS = [
  '形狀基礎',
  '形狀進階',
  '形狀組合',
  '認識筆劃',
  '筆畫書寫',
  '獨體字',
  '合體字',
  '幼小銜接',
  '小學字',
] as const;

const FOCUS_BLURBS = [
  '直線、橫線、圓形、弧線與十字（適合 K1・約三至四歲）',
  '斜線、轉角、正方形與交叉（適合 K2・約四至五歲）',
  '三角形、剔號與格子組合（適合 K3・約五至六歲）',
  '抄寫基本與複合筆劃（認識名稱）',
  '基本與複合筆畫書寫練習',
  '獨體簡單字',
  '簡單合體字（幼稚園高班）',
  '包圍結構與較多筆畫（幼小銜接）',
  '複雜多部件字（小學）',
] as const;

export function stageMetas(): StageMeta[] {
  return LEVELS.map((lv, i) => {
    const srcs = artSources(bgArtKey(i));
    return {
      levelIdx: i,
      id: lv.id,
      mapName: MAP_NAMES[i] ?? lv.name,
      focus: FOCUS_BLURBS[i] ?? lv.name,
      focusTag: FOCUS_TAGS[i] ?? lv.name,
      tone: TONES[i] ?? 'bubble',
      bgUrl: srcs[0] ?? null,
    };
  });
}

/** 大人／OT 可按能力直選任何關；唔強制順住打（規格 2026-10-21） */
export function isStageUnlocked(_levelIdx: number, _clearedLevels: number[]): boolean {
  return true;
}

/** 筆劃學堂（T1s／認識筆劃，levelIdx 3）走練習模式；其餘關卡走戰鬥／地下城 */
export function stagePlayMode(levelIdx: number): 'practice' | 'battle' {
  return levelIdx === 3 ? 'practice' : 'battle';
}
