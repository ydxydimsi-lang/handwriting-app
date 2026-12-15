import { useState } from 'react';
import { GameImage } from './GameImage';
import { SpiritAvatar } from './SpiritAvatar';
import { decoArtKey, fxArtKey, hasFinalArt } from './gameAssets';
import { placeDecoration } from './decorAnchors';
import { CoinIcon } from './UiArt';

/** 裝飾戴唔到時嘅提示 (唔改 feedback.ts，避免同其他改動撞) */
const DECO_HIDDEN_TEXT = '這個形態還未能佩戴，進化後就會出現！';
const coin = (size: number) => (hasFinalArt() ? <CoinIcon size={size} /> : '🪙');
import { PROGRESS_TEXT } from './feedback';
import {
  DECORATIONS,
  EFFECTS,
  SPIRITS,
  SPIRIT_IDS,
  SPIRIT_PRICE,
  displayStage,
  equipEffect,
  isOwned,
  priceOf,
  purchase,
  setActiveSpirit,
  stageName,
  toggleDecoration,
  type SaveData,
  type ShopKind,
} from './progression';

interface Props {
  save: SaveData;
  onChange: (s: SaveData) => void;
  /** 管理員：金幣顯示 ∞，購買唔會因金幣不足而擋 */
  infiniteCoins?: boolean;
}

const SLOT_NAME = { head: '頭', neck: '頸', face: '面' } as const;

/** 商店：新精靈 / 裝飾 / 攻擊特效。買嘢要撳兩下 (買 → 確定) 防誤觸 */
export function Shop({ save, onChange, infiniteCoins = false }: Props) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [message, setMessage] = useState<string>(PROGRESS_TEXT.shopHint);

  const buy = (kind: ShopKind, id: string, name: string) => {
    const key = `${kind}:${id}`;
    if (confirm !== key) {
      setConfirm(key);
      return;
    }
    setConfirm(null);
    const r = purchase(save, kind, id);
    if (r.ok) {
      onChange(r.save);
      setMessage(PROGRESS_TEXT.bought(name));
    } else if (r.reason === 'not-enough-coins') {
      setMessage(PROGRESS_TEXT.needMoreCoins);
    }
  };

  const buyButton = (kind: ShopKind, id: string, name: string) => {
    const price = priceOf(kind, id) ?? 0;
    const key = `${kind}:${id}`;
    const affordable = infiniteCoins || save.coins >= price;
    return (
      <button className={`btn ${confirm === key ? 'green' : 'blue'} small`} disabled={!affordable} onClick={() => buy(kind, id, name)}>
        {confirm === key ? '確認購買？✔' : <>{coin(18)} {price}</>}
      </button>
    );
  };

  return (
    <section className="mode shop">
      <div className="shop-head">
        {save.active && <SpiritAvatar id={save.active} stage={displayStage(save, save.active)} size={120} equipped={save.equipped} />}
        <div>
          <div className="shop-coins" aria-label={infiniteCoins ? '無限金幣' : '金幣'}>
            {coin(24)} {infiniteCoins ? '∞' : save.coins}
          </div>
          <div className="shop-msg" role="status">{message}</div>
        </div>
      </div>

      <h3 className="shop-title">🐾 新精靈（{coin(18)} {SPIRIT_PRICE}）</h3>
      <div className="shop-grid">
        {SPIRIT_IDS.map((id) => {
          const owned = isOwned(save, 'spirit', id);
          const stage = displayStage(save, id);
          return (
            <div key={id} className={`shop-card ${owned ? 'owned' : ''}`}>
              <SpiritAvatar id={id} stage={stage} size={84} />
              <div className="shop-name">{owned ? stageName(id, stage) : SPIRITS[id].names[0]}</div>
              {!owned ? (
                buyButton('spirit', id, SPIRITS[id].names[0])
              ) : save.active === id ? (
                <span className="tag on">出戰中</span>
              ) : (
                <button className="btn green small" onClick={() => onChange(setActiveSpirit(save, id))}>出戰</button>
              )}
            </div>
          );
        })}
      </div>

      <h3 className="shop-title">🎩 精靈裝飾</h3>
      <div className="shop-grid">
        {DECORATIONS.map((d) => {
          const owned = isOwned(save, 'decoration', d.id);
          const on = save.equipped[d.slot] === d.id;
          // 而家出戰精靈呢個樣戴唔到 (例如雷雷雀第 1 階段冇頸)
          const hidden = on && save.active !== null && !placeDecoration(save.active, displayStage(save, save.active), d.id);
          return (
            <div key={d.id} className={`shop-card ${owned ? 'owned' : ''}`}>
              <GameImage artKey={decoArtKey(d.id)} size={56} alt={d.name} />
              <div className="shop-name">{d.name}<span className="slot">（{SLOT_NAME[d.slot]}）</span></div>
              {!owned ? (
                buyButton('decoration', d.id, d.name)
              ) : (
                <button className={`btn ${on ? 'gray' : 'green'} small`} onClick={() => onChange(toggleDecoration(save, d.id))}>
                  {on ? '除下' : '戴上'}
                </button>
              )}
              {hidden && <div className="shop-hint">{DECO_HIDDEN_TEXT}</div>}
            </div>
          );
        })}
      </div>

      <h3 className="shop-title">✨ 攻擊特效</h3>
      <div className="shop-grid">
        {EFFECTS.map((e) => {
          const owned = isOwned(save, 'effect', e.id);
          const on = save.equipped.effect === e.id;
          return (
            <div key={e.id} className={`shop-card ${owned ? 'owned' : ''}`}>
              <GameImage artKey={fxArtKey(e.id)} size={56} alt={e.name} />
              <div className="shop-name">{e.name}</div>
              {!owned ? (
                buyButton('effect', e.id, e.name)
              ) : on ? (
                <span className="tag on">使用中</span>
              ) : (
                <button className="btn green small" onClick={() => onChange(equipEffect(save, e.id))}>使用</button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
