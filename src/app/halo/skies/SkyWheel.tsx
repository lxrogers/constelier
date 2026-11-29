import { GLYPHS, spread } from '@/app/pendant/components/NatalChartFigure';
import { PENDANT_DEFAULTS } from '@/config/pendant-params';
import { SKY_HALF, type SkyChart } from '@/hooks/useSkyPendants';

// A small flat natal chart in the pendant's own units (its inner circle is
// 100): the ring of signs just outside where the rim will be, the planets,
// and a hairline for each aspect.

const R_IN = 100 + PENDANT_DEFAULTS.borderThickness + 6;
const R_OUT = R_IN + 26;

export default function SkyWheel({ chart }: { chart: SkyChart | null }) {
  const asc = chart?.ascDeg ?? 0;
  const at = (deg: number, r: number) => {
    const a = ((180 - deg + asc) * Math.PI) / 180;
    return { x: r * Math.cos(a), y: r * Math.sin(a) };
  };
  return (
    <svg viewBox={`${-SKY_HALF} ${-SKY_HALF} ${2 * SKY_HALF} ${2 * SKY_HALF}`} aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.8">
        <circle r={R_OUT} />
        <circle r={R_IN} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = at(i * 30, R_IN), b = at(i * 30, R_OUT);
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
      </g>
      {chart && (
        <g className="halo-sky-drawn">
          {chart.chords.map((c, i) => (
            <line
              key={i} x1={100 * Math.cos(c.a1)} y1={100 * Math.sin(c.a1)} x2={100 * Math.cos(c.a2)} y2={100 * Math.sin(c.a2)}
              stroke="currentColor" strokeOpacity="0.8" strokeWidth="1" strokeLinecap="round"
            />
          ))}
          {spread(chart.planets, 11).map((p) => {
            // The planet sits where its lines end, on the pendant's inner circle; a tick carries it out to the ring.
            const dot = at(p.deg, 100), rim = at(p.deg, R_IN), g = at(p.shownDeg, (R_IN + R_OUT) / 2);
            return (
              <g key={p.key} fill="currentColor">
                <line x1={dot.x} y1={dot.y} x2={rim.x} y2={rim.y} stroke="currentColor" strokeOpacity="0.45" strokeWidth="0.8" />
                <circle cx={dot.x} cy={dot.y} r="1.8" />
                <text x={g.x} y={g.y} textAnchor="middle" dominantBaseline="central" fontSize={p.key === 'sun' ? 17 : 15}>
                  {GLYPHS[p.key] ?? p.key[0].toUpperCase()}
                </text>
              </g>
            );
          })}
        </g>
      )}
    </svg>
  );
}
