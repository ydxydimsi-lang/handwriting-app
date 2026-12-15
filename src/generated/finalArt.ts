// ⚠️ 自動產生 (npm run art:final → scripts/build-final-art.py)，唔好手改。
// 錨點來源：/workspace/game-art/final/anchors.json (x,y = % 正方形圖)；改錨點請改 anchors.json
// 裝飾落點：shop/deco-anchors.json suggested_SPIRIT_ANCHORS（hat-seat / scarf-seat）。
// 或者 src/decorAnchors.ts 嘅 FINAL_TUNING。

export interface FinalIdle { file: string; size: number; pad: number; frames: number; frameMs: number; /** 每格頭部上下移 (% 圖框) */ bob: number[] }
export interface FinalAnchorPoint { x: number; y: number }
export interface FinalAnchorEntry { headTop?: FinalAnchorPoint; skullTop?: FinalAnchorPoint; eyes?: FinalAnchorPoint; eyeLeft?: FinalAnchorPoint; eyeRight?: FinalAnchorPoint; neck?: FinalAnchorPoint; headSide?: FinalAnchorPoint; neckWidth?: number; /** 眼位高度頭闊 (% 圖框，帽嘅大細參考) */ headWidth?: number; notes: string }
export interface FinalSuggestedAnchor { x: number; y: number; scale: number; rotate: number }
export type FinalSuggestedStage = Partial<Record<"headTop" | "eyes" | "neck" | "headSide", FinalSuggestedAnchor>>

export const FINAL_IDLE: Record<string, FinalIdle> = {
  "spirit:otter:1": {
    "file": "otter-1-idle.png",
    "size": 208,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.923,
      0.0,
      1.923
    ]
  },
  "spirit:otter:2": {
    "file": "otter-2-idle.png",
    "size": 376,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.064,
      0.0,
      1.064
    ]
  },
  "spirit:otter:3": {
    "file": "otter-3-idle.png",
    "size": 672,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.595,
      0.0,
      0.595
    ]
  },
  "spirit:bird:1": {
    "file": "bird-1-idle.png",
    "size": 172,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.326,
      0.0,
      2.326
    ]
  },
  "spirit:bird:2": {
    "file": "bird-2-idle.png",
    "size": 260,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.538,
      0.0,
      1.538
    ]
  },
  "spirit:bird:3": {
    "file": "bird-3-idle.png",
    "size": 516,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.775,
      -1.55,
      -0.775
    ]
  },
  "spirit:bunny:1": {
    "file": "bunny-1-idle.png",
    "size": 232,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.724,
      0.0,
      1.724
    ]
  },
  "spirit:bunny:2": {
    "file": "bunny-2-idle.png",
    "size": 336,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.19,
      0.0,
      1.19
    ]
  },
  "spirit:bunny:3": {
    "file": "bunny-3-idle.png",
    "size": 556,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.719,
      0.0,
      0.719
    ]
  },
  "monster:0:0": {
    "file": "l1-minion1-idle.png",
    "size": 140,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.857,
      0.0,
      2.857
    ]
  },
  "monster:0:1": {
    "file": "l1-minion2-idle.png",
    "size": 164,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.439,
      0.0,
      2.439
    ]
  },
  "monster:0:2": {
    "file": "l1-minion3-idle.png",
    "size": 220,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.818,
      0.0,
      1.818
    ]
  },
  "monster:0:3": {
    "file": "l1-boss-idle.png",
    "size": 416,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.962,
      0.0,
      0.962
    ]
  },
  "monster:1:0": {
    "file": "l2-minion1-idle.png",
    "size": 196,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.041,
      0.0,
      2.041
    ]
  },
  "monster:1:1": {
    "file": "l2-minion2-idle.png",
    "size": 204,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.961,
      0.0,
      1.961
    ]
  },
  "monster:1:2": {
    "file": "l2-minion3-idle.png",
    "size": 244,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.639,
      0.0,
      1.639
    ]
  },
  "monster:1:3": {
    "file": "l2-boss-idle.png",
    "size": 552,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.725,
      0.0,
      0.725
    ]
  },
  "monster:2:0": {
    "file": "l3-minion1-idle.png",
    "size": 152,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.632,
      0.0,
      2.632
    ]
  },
  "monster:2:1": {
    "file": "l3-minion2-idle.png",
    "size": 216,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.852,
      0.0,
      1.852
    ]
  },
  "monster:2:2": {
    "file": "l3-minion3-idle.png",
    "size": 172,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.326,
      0.0,
      2.326
    ]
  },
  "monster:2:3": {
    "file": "l3-boss-idle.png",
    "size": 476,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.84,
      0.0,
      0.84
    ]
  },
  "monster:3:0": {
    "file": "l4-minion1-idle.png",
    "size": 124,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -3.226,
      0.0,
      3.226
    ]
  },
  "monster:3:1": {
    "file": "l4-minion2-idle.png",
    "size": 196,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.041,
      0.0,
      2.041
    ]
  },
  "monster:3:2": {
    "file": "l4-minion3-idle.png",
    "size": 200,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.0,
      0.0,
      2.0
    ]
  },
  "monster:3:3": {
    "file": "l4-boss-idle.png",
    "size": 492,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.813,
      0.0,
      0.813
    ]
  },
  "monster:4:0": {
    "file": "l5-minion1-idle.png",
    "size": 168,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.381,
      0.0,
      2.381
    ]
  },
  "monster:4:1": {
    "file": "l5-minion2-idle.png",
    "size": 172,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.326,
      0.0,
      2.326
    ]
  },
  "monster:4:2": {
    "file": "l5-minion3-idle.png",
    "size": 188,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.128,
      0.0,
      2.128
    ]
  },
  "monster:4:3": {
    "file": "l5-boss-idle.png",
    "size": 484,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.826,
      0.0,
      0.826
    ]
  },
  "monster:5:0": {
    "file": "l6-minion1-idle.png",
    "size": 156,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.564,
      0.0,
      2.564
    ]
  },
  "monster:5:1": {
    "file": "l6-minion2-idle.png",
    "size": 200,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -2.0,
      0.0,
      2.0
    ]
  },
  "monster:5:2": {
    "file": "l6-minion3-idle.png",
    "size": 224,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -1.786,
      0.0,
      1.786
    ]
  },
  "monster:5:3": {
    "file": "l6-boss-idle.png",
    "size": 464,
    "pad": 8,
    "frames": 4,
    "frameMs": 180,
    "bob": [
      0.0,
      -0.862,
      0.0,
      0.862
    ]
  }
};

export const FINAL_ANCHORS: Record<string, FinalAnchorEntry> = {
  "otter-1": {
    "headTop": {
      "x": 41.35,
      "y": 2.88
    },
    "eyes": {
      "x": 36.63,
      "y": 32.79
    },
    "eyeLeft": {
      "x": 22.31,
      "y": 32.31
    },
    "eyeRight": {
      "x": 50.96,
      "y": 33.27
    },
    "neck": {
      "x": 43.27,
      "y": 52.88
    },
    "headSide": {
      "x": 74.04,
      "y": 22.12
    },
    "headWidth": 65.38,
    "neckWidth": 57.69,
    "notes": "round blob, no distinct neck: neck = head/body junction under the muzzle; headSide on the right ear"
  },
  "otter-2": {
    "headTop": {
      "x": 36.7,
      "y": 1.6
    },
    "eyes": {
      "x": 32.98,
      "y": 17.93
    },
    "eyeLeft": {
      "x": 24.79,
      "y": 17.98
    },
    "eyeRight": {
      "x": 41.17,
      "y": 17.87
    },
    "neck": {
      "x": 42.02,
      "y": 34.57
    },
    "headSide": {
      "x": 56.91,
      "y": 13.3
    },
    "headWidth": 37.23,
    "neckWidth": 25.53,
    "notes": "headSide on the right ear"
  },
  "otter-3": {
    "headTop": {
      "x": 31.25,
      "y": 5.65
    },
    "skullTop": {
      "x": 30.06,
      "y": 12.2
    },
    "eyes": {
      "x": 31.13,
      "y": 20.86
    },
    "eyeLeft": {
      "x": 25.3,
      "y": 20.89
    },
    "eyeRight": {
      "x": 36.96,
      "y": 20.83
    },
    "neck": {
      "x": 33.04,
      "y": 34.23
    },
    "headSide": {
      "x": 46.13,
      "y": 16.37
    },
    "headWidth": 26.79,
    "neckWidth": 14.29,
    "notes": "spiky water mane rises above the skull: headTop = top of mane at head centre, skullTop = top of the actual head; mane flows from the right side of the neck, neck width measured on the chest/neck only; headSide on the right ear (mane behind it)"
  },
  "bird-1": {
    "headTop": {
      "x": 38.37,
      "y": 10.47
    },
    "eyes": {
      "x": 36.63,
      "y": 51.86
    },
    "eyeLeft": {
      "x": 24.19,
      "y": 51.86
    },
    "eyeRight": {
      "x": 49.07,
      "y": 51.86
    },
    "neck": {
      "x": 38.37,
      "y": 68.6
    },
    "headSide": {
      "x": 68.6,
      "y": 36.05
    },
    "headWidth": 60.47,
    "neckWidth": 55.81,
    "notes": "chick is one blob with a tuft: headTop at the tuft base; no neck, neck = under the beak; wings excluded from neck width"
  },
  "bird-2": {
    "headTop": {
      "x": 43.85,
      "y": 2.31
    },
    "skullTop": {
      "x": 42.31,
      "y": 14.62
    },
    "eyes": {
      "x": 41.69,
      "y": 28.92
    },
    "eyeLeft": {
      "x": 41.69,
      "y": 28.92
    },
    "neck": {
      "x": 42.31,
      "y": 43.85
    },
    "headSide": {
      "x": 54.62,
      "y": 22.31
    },
    "headWidth": 30.77,
    "neckWidth": 18.46,
    "notes": "3/4 view facing left: only ONE eye visible (given as eyes); headTop = top of crest, skullTop = top of head"
  },
  "bird-3": {
    "headTop": {
      "x": 43.8,
      "y": 9.69
    },
    "skullTop": {
      "x": 44.57,
      "y": 19.77
    },
    "eyes": {
      "x": 39.69,
      "y": 26.9
    },
    "eyeLeft": {
      "x": 39.69,
      "y": 26.9
    },
    "neck": {
      "x": 43.02,
      "y": 39.15
    },
    "headSide": {
      "x": 48.45,
      "y": 26.74
    },
    "headWidth": 17.05,
    "neckWidth": 8.53,
    "notes": "FLYING, 3/4 facing left, only ONE eye visible; a tall lightning crest sits above the head (headTop = crest top, skullTop = head under the crest) - a hat will overlap the crest; sprite has no ground contact (hover idle)"
  },
  "bunny-1": {
    "headTop": {
      "x": 45.69,
      "y": 30.17
    },
    "eyes": {
      "x": 38.71,
      "y": 53.02
    },
    "eyeLeft": {
      "x": 27.93,
      "y": 51.72
    },
    "eyeRight": {
      "x": 49.48,
      "y": 54.31
    },
    "neck": {
      "x": 42.24,
      "y": 66.38
    },
    "headSide": {
      "x": 66.38,
      "y": 42.24
    },
    "headWidth": 53.45,
    "neckWidth": 51.72,
    "notes": "ears go up to y=1: headTop = top of the head BETWEEN the ears (hat must sit between/behind ears); blob body, neck = under the mouth"
  },
  "bunny-2": {
    "headTop": {
      "x": 41.07,
      "y": 26.79
    },
    "eyes": {
      "x": 32.74,
      "y": 43.99
    },
    "eyeLeft": {
      "x": 26.55,
      "y": 43.81
    },
    "eyeRight": {
      "x": 38.93,
      "y": 44.17
    },
    "neck": {
      "x": 37.5,
      "y": 52.98
    },
    "headSide": {
      "x": 54.17,
      "y": 41.07
    },
    "headWidth": 30.95,
    "neckWidth": 20.24,
    "notes": "has a built-in pink flower on top/right of the head (x~28-44,y~20-32 native): a hat at headTop covers it; headSide placed just below that flower on the right edge of the head (alternative viewer-left: native (20,32)); 3/4 view, left eye at the face edge"
  },
  "bunny-3": {
    "headTop": {
      "x": 42.09,
      "y": 17.63
    },
    "skullTop": {
      "x": 39.93,
      "y": 24.82
    },
    "eyes": {
      "x": 31.19,
      "y": 30.76
    },
    "eyeLeft": {
      "x": 26.98,
      "y": 30.86
    },
    "eyeRight": {
      "x": 35.4,
      "y": 30.65
    },
    "neck": {
      "x": 36.33,
      "y": 38.49
    },
    "headSide": {
      "x": 44.96,
      "y": 30.58
    },
    "headWidth": 21.58,
    "neckWidth": 15.83,
    "notes": "FLOWER CROWN + leaf mane: headTop = top of the crown between the ears, skullTop = head under the crown; any hat collides with the crown and ears (suggest hiding hats or rendering them behind the crown); right side of the head is covered by crown flowers/leaf mane so headSide sits on the crown's right end; viewer-left side is the face profile (not usable); neck width excludes the leaf mane"
  }
};

export const FINAL_SUGGESTED_SPIRIT_ANCHORS: Record<string, FinalSuggestedStage> = {
  "otter-1": {
    "headTop": {
      "x": 41.3,
      "y": 17.3,
      "scale": 0.628,
      "rotate": 0.0
    },
    "eyes": {
      "x": 36.6,
      "y": 32.8,
      "scale": 0.655,
      "rotate": 0.0
    },
    "neck": {
      "x": 43.3,
      "y": 56.7,
      "scale": 0.675,
      "rotate": 0.0
    },
    "headSide": {
      "x": 74.0,
      "y": 22.1,
      "scale": 0.314,
      "rotate": 0.0
    }
  },
  "otter-2": {
    "headTop": {
      "x": 36.7,
      "y": 6.4,
      "scale": 0.357,
      "rotate": 0.0
    },
    "eyes": {
      "x": 33.0,
      "y": 17.9,
      "scale": 0.374,
      "rotate": 0.0
    },
    "neck": {
      "x": 42.0,
      "y": 34.6,
      "scale": 0.299,
      "rotate": 0.0
    },
    "headSide": {
      "x": 56.9,
      "y": 13.3,
      "scale": 0.179,
      "rotate": 0.0
    }
  },
  "otter-3": {
    "headTop": {
      "x": 30.1,
      "y": 12.2,
      "scale": 0.257,
      "rotate": 0.0
    },
    "eyes": {
      "x": 31.1,
      "y": 20.9,
      "scale": 0.267,
      "rotate": 0.0
    },
    "neck": {
      "x": 33.0,
      "y": 34.8,
      "scale": 0.167,
      "rotate": 0.0
    },
    "headSide": {
      "x": 46.1,
      "y": 16.4,
      "scale": 0.129,
      "rotate": 0.0
    }
  },
  "bird-1": {
    "headTop": {
      "x": 38.4,
      "y": 27.9,
      "scale": 0.58,
      "rotate": 0.0
    },
    "eyes": {
      "x": 36.6,
      "y": 51.9,
      "scale": 0.569,
      "rotate": 0.0
    },
    "neck": {
      "x": 38.4,
      "y": 70.9,
      "scale": 0.653,
      "rotate": 0.0
    },
    "headSide": {
      "x": 68.6,
      "y": 36.0,
      "scale": 0.29,
      "rotate": 0.0
    }
  },
  "bird-2": {
    "headTop": {
      "x": 42.3,
      "y": 16.9,
      "scale": 0.295,
      "rotate": 0.0
    },
    "eyes": {
      "x": 36.5,
      "y": 28.9,
      "scale": 0.239,
      "rotate": 0.0
    },
    "neck": {
      "x": 42.3,
      "y": 43.8,
      "scale": 0.216,
      "rotate": 0.0
    },
    "headSide": {
      "x": 54.6,
      "y": 22.3,
      "scale": 0.148,
      "rotate": 0.0
    }
  },
  "bird-3": {
    "headTop": {
      "x": 44.6,
      "y": 19.8,
      "scale": 0.132,
      "rotate": 0.0
    },
    "eyes": {
      "x": 36.8,
      "y": 26.9,
      "scale": 0.133,
      "rotate": 0.0
    },
    "neck": {
      "x": 43.0,
      "y": 39.1,
      "scale": 0.1,
      "rotate": 0.0
    },
    "headSide": {
      "x": 48.4,
      "y": 26.7,
      "scale": 0.082,
      "rotate": 0.0
    }
  },
  "bunny-1": {
    "headTop": {
      "x": 45.7,
      "y": 30.2,
      "scale": 0.513,
      "rotate": 0.0
    },
    "eyes": {
      "x": 38.7,
      "y": 53.0,
      "scale": 0.493,
      "rotate": 0.0
    },
    "neck": {
      "x": 42.2,
      "y": 71.6,
      "scale": 0.605,
      "rotate": 0.0
    },
    "headSide": {
      "x": 66.4,
      "y": 42.2,
      "scale": 0.257,
      "rotate": 0.0
    }
  },
  "bunny-2": {
    "headTop": {
      "x": 41.1,
      "y": 27.4,
      "scale": 0.297,
      "rotate": 0.0
    },
    "eyes": {
      "x": 32.7,
      "y": 44.0,
      "scale": 0.283,
      "rotate": 0.0
    },
    "neck": {
      "x": 37.5,
      "y": 54.2,
      "scale": 0.237,
      "rotate": 0.0
    },
    "headSide": {
      "x": 54.2,
      "y": 41.1,
      "scale": 0.149,
      "rotate": 0.0
    }
  },
  "bunny-3": {
    "headTop": {
      "x": 39.9,
      "y": 24.8,
      "scale": 0.167,
      "rotate": 0.0
    },
    "eyes": {
      "x": 31.2,
      "y": 30.8,
      "scale": 0.192,
      "rotate": 0.0
    },
    "neck": {
      "x": 36.3,
      "y": 38.5,
      "scale": 0.185,
      "rotate": 0.0
    },
    "headSide": {
      "x": 45.0,
      "y": 30.6,
      "scale": 0.104,
      "rotate": 0.0
    }
  }
};
