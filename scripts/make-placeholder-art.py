#!/usr/bin/env python3
"""從 /workspace/game-art/approved 嘅定稿 sprite sheet 切出個別 placeholder 圖。

輸出：public/game-art/placeholder/*.png（白底經 flood-fill 轉透明）
檔名同 src/gameAssets.ts 嘅 ART_FILES 一一對應；最終設計師交嘅
/workspace/game-art/final/*.png 用同一套檔名，見 README「更換美術圖」。

用法：python3 scripts/make-placeholder-art.py [approved_dir]
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else '/workspace/game-art/approved')
OUT = Path(__file__).resolve().parent.parent / 'public' / 'game-art' / 'placeholder'
OUT.mkdir(parents=True, exist_ok=True)

STAGES = ['stage1-bubble', 'stage2-ink', 'stage3-haunted', 'stage4-rock', 'stage5-volcano', 'stage6-castle']
STARTERS = {'otter': 'starter-water-otter', 'bird': 'starter-thunder-bird', 'bunny': 'starter-leaf-bunny'}


def segments(mask, gap_max=12):
    on = mask.sum(axis=0) > 2
    out, s, gap, e = [], None, 0, 0
    for x, v in enumerate(on):
        if v:
            if s is None:
                s = x
            gap, e = 0, x
        elif s is not None:
            gap += 1
            if gap > gap_max:
                out.append((s, e))
                s = None
    if s is not None:
        out.append((s, e))
    return out


def cut(img, mask, x0, x1, name, pad=10):
    rows = np.where(mask[:, x0:x1 + 1].sum(axis=1) > 1)[0]
    y0, y1 = int(rows.min()), int(rows.max())
    w, h = img.size
    box = (max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad + 1), min(h, y1 + pad + 1))
    crop = img.crop(box).convert('RGB')
    # 白底 → 透明：由四邊 flood-fill 近白色 (唔會食咗角色入面嘅白色)
    arr = np.asarray(crop).astype(int)
    near_white = (arr.min(axis=2) > 232).astype(np.uint8) * 255
    m = Image.fromarray(near_white, 'L')
    m = m.crop((-1, -1, m.width + 1, m.height + 1))  # 外圍加 1px，令 flood-fill 繞晒四邊
    ImageDraw.Draw(m).rectangle([0, 0, m.width - 1, m.height - 1], outline=255)
    ImageDraw.floodfill(m, (0, 0), 128)
    bg = np.asarray(m)[1:-1, 1:-1] == 128
    rgba = np.dstack([arr.astype(np.uint8), np.where(bg, 0, 255).astype(np.uint8)])
    out = Image.fromarray(rgba, 'RGBA')
    out.thumbnail((400, 400), Image.LANCZOS)  # 控制檔案大小
    out.save(OUT / f'{name}.png', optimize=True)
    print('wrote', name, box)


for i, stem in enumerate(STAGES, start=1):
    img = Image.open(SRC / f'{stem}.jpg')
    mask = np.asarray(img.convert('RGB')).astype(int).min(axis=2) < 225
    segs = segments(mask)
    assert len(segs) == 4, (stem, segs)
    for j, (x0, x1) in enumerate(segs[:3], start=1):
        cut(img, mask, x0, x1, f'l{i}-minion{j}')
    cut(img, mask, *segs[3], f'l{i}-boss')

for key, stem in STARTERS.items():
    img = Image.open(SRC / f'{stem}.jpg')
    mask = np.asarray(img.convert('RGB')).astype(int).min(axis=2) < 225
    segs = [s for s in segments(mask) if s[1] - s[0] > 100]  # 去走箭嘴
    assert len(segs) == 3, (stem, segs)
    cut(img, mask, *segs[0], f'{key}-1')
    cut(img, mask, *segs[1], f'{key}-2')
    # 第三階段同第二個箭嘴黐埋：由箭嘴之後開始 (箭嘴約 x=668–732)
    cut(img, mask, max(segs[2][0], 736), segs[2][1], f'{key}-3')

# ---------- 裝飾 placeholder：頸巾 (emoji 🧣 唔似圍住條頸，所以畫一條) ----------
def scarf():
    S = 256
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    red, dark, stripe = (220, 38, 38, 255), (153, 27, 27, 255), (254, 226, 226, 255)
    # 圍住頸嘅一圈 (彎彎嘅帶)
    d.chord([10, 40, 246, 150], 0, 180, fill=red, outline=dark, width=6)
    d.ellipse([40, 40, 216, 100], fill=(0, 0, 0, 0))
    d.arc([10, 40, 246, 150], 0, 180, fill=dark, width=6)
    # 打結 + 垂落嚟嘅一條
    d.rounded_rectangle([150, 100, 200, 236], radius=14, fill=red, outline=dark, width=6)
    for y in (140, 180):
        d.line([158, y, 192, y], fill=stripe, width=8)
    d.ellipse([138, 84, 196, 134], fill=red, outline=dark, width=6)
    im.save(OUT / 'deco-scarf-red.png', optimize=True)
    print('wrote deco-scarf-red')

scarf()
