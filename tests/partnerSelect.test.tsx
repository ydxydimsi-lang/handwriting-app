import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  LAYER,
  PARTNER_ART,
  PARTNER_BUNNY_LEAVES,
  PARTNER_BUTTON,
  PARTNER_CARDS,
  PARTNER_CARD_ORDER,
  PARTNER_FRAME,
  PARTNER_LABEL_CONFIRM,
  PARTNER_LABEL_PLEASE,
  PARTNER_NAMES,
  PARTNER_RING_OFFSET,
  PARTNER_TITLE,
  PARTNER_TITLE_POS,
  confirmLabel,
  fitPartnerStage,
} from '../src/shell/partnerSelect';
import { PartnerSelect } from '../src/shell/PartnerSelect.tsx';
import { SPIRIT_IDS, chooseStarter, defaultSave } from '../src/progression';
import { test, section, summary } from './harness';

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const hash = (buf: Buffer) => createHash('sha256').update(buf).digest('hex');
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);
const provenance = JSON.parse(readFileSync(new URL('../../partner-select-v1b-review/asset-provenance.json', import.meta.url), 'utf8')) as {
  files: Record<string, { sha256: string }>;
};

section('鎖定圖層、卡序與點擊區');
test('複製進 app 的官方圖層／參考複合圖 hash 一致，且不在 final/', () => {
  for (const [rel, meta] of Object.entries(provenance.files)) {
    const data = readFileSync(new URL(`../public/game-art/work/partner-select-v1b/${rel}`, import.meta.url));
    assert.equal(hash(data), meta.sha256);
    assert.match(rel, /^(layers|composites)\//);
  }
  assert.doesNotMatch(PARTNER_ART, /\/game-art\/final\//);
});
test('左至右卡序是水水獺、葉葉兔、雷雷雀，不是 SPIRIT_IDS', () => {
  assert.deepEqual([...PARTNER_CARD_ORDER], ['otter', 'bunny', 'bird']);
  assert.deepEqual([...SPIRIT_IDS], ['otter', 'bird', 'bunny']);
  assert.notDeepEqual([...PARTNER_CARD_ORDER], [...SPIRIT_IDS]);
  assert.deepEqual(
    PARTNER_CARD_ORDER.map((id) => PARTNER_NAMES[id]),
    ['水水獺', '葉葉兔', '雷雷雀'],
  );
});
test('點擊區、外框、標題、標籤、光環與飛葉座標與鎖定一致', () => {
  assert.deepEqual(PARTNER_CARDS.otter, { x: 241, y: 203, width: 247, height: 296 });
  assert.deepEqual(PARTNER_CARDS.bunny, { x: 516, y: 203, width: 247, height: 296 });
  assert.deepEqual(PARTNER_CARDS.bird, { x: 791, y: 203, width: 247, height: 296 });
  assert.deepEqual(PARTNER_BUTTON, { x: 440, y: 511, width: 400, height: 75 });
  assert.deepEqual(PARTNER_RING_OFFSET, { x: -9, y: -9 });
  assert.deepEqual(PARTNER_TITLE_POS, { x: 333, y: 114 });
  assert.deepEqual(PARTNER_FRAME, { x: 80, y: 30, width: 1120, height: 661 });
  assert.deepEqual(PARTNER_LABEL_PLEASE, { x: 576, y: 521 });
  assert.deepEqual(PARTNER_LABEL_CONFIRM, { x: 502, y: 521 });
  assert.deepEqual(PARTNER_BUNNY_LEAVES, { x: 554, y: 247, width: 160, height: 159 });
});
test('contain-fit 與開場／登入相同：768 直 0.6、1024 橫 0.8、1280×720 為 1', () => {
  const portrait = fitPartnerStage(768, 1024);
  near(portrait.scale, 0.6);
  near(portrait.width, 768);
  near(portrait.height, 432);
  const landscape = fitPartnerStage(1024, 768);
  near(landscape.scale, 0.8);
  near(landscape.width, 1024);
  near(landscape.height, 576);
  const full = fitPartnerStage(1280, 720);
  near(full.scale, 1);
  near(full.width, 1280);
  near(full.height, 720);
});

section('彈窗用官方圖層叠在活地圖上，不用爆圖、不改存檔規則');
test('未選態只叠圖層：暗罩、框、標題、三卡、立繪、飛葉、名字、停用掣與請選擇；無 v5c 複合圖或鏡像', () => {
  const html = renderToStaticMarkup(<PartnerSelect onChoose={() => assert.fail('must not confirm')} />);
  const order = [LAYER.dim, LAYER.frame, LAYER.title, LAYER.card('otter'), LAYER.card('bunny'), LAYER.card('bird'), LAYER.portrait('otter'), LAYER.portrait('bunny'), LAYER.portrait('bird'), LAYER.leaves, LAYER.name('otter'), LAYER.name('bunny'), LAYER.name('bird'), LAYER.buttonOff, LAYER.labelPlease];
  let from = 0;
  for (const src of order) {
    const i = html.indexOf(src, from);
    assert.ok(i >= 0, `missing ${src}`);
    from = i + 1;
  }
  assert.ok(html.indexOf(LAYER.leaves) > html.indexOf(LAYER.portrait('bunny')));
  assert.ok(html.indexOf(LAYER.name('bunny')) > html.indexOf(LAYER.leaves));
  assert.doesNotMatch(html, /composites\/partner-select|v5c-copy|scaleX\(-1\)|scaleX:\s*-1/);
  assert.doesNotMatch(html, /管理員|admin|s2|s3|請選一隻精靈一起冒險/);
  assert.ok(html.includes(`aria-label="${PARTNER_TITLE}"`));
  assert.ok(html.includes('aria-label="請選擇"'));
  assert.match(html, /disabled=""/);
  assert.doesNotMatch(html, /button-enabled|label-confirm/);
});
test('確認文案來自官方圖層定義，未選時 disabled', () => {
  assert.equal(confirmLabel(null), '請選擇');
  assert.equal(confirmLabel('otter'), '確定選擇水水獺');
  assert.equal(confirmLabel('bunny'), '確定選擇葉葉兔');
  assert.equal(confirmLabel('bird'), '確定選擇雷雷雀');
  const src = read('src/shell/PartnerSelect.tsx');
  assert.match(src, /LAYER\.labelPlease|LAYER\.labelConfirm/);
  assert.doesNotMatch(src, /請選一隻精靈|PROGRESS_TEXT\.pickStarter|SPIRIT_IDS\.map/);
  assert.match(src, /disabled=\{\!picked\}/);
  assert.match(src, /picked && onChoose\(picked\)/);
});
test('App 退役全螢幕 StarterSelect；未揀則地圖上彈窗，已揀則跳過；仍用 chooseStarter', () => {
  const app = read('src/App.tsx');
  assert.doesNotMatch(app, /StarterSelect/);
  assert.match(app, /!save\.starter && <PartnerSelect onChoose=\{onChooseStarter\}/);
  assert.match(app, /setScreen\('map'\)/);
  assert.match(app, /patchSave\(\(prev\) => chooseStarter\(prev, id\)\)/);
  assert.match(app, /adultOpen &&/);
  assert.match(app, /<AdultHub/);
  const save = defaultSave();
  assert.equal(save.starter, null);
  const once = chooseStarter(save, 'bunny');
  assert.equal(once.starter, 'bunny');
  assert.equal(once.active, 'bunny');
  assert.equal(chooseStarter(once, 'otter').starter, 'bunny');
});
test('彈窗與地圖 CSS 不蓋死活地圖，也沒有程式重排標題名字', () => {
  const css = read('src/index.css');
  assert.match(css, /\.partner-select-root \{[\s\S]*background: transparent;/);
  assert.match(css, /\.partner-select-root \{[\s\S]*pointer-events: none;/);
  assert.match(css, /\.partner-select-stage \{[\s\S]*pointer-events: auto;/);
  assert.doesNotMatch(read('src/shell/PartnerSelect.tsx'), /scaleX\(-1\)|document\.fonts|fillText|strokeText/);
});
summary();
