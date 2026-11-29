'use client';

import { useEffect, useRef, useState } from 'react';
import { useSkyPendants } from '@/hooks/useSkyPendants';
import { SKY_CHARTS } from '../content';
import SkyWheel from './SkyWheel';

const BIRTHS = SKY_CHARTS.map((s) => s.birth);

// "No two are alike": a row of flat charts. Pointing at one (or tapping it,
// on a touch screen) pours its silver pendant in over it, then turns it to the side.
export default function SkyCharts() {
  const list = useRef<HTMLUListElement>(null);
  const [armed, setArmed] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const pointer = useRef('');
  const { charts, tilts, canvases } = useSkyPendants(BIRTHS, active, armed);

  useEffect(() => {
    const el = list.current;
    if (!el) return;
    if (!('IntersectionObserver' in window)) { setArmed(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setArmed(true); io.disconnect(); }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <ul className="halo-skies" ref={list}>
      {SKY_CHARTS.map((s, i) => (
        <li key={s.sky} className="halo-sky rise" style={{ ['--i' as string]: i }}>
          <button
            type="button"
            className="halo-sky-stage"
            aria-pressed={active === i}
            aria-label={`Chart for ${s.sky}, ${s.detail}. Show its pendant`}
            onPointerDown={(e) => { pointer.current = e.pointerType; }}
            onKeyDown={() => { pointer.current = ''; }}
            onPointerEnter={(e) => { if (e.pointerType === 'mouse') setActive(i); }}
            onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive((a) => (a === i ? null : a)); }}
            // A mouse is already over the chart; a tap or a key press switches it on and off.
            onClick={() => setActive((a) => (a === i && pointer.current !== 'mouse' ? null : i))}
          >
            <span className="halo-sky-tilt" ref={(el) => { tilts.current[i] = el; }}>
              <SkyWheel chart={charts[i]} />
            </span>
            <canvas className="halo-sky-metal" width={2} height={2} ref={(el) => { canvases.current[i] = el; }} />
          </button>
          <p className="halo-card-title">{s.sky}</p>
          <p className="halo-card-sub">{s.detail}</p>
        </li>
      ))}
    </ul>
  );
}
