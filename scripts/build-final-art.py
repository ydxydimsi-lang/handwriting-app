#!/usr/bin/env python3
"""art:final 嘅圖片處理部分 (由 scripts/sync-final-art.ts 呼叫，stdin = job JSON)。

1. 由 native idle sprite sheet 砌出同 app 正方形圖 (例如 otter-1.png) 完全對齊嘅
   待機動畫 sheet：每格 = (S + 2*pad) 正方形，4 格橫排；pad 留位畀超出原圖框嘅動作。
2. 核對 MANIFEST.md 表入面每個檔案存在 + 尺寸啱；核對 ui/manifest.json。
3. 輸出 src/generated/finalArt.ts (FINAL_IDLE 動畫資料 + FINAL_ANCHORS 錨點)。
stdout = 報告 JSON。
"""
import json, os, re, sys
import numpy as np
from PIL import Image

job = json.load(sys.stdin)
SRC, DEST, GEN = job['src'], job['dest'], job['gen']
report = {'idleBuilt': [], 'idleMissing': [], 'manifestMissing': [], 'manifestSizeMismatch': [], 'uiMismatch': [], 'alignWarnings': [], 'anchorsProblems': []}


def rgba(p):
    return Image.open(p).convert('RGBA')


def best_shift(a, b, maxd=4):
    """b 相對 a 嘅垂直位移 (native px)"""
    best = (0, None)
    for dy in range(-maxd, maxd + 1):
        e = int((np.abs(a - np.roll(b, -dy, axis=0)).sum(axis=2) > 30).sum())
        if best[1] is None or e < best[1]:
            best = (dy, e)
    return best[0]


idle_meta = {}
for it in job['idle']:
    sheet_p, nat_p, app_p = (os.path.join(SRC, it[k]) for k in ('source', 'native', 'app'))
    if not all(os.path.exists(p) for p in (sheet_p, nat_p, app_p)):
        report['idleMissing'].append({'key': it['key'], 'need': [it[k] for k in ('source', 'native', 'app') if not os.path.exists(os.path.join(SRC, it[k]))]})
        continue
    app, nat, sheet = rgba(app_p), rgba(nat_p), rgba(sheet_p)
    S = app.size[0]
    nw, nh = nat.size
    frames = job['frames']
    if sheet.size != (nw * frames, nh):
        report['alignWarnings'].append(f"{it['source']}: sheet {sheet.size} != {frames} x native {nat.size}")
        continue
    up = 4
    n4 = nat.resize((nw * up, nh * up), Image.NEAREST)
    ab, nb = app.getbbox(), n4.getbbox()
    dx, dy = ab[0] - nb[0], ab[1] - nb[1]
    A = np.array(app)
    N = np.array(n4)
    if not (A[ab[1]:ab[3], ab[0]:ab[2]].shape == N[nb[1]:nb[3], nb[0]:nb[2]].shape and (A[ab[1]:ab[3], ab[0]:ab[2]] == N[nb[1]:nb[3], nb[0]:nb[2]]).all()):
        report['alignWarnings'].append(f"{it['app']}: app 圖同 native×4 對唔齊，idle 位置可能有少少偏差")
    fr = [sheet.crop((k * nw, 0, (k + 1) * nw, nh)) for k in range(frames)]
    if (np.array(fr[0]) != np.array(nat)).any():
        report['alignWarnings'].append(f"{it['source']}: 第 0 格同靜態圖唔同")
    # 需要幾多 pad (4x px) 先唔會切走動作
    over = 0
    for f in fr:
        b = f.getbbox()
        if not b:
            continue
        x0, y0, x1, y1 = b[0] * up + dx, b[1] * up + dy, b[2] * up + dx, b[3] * up + dy
        over = max(over, -x0, -y0, x1 - S, y1 - S)
    pad = max(8, -(-over // 4) * 4)
    F = S + 2 * pad
    out = Image.new('RGBA', (F * frames, F), (0, 0, 0, 0))
    for k, f in enumerate(fr):
        f4 = f.resize((nw * up, nh * up), Image.NEAREST)
        cell = Image.new('RGBA', (F, F), (0, 0, 0, 0))
        cell.paste(f4, (dx + pad, dy + pad), f4)
        out.paste(cell, (k * F, 0))
    out.save(os.path.join(DEST, it['file']), optimize=True)
    a0 = np.array(fr[0]).astype(int)
    top = slice(0, nh // 3)
    bob = [round(best_shift(a0[top], np.array(f).astype(int)[top]) * up / S * 100, 3) for f in fr]
    idle_meta[it['key']] = {'file': it['file'], 'size': S, 'pad': pad, 'frames': frames, 'frameMs': job['frameMs'], 'bob': bob}
    report['idleBuilt'].append(it['file'])

# MANIFEST.md 核對 (只核對 final/ 入面嘅檔案；../preview 嘅 GIF 唔理)
man = os.path.join(SRC, 'MANIFEST.md')
if os.path.exists(man):
    for line in open(man, encoding='utf-8'):
        m = re.match(r'^\|\s*([^|\s]+\.(?:png|gif|jpg))\s*\|[^|]*\|\s*(\d+)x(\d+)\s*\|', line)
        if not m or m.group(1).startswith('../'):
            continue
        p = os.path.join(SRC, m.group(1))
        if not os.path.exists(p):
            report['manifestMissing'].append(m.group(1))
            continue
        sz = Image.open(p).size
        if sz != (int(m.group(2)), int(m.group(3))):
            report['manifestSizeMismatch'].append(f'{m.group(1)}: MANIFEST {m.group(2)}x{m.group(3)}, 實際 {sz[0]}x{sz[1]}')

# ui/manifest.json 核對
uim = os.path.join(SRC, 'ui', 'manifest.json')
if os.path.exists(uim):
    files = {f['filename']: f for f in json.load(open(uim, encoding='utf-8'))['files']}
    exp = job['uiExpect']
    def chk(name, field, want):
        got = files.get(name, {}).get(field)
        if got != want:
            report['uiMismatch'].append(f'{name}.{field}: 預期 {want}, manifest {got}')
    chk('coin-spin-sheet@4x.png', 'frames', exp['coinFrames'])
    chk('coin-spin-sheet@4x.png', 'frame_duration_ms', exp['coinMs'])
    chk('xp-bar-frame@4x.png', 'nine_slice', [exp['frameSlice']] * 4)
    chk('xp-bar-fill@4x.png', 'nine_slice', [0, 0, exp['fillRight'], 0])
    for name, f in files.items():
        p = os.path.join(SRC, 'ui', name)
        if not os.path.exists(p):
            report['manifestMissing'].append('ui/' + name)
        elif Image.open(p).size != (f['width'], f['height']):
            report['manifestSizeMismatch'].append(f"ui/{name}: manifest {f['width']}x{f['height']}, 實際 {Image.open(p).size}")
else:
    report['manifestMissing'].append('ui/manifest.json')

# anchors.json → % (0–100)
anchors = {}
ap = os.path.join(SRC, 'anchors.json')
if os.path.exists(ap):
    raw = json.load(open(ap, encoding='utf-8'))
    for key in job['anchorKeys']:
        fn = key + '.png'
        v = raw.get(fn)
        if not v:
            report['anchorsProblems'].append(f'anchors.json 冇 {fn}')
            continue
        if os.path.exists(os.path.join(SRC, fn)) and list(Image.open(os.path.join(SRC, fn)).size) != v.get('size'):
            report['anchorsProblems'].append(f'{fn}: anchors size {v.get("size")} 同圖片唔同')
        o = {}
        for t in ('headTop', 'skullTop', 'eyes', 'eyeLeft', 'eyeRight', 'neck', 'headSide'):
            if v.get(t):
                o[t] = {'x': round(v[t]['nx'] * 100, 2), 'y': round(v[t]['ny'] * 100, 2)}
        if v.get('headWidth') and v.get('size'):
            o['headWidth'] = round(v['headWidth'] / v['size'][0] * 100, 2)
        if 'neckWidthNorm' in v:
            o['neckWidth'] = round(v['neckWidthNorm'] * 100, 2)
        o['notes'] = v.get('notes', '')
        anchors[key] = o
else:
    report['anchorsProblems'].append('冇 anchors.json')


# shop/deco-anchors.json → suggested SPIRIT_ANCHORS (hat-seat / scarf-seat ready-to-use)
suggested = {}
dap = os.path.join(SRC, 'shop', 'deco-anchors.json')
if os.path.exists(dap):
    raw_deco = json.load(open(dap, encoding='utf-8'))
    vals = (raw_deco.get('suggested_SPIRIT_ANCHORS') or {}).get('values') or {}
    for fn, stage_anchors in vals.items():
        key = fn.replace('.png', '')
        o = {}
        for tname in ('headTop', 'eyes', 'neck', 'headSide'):
            a = stage_anchors.get(tname)
            if not a:
                continue
            o[tname] = {
                'x': round(float(a['x']), 3),
                'y': round(float(a['y']), 3),
                'scale': round(float(a['scale']), 4),
                'rotate': round(float(a.get('rotate', 0)), 3),
            }
        if o:
            suggested[key] = o
    if not suggested:
        report['anchorsProblems'].append('shop/deco-anchors.json suggested_SPIRIT_ANCHORS.values 係空')
else:
    report['anchorsProblems'].append('冇 shop/deco-anchors.json (suggested_SPIRIT_ANCHORS)')

ts = ['// ⚠️ 自動產生 (npm run art:final → scripts/build-final-art.py)，唔好手改。',
      '// 錨點來源：/workspace/game-art/final/anchors.json (x,y = % 正方形圖)；改錨點請改 anchors.json',
      '// 裝飾落點：shop/deco-anchors.json suggested_SPIRIT_ANCHORS（hat-seat / scarf-seat）。',
      '// 或者 src/decorAnchors.ts 嘅 FINAL_TUNING。',
      '',
      'export interface FinalIdle { file: string; size: number; pad: number; frames: number; frameMs: number; /** 每格頭部上下移 (% 圖框) */ bob: number[] }',
      'export interface FinalAnchorPoint { x: number; y: number }',
      'export interface FinalAnchorEntry { headTop?: FinalAnchorPoint; skullTop?: FinalAnchorPoint; eyes?: FinalAnchorPoint; eyeLeft?: FinalAnchorPoint; eyeRight?: FinalAnchorPoint; neck?: FinalAnchorPoint; headSide?: FinalAnchorPoint; neckWidth?: number; /** 眼位高度頭闊 (% 圖框，帽嘅大細參考) */ headWidth?: number; notes: string }',
      'export interface FinalSuggestedAnchor { x: number; y: number; scale: number; rotate: number }',
      'export type FinalSuggestedStage = Partial<Record<"headTop" | "eyes" | "neck" | "headSide", FinalSuggestedAnchor>>',
      '',
      f'export const FINAL_IDLE: Record<string, FinalIdle> = {json.dumps(idle_meta, ensure_ascii=False, indent=2)};',
      '',
      f'export const FINAL_ANCHORS: Record<string, FinalAnchorEntry> = {json.dumps(anchors, ensure_ascii=False, indent=2)};',
      '',
      f'export const FINAL_SUGGESTED_SPIRIT_ANCHORS: Record<string, FinalSuggestedStage> = {json.dumps(suggested, ensure_ascii=False, indent=2)};',
      '']
open(os.path.join(GEN, 'finalArt.ts'), 'w', encoding='utf-8').write('\n'.join(ts))
print(json.dumps(report, ensure_ascii=False))
