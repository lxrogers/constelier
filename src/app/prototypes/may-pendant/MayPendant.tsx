'use client';
import { useEffect, useRef, useState } from 'react';
import { PENDANT_DEFAULTS } from '@/config/pendant-params';
import './may-pendant.css';

// Throwaway, for filming: the chart of 13 May 2000, 5:10 pm, San Francisco (the
// film's pendant), on a dark page, with the 3D pendant (M or the space bar) and
// the thickened 2D outline under it (O) each shown or hidden, and B to switch
// the background between near-black and a warm charcoal. The buttons do the
// same and stay out of the way until hovered.
const BIRTH = { year: 2000, month: 5, day: 13, hour: 17, minute: 10, lat: 37.7749, lon: -122.4194 };

export default function MayPendant() {
  const chart = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLCanvasElement>(null);
  const [model, setModel] = useState(true);
  // null: as the configurator does it (drawn while the pendant forms, gone once the metal is in).
  const [outline, setOutline] = useState<boolean | null>(null);
  const [warm, setWarm] = useState(false);
  const engineRef = useRef<{ destroy(): void; setOutline(mode: 'auto' | 'on' | 'off'): void } | null>(null);

  useEffect(() => {
    let gone = false;
    (async () => {
      const { initChartEngine } = await import('@/app/chart/chart-engine');
      if (gone || !chart.current || !stage.current) return;
      engineRef.current = initChartEngine(chart.current, stage.current, { params: PENDANT_DEFAULTS, urlOverrides: false, syncUrl: false, orbit: true, birth: BIRTH });
    })();
    return () => { gone = true; engineRef.current?.destroy(); engineRef.current = null; };
  }, []);

  useEffect(() => { engineRef.current?.setOutline(outline === null ? 'auto' : outline ? 'on' : 'off'); }, [outline]);

  // On <body>, because that is where the engine watches for a change of colours.
  useEffect(() => {
    document.body.classList.toggle('mp-warm', warm);
    return () => document.body.classList.remove('mp-warm');
  }, [warm]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'm' || e.key === ' ') { e.preventDefault(); setModel((on) => !on); }
      if (e.key === 'o') setOutline((on) => !on);
      if (e.key === 'b') setWarm((on) => !on);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <main className="mp">
      <div className="mp-chart">
        <canvas ref={chart} width="700" height="700" />
        <canvas ref={stage} width="700" height="700" className={model ? 'mp-model' : 'mp-model is-hidden'} />
      </div>
      <div className="mp-toggles">
        <button type="button" onClick={() => setWarm((on) => !on)}>{warm ? 'Black background' : 'Charcoal background'} (B)</button>
        <button type="button" onClick={() => setOutline((on) => !on)}>{outline ? 'Hide the outline' : 'Show the outline'} (O)</button>
        <button type="button" onClick={() => setModel((on) => !on)}>{model ? 'Hide the pendant' : 'Show the pendant'} (M)</button>
      </div>
      {/* The engine reads the birth from a form on the page; this one is never shown. */}
      <div className="mp-offstage" aria-hidden="true">
        <select id="birth-year" tabIndex={-1}></select>
        <select id="birth-month" tabIndex={-1}></select>
        <select id="birth-day" tabIndex={-1}></select>
        <select id="birth-hour" tabIndex={-1}></select>
        <select id="birth-minute" tabIndex={-1}></select>
        <input id="location" tabIndex={-1} readOnly />
        <div id="location-dropdown"></div>
        <div id="location-info"></div>
        <div id="error"></div>
      </div>
    </main>
  );
}
