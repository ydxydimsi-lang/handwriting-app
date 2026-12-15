import { AdultGate } from '../adult/AdultGate';

/** 功能入口與鏡頭分離；家長入口沿用三秒長按驗證，管理員仍可即開。 */
export function MapToolbar({ onShop, onSeals, onAdult, admin = false }: {
  onShop: () => void;
  onSeals: () => void;
  onAdult: () => void;
  admin?: boolean;
}) {
  return (
    <nav className="map-toolbar" aria-label="地圖功能列">
      <button type="button" onClick={onShop}>
        <ToolbarIcon kind="shop" /><span>商店</span>
      </button>
      <button type="button" onClick={onSeals}>
        <ToolbarIcon kind="seals" /><span>圖鑑</span>
      </button>
      <AdultGate instant={admin} onOpen={onAdult} className="map-toolbar-adult"
        label={<><ToolbarIcon kind="adult" /><span>家長專區</span></>} />
    </nav>
  );
}

function ToolbarIcon({ kind }: { kind: 'shop' | 'seals' | 'adult' }) {
  const id = { shop: 'shop', seals: 'bestiary', adult: 'parent' }[kind];
  return <img className="map-toolbar-face" src={`/game-art/final/map-toolbar-buttons-v2/native/btn-${id}.png`}
    width={64} height={64} alt="" aria-hidden="true" draggable={false} />;
}
