import type { GlyphDef, PartDef } from './catalog';
import type { SplitAxis } from './assets';

function polyPath(part: PartDef): string {
  const ring = (pts: { x: number; y: number }[]) => {
    if (!pts.length) return '';
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ') + ' Z';
  };
  const outer = ring(part.polygon);
  const hole = part.hole && part.hole.length ? ' ' + ring(part.hole) : '';
  return outer + hole;
}

function centroid(part: PartDef): { x: number; y: number } {
  const pts = part.polygon;
  if (!pts.length) return { x: 500, y: 500 };
  return {
    x: pts.reduce((s, p) => s + p.x, 0) / pts.length,
    y: pts.reduce((s, p) => s + p.y, 0) / pts.length,
  };
}

/** 部件歸屬裂開半片：a = 左／上，b = 右／下。包圍結構外框與內部各跟一半。 */
export function partHalf(part: PartDef, glyph: GlyphDef, axis: SplitAxis): 'a' | 'b' {
  if (glyph.structure === 'ENCLOSED' || glyph.structure === 'SEMI') {
    return part.id === 'I' ? 'b' : 'a';
  }
  const c = centroid(part);
  if (axis === 'horizontal') return c.y < 500 ? 'a' : 'b';
  return c.x < 500 ? 'a' : 'b';
}

export function GlyphParts({
  glyph,
  axis,
  half,
  uid,
}: {
  glyph: GlyphDef;
  axis: SplitAxis;
  /** 省略＝待機，顯示全部部件 */
  half?: 'a' | 'b';
  uid: string;
}) {
  const parts = glyph.parts ?? [];
  const shown = half ? parts.filter((p) => partHalf(p, glyph, axis) === half) : parts;
  const d = glyph.path || glyph.contours.join(' ');
  return (
    <svg
      className="structure-dojo-glyph-svg"
      viewBox="0 0 1000 1000"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        {shown.map((p) => (
          <clipPath key={p.id} id={`${uid}-${half ?? 'all'}-${p.id}`} clipPathUnits="userSpaceOnUse">
            <path d={polyPath(p)} clipRule="evenodd" />
          </clipPath>
        ))}
      </defs>
      {shown.map((p) => {
        const [sx, sy] = half ? p.shift : [0, 0];
        return (
          <g
            key={p.id}
            clipPath={p.outlinePath ? undefined : `url(#${uid}-${half ?? 'all'}-${p.id})`}
            transform={half ? `translate(${sx} ${sy})` : undefined}
            data-part={p.id}
          >
            <path d={p.outlinePath || d} fill="#1A1A1A" fillRule="evenodd" />
          </g>
        );
      })}
    </svg>
  );
}
