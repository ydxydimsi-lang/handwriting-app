import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { AudioMuteFab } from '../src/AudioMuteFab';
import { CHROME_BUTTON_SIZE, WoodChromeButton, woodChromeArt, type WoodChromeFace } from '../src/WoodChromeButton';
import { isAudioMuted, toggleAudioMuted } from '../src/audio';
import { test, summary } from './harness';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const faces: WoodChromeFace[] = ['sound-on', 'sound-off', 'fullscreen-enter', 'fullscreen-exit'];

test('eight display files exactly match package manifest, 64×64 in work/ only', () => {
  // Locked display SHA-256 values from approved chrome-buttons-wood-v1 manifest.
  const hashes: Record<string, string> = {
    "sound-on": "db80d56023c4205dad95a2787b74674796614c54a6650aa97bd92d5cfd6f36f4",
    "sound-on-pressed": "2b778f586ca8dc65bf12c0e2a20a3598c8469ccbe8e55962a30da56d0a6cc685",
    "sound-off": "a8847f474382d8f0d9865b88c70e8633346bdd4f3235afe35501765a7e373557",
    "sound-off-pressed": "51495d16f25e0f31e9ca5048d40a0e494c46809e0664a395ec8a185db4ed3981",
    "fullscreen-enter": "b97748c1bd377c82544daf6761a591db59b080589866b0319843a257cbc445a2",
    "fullscreen-enter-pressed": "09b8b8f5b99d6ac0ec1a2ce281641d3068445b5c10d24461b49052a559a4ab0e",
    "fullscreen-exit": "d361257dbad28f08021c5e8abf759a304026aa0698cb51ae80e752f2915bc259",
    "fullscreen-exit-pressed": "102bea4016a6ad088ff0cec476bb8929d05463fd2f658dab7a68518667c730e6"
};
  assert.equal(CHROME_BUTTON_SIZE, 64);
  for (const face of faces) for (const pressed of [false, true]) {
    const path = woodChromeArt(face, pressed);
    const file = readFileSync(new URL(`../public${path}`, import.meta.url));
    const id = face + (pressed ? '-pressed' : '');
    assert.equal(createHash('sha256').update(file).digest('hex'), hashes[id]);
    assert.equal(file.readUInt32BE(16), 64);
    assert.equal(file.readUInt32BE(20), 64);
    assert.match(path, /\/game-art\/work\/chrome-buttons-wood-v1\/display\//);
    assert.doesNotMatch(path, /final|preview|insitu/);
  }
});
test('all four semantic faces render both normal/pressed siblings, no text or emoji icon', () => {
  for (const face of faces) {
    const html = renderToStaticMarkup(<WoodChromeButton face={face} label="測試控制" pressed={false} className="test" onClick={() => {}} />);
    assert.ok(html.includes(woodChromeArt(face)));
    assert.ok(html.includes(woodChromeArt(face, true)));
    assert.match(html, /aria-label="測試控制"/);
    assert.match(html, /aria-pressed="false"/);
    assert.equal((html.match(/<img /g) || []).length, 2);
    assert.equal((html.match(/alt=""/g) || []).length, 2);
    assert.doesNotMatch(html, /🔇|🔊|預覽稿|尚未放入|<span/);
  }
});
test('audio toggle preference and accessible action labels preserved', () => {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  }});
  try {
    assert.equal(isAudioMuted(), false);
    let html = renderToStaticMarkup(<AudioMuteFab />);
    assert.match(html, /aria-label="關閉聲音"/);
    assert.match(html, /btn-sound-on@64.png/);
    assert.equal(toggleAudioMuted(), true);
    html = renderToStaticMarkup(<AudioMuteFab />);
    assert.match(html, /aria-label="開啟聲音"/);
    assert.match(html, /aria-pressed="true"/);
    assert.match(html, /btn-sound-off@64.png/);
    assert.equal(toggleAudioMuted(), false);
  } finally {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
test('physical pressed art uses native active / keyboard state, release and blur reset', () => {
  const src = read('src/WoodChromeButton.tsx');
  const css = read('src/index.css');
  assert.match(src, /event.key === ' ' \|\| event.key === 'Enter'/);
  assert.match(src, /onKeyUp=\{\(\) => setKeyHeld\(false\)\}/);
  assert.match(src, /onBlur=\{\(\) => setKeyHeld\(false\)\}/);
  assert.match(css, /\.wood-chrome-button:active \.wood-chrome-pressed/);
  assert.match(css, /\.wood-chrome-button\[data-key-held\] \.wood-chrome-pressed \{ visibility: visible; \}/);
  assert.match(css, /\.wood-chrome-button:focus-visible/);
});
test('fullscreen subscription, support gate, root toggle retained; explicit TC action names', () => {
  const ui = read('src/UiArt.tsx');
  assert.match(ui, /if \(!supported\) return null/);
  assert.match(ui, /subscribeFullscreenChange\(\(\) => setActive\(isFullscreenActive\(\)\)\)/);
  assert.match(ui, /toggleFullscreen\(document.documentElement\)/);
  assert.match(ui, /active \? 'fullscreen-exit' : 'fullscreen-enter'/);
  assert.match(ui, /active \? '退出全螢幕' : '進入全螢幕'/);
  assert.doesNotMatch(ui, /fullscreen-toggle-glyph/);
});
test('all app fullscreen mounts fixed 64; splash still hides fullscreen; map anchor unchanged', () => {
  const app = read('src/App.tsx');
  const css = read('src/index.css');
  assert.equal((app.match(/<FullscreenToggleButton \/>/g) || []).length, 7);
  assert.doesNotMatch(app, /<FullscreenToggleButton size=/);
  assert.match(app, /!showEntrySplash[\s\S]*?<FullscreenToggleButton/);
  assert.match(css, /\.map-audio-control \.audio-mute-fab \{ top: calc\(8px \+ env\(safe-area-inset-top, 0px\)\); left: 8px;/);
});
test('fullscreen normal/pressed share one grid cell despite shell/battle flex selectors', () => {
  const css = read('src/index.css').replace(/\/\*[\s\S]*?\*\//g, '');
  // Source-level cascade guard for the actual class-only selectors involved.
  // Compare specificity first, then source order (the previous test missed this).
  const displayFor = (sheet: string, classes: string[]) => {
    let winner = { specificity: -1, order: -1, display: '' };
    let order = 0;
    for (const match of sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      order++;
      const display = /(?:^|;)\s*display:\s*([\w-]+)/.exec(match[2])?.[1];
      if (!display) continue;
      for (const raw of match[1].split(',')) {
        const selector = raw.trim();
        if (!/^[.\w\s-]+$/.test(selector)) continue;
        const needed = [...selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
        if (!needed.length || !needed.every((name) => classes.includes(name))) continue;
        const specificity = needed.length;
        if (specificity > winner.specificity ||
            (specificity === winner.specificity && order > winner.order)) {
          winner = { specificity, order, display };
        }
      }
    }
    return winner.display;
  };
  const correction = '.wood-chrome-button.fullscreen-toggle { display: inline-grid; }';
  assert.ok(css.includes(correction));
  for (const toolbar of ['shell-chrome-tr', 'battle-overlay-tr']) {
    const classes = [toolbar, 'wood-chrome-button', 'fullscreen-toggle'];
    assert.equal(displayFor(css, classes), 'inline-grid', toolbar);
    // Mutation check: the same guard detects the pre-fix inline-flex collision.
    assert.equal(displayFor(css.replace(correction, ''), classes), 'inline-flex', toolbar);
  }
  assert.match(css, /\.wood-chrome-button img\s*\{[^}]*grid-area:\s*1 \/ 1;[^}]*width:\s*64px;[^}]*height:\s*64px;/);
});

void summary();
