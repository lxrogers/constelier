'use client';
import { useEffect, useRef, useState } from 'react';
import { drawTicker } from './ticker-draw';
import { type TickerSettings, tickerSeconds } from './ticker-settings';

export type Backdrop = 'paper' | 'dark' | 'checks';
const PREVIEW_WIDTH = 540;      // the preview is drawn smaller than the export, at the same proportions

// The animation playing in a loop over a stand-in background, with a scrubber.
export default function TickerStage({ settings, family, backdrop }: { settings: TickerSettings; family: string; backdrop: Backdrop }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(true);
  const [time, setTime] = useState(0);
  const clock = useRef({ at: 0, last: 0 });
  const total = tickerSeconds(settings);

  useEffect(() => {
    const c = canvas.current;
    c.width = PREVIEW_WIDTH;
    c.height = Math.round(PREVIEW_WIDTH * settings.height / settings.width);
    let raf = 0;
    const frame = (now: number) => {
      const k = clock.current;
      if (playing) k.at = (k.at + (now - (k.last || now)) / 1000) % (total + 0.8);     // a short pause before it loops
      k.last = now;
      const t = Math.min(k.at, total);
      drawTicker(c.getContext('2d'), settings, t, family, 4);
      setTime(t);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [settings, family, playing, total]);

  return (
    <div className="bt-stage">
      <div className={`bt-frame bt-${backdrop}`} style={{ aspectRatio: `${settings.width} / ${settings.height}` }}>
        <canvas ref={canvas} />
      </div>
      <div className="bt-transport">
        <button type="button" onClick={() => { clock.current.last = 0; setPlaying(!playing); }}>{playing ? 'Pause' : 'Play'}</button>
        <input type="range" min={0} max={total} step={1 / settings.fps} value={time} aria-label="Position"
          onChange={(e) => { clock.current.at = +e.target.value; clock.current.last = 0; setPlaying(false); }} />
        <output>{time.toFixed(2)} s</output>
      </div>
    </div>
  );
}
