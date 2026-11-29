'use client';

import { useEffect, useRef, useState } from 'react';
import { useSkyPendants } from '@/hooks/useSkyPendants';
import { SKY_CHARTS } from '../content';
import SkyWheel from './SkyWheel';

const BIRTHS = SKY_CHARTS.map((s) => s.birth);

// "No two are alike": a row of flat charts. Pointing at one pours its silver
// pendant in over it and turns it to the side. On a narrow screen there is no
// pointing: three of them stand one above the other, and each plays as it is
// scrolled to the middle of the screen and plays back as it leaves.
const STACKED = '(max-width: 860px)';   // as halo.css
export default function SkyCharts() {
  const list = useRef<HTMLUListElement>(null);
  const [armed, setArmed] = useState(false);
  const [active, setActive] = useState<number | null>(null);
  const pointer = useRef('');
  const [stacked, setStacked] = useState(false);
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

  useEffect(() => {
    const mq = window.matchMedia(STACKED);
    const sync = () => { setStacked(mq.matches); setActive(null); };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Stacked: whichever chart is crossing the middle of the screen is the one filled in.
  // The band is narrower than the gap between two charts, so there is never more than one.
  useEffect(() => {
    const el = list.current;
    if (!stacked || !el || !('IntersectionObserver' in window)) return;
    const stages = Array.from(el.querySelectorAll('.halo-sky-stage'));
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const i = stages.indexOf(e.target);
        if (e.isIntersecting) setActive(i); else setActive((a) => (a === i ? null : a));
      }
    }, { rootMargin: '-45% 0px -45% 0px' });
    stages.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [stacked]);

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
            onPointerEnter={(e) => { if (!stacked && e.pointerType === 'mouse') setActive(i); }}
            onPointerLeave={(e) => { if (!stacked && e.pointerType === 'mouse') setActive((a) => (a === i ? null : a)); }}
            // A mouse is already over the chart; a tap or a key press switches it on and off. Stacked, scrolling decides.
            onClick={() => { if (!stacked) setActive((a) => (a === i && pointer.current !== 'mouse' ? null : i)); }}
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
