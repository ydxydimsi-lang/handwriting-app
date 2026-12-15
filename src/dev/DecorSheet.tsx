import { SpiritAvatar } from '../SpiritAvatar';
import { ANCHOR_TYPES, SPIRIT_ANCHORS, placeDecoration } from '../decorAnchors';
import { ART_SET } from '../gameAssets';
import { DECORATIONS, SPIRITS, SPIRIT_IDS, type EvolutionStage } from '../progression';

const TILE = 150;
const STAGES: EvolutionStage[] = [1, 2, 3];
const DOT_COLORS = { headTop: '#ef4444', skullTop: '#f97316', eyes: '#2563eb', neck: '#16a34a', headSide: '#d946ef' } as const;

/** 3 精靈 × 3 階段 × 6 裝飾 (+ 錨點位置欄)，可用 ?only=<decoId> 只顯示一件 */
export function DecorSheet() {
  const only = new URLSearchParams(location.search).get('only');
  const decos = DECORATIONS.filter((d) => !only || d.id === only);
  return (
    <div className="decor-sheet">
      <h1>裝飾錨點比較圖（src/decorAnchors.ts，美術：{ART_SET}）</h1>
      <table>
        <thead>
          <tr>
            <th />
            <th>錨點</th>
            {decos.map((d) => (
              <th key={d.id}>
                {d.emoji} {d.name}
                <br />
                <small>{d.id}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {SPIRIT_IDS.flatMap((id) =>
            STAGES.map((st) => (
              <tr key={`${id}-${st}`}>
                <th className="row-label">
                  {SPIRITS[id].names[st - 1]}
                  <br />
                  <small>
                    {id} 第{st}階段
                  </small>
                </th>
                <td>
                  <div className="tile">
                    <SpiritAvatar id={id} stage={st} size={TILE} decorations={[]} still />
                    {ANCHOR_TYPES.map((t) => {
                      const anc = SPIRIT_ANCHORS[id][st][t];
                      if (!anc) return null;
                      return <span key={t} className="dot" title={t} style={{ left: `${anc.x}%`, top: `${anc.y}%`, background: DOT_COLORS[t] }} />;
                    })}
                  </div>
                </td>
                {decos.map((d) => {
                  const p = placeDecoration(id, st, d.id);
                  const note = !p ? '冇合適錨點 → 收埋' : [p.anchor, p.layer === 'behind' ? '畫喺後面' : ''].filter(Boolean).join(' · ');
                  return (
                    <td key={d.id}>
                      <div className="tile">
                        <SpiritAvatar id={id} stage={st} size={TILE} decorations={[d.id]} still />
                      </div>
                      <div className={`tile-note ${p ? '' : 'hidden'}`}>{note}</div>
                    </td>
                  );
                })}
              </tr>
            )),
          )}
        </tbody>
      </table>
      <div className="legend">
        {ANCHOR_TYPES.map((t) => (
          <span key={t}>
            <span className="dot static" style={{ background: DOT_COLORS[t] }} /> {t}
          </span>
        ))}
      </div>
    </div>
  );
}
