import type { FurnitureKind } from '../rooms/model';

/** Plan symbols drawn in a box from 0,0 to w,h, with the back of the piece at the top. */
export function FurnitureGlyph({ kind, w, h }: { kind: FurnitureKind; w: number; h: number }) {
  const s = Math.min(w, h);
  switch (kind) {
    case 'desk':
      return (
        <>
          <rect x={w * 0.32} y={h * 0.14} width={w * 0.36} height={h * 0.1} rx={1} />
          <path d={`M${w * 0.34} ${h * 0.62}H${w * 0.66}`} />
          <path d={`M${w * 0.36} ${h}a${w * 0.14} ${h * 0.24} 0 0 1 ${w * 0.28} 0`} />
        </>
      );
    case 'bed':
      return (
        <>
          {w > 1.2 * (h / 2) ? (
            <>
              <rect x={w * 0.08} y={h * 0.05} width={w * 0.38} height={h * 0.16} rx={s * 0.05} />
              <rect x={w * 0.54} y={h * 0.05} width={w * 0.38} height={h * 0.16} rx={s * 0.05} />
            </>
          ) : (
            <rect x={w * 0.15} y={h * 0.05} width={w * 0.7} height={h * 0.16} rx={s * 0.05} />
          )}
          <path d={`M0 ${h * 0.3}H${w}M0 ${h * 0.4}H${w}`} />
        </>
      );
    case 'sofa':
    case 'armchair': {
      const arm = Math.min(w * 0.18, h * 0.22);
      return (
        <>
          <path d={`M${arm} ${h}V${h * 0.28}H${w - arm}V${h}`} />
          {kind === 'sofa' && <path d={`M${w / 2} ${h * 0.28}V${h}`} />}
        </>
      );
    }
    case 'table':
      return (
        <rect x={s * 0.1} y={s * 0.1} width={w - s * 0.2} height={h - s * 0.2} rx={s * 0.06} />
      );
    case 'shelf':
      return <path d={`M${w * 0.25} 0V${h}M${w * 0.5} 0V${h}M${w * 0.75} 0V${h}`} />;
    case 'wardrobe':
      return <path d={`M${w / 2} 0V${h}M0 ${h * 0.86}H${w}`} />;
    case 'plant': {
      const leaves = Array.from({ length: 7 }, (_, i) => (i * 360) / 7);
      return (
        <g transform={`translate(${w / 2} ${h / 2})`}>
          {leaves.map((angle) => (
            <path
              key={angle}
              transform={`rotate(${angle})`}
              d={`M0 0Q${s * 0.16} ${-s * 0.24} 0 ${-s * 0.46}Q${-s * 0.16} ${-s * 0.24} 0 0`}
            />
          ))}
        </g>
      );
    }
    case 'other':
      return <path d={`M0 0L${w} ${h}M${w} 0L0 ${h}`} opacity={0.4} />;
  }
}
