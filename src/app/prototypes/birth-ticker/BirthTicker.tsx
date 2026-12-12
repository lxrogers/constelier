'use client';
import { useEffect, useState } from 'react';
import TickerControls from './TickerControls';
import TickerStage, { type Backdrop } from './TickerStage';
import { TICKER_DEFAULTS, type TickerFont, type TickerSettings, loadTicker, saveTicker, tickerFrames, tickerSeconds } from './ticker-settings';
import { useTickerExport } from './useTickerExport';
import './birth-ticker.css';

// The CSS family a typeface choice draws with. The wordmark's face is loaded
// by next/font under a generated name, which the page keeps in --f-wordmark.
function fontFamily(font: TickerFont): string {
  if (font === 'graphik') return "'Graphik Web', system-ui, sans-serif";
  if (font === 'bodoni') return (getComputedStyle(document.documentElement).getPropertyValue('--f-wordmark').trim() || 'Didot') + ', serif';
  return "'Moulin', 'Times New Roman', serif";
}

export default function BirthTicker() {
  const [settings, setSettings] = useState<TickerSettings>(TICKER_DEFAULTS);
  const [family, setFamily] = useState('');
  const [backdrop, setBackdrop] = useState<Backdrop>('paper');
  const exporter = useTickerExport();

  useEffect(() => { setSettings(loadTicker()); }, []);
  // A canvas draws with a fallback until its font has loaded, so wait for it.
  useEffect(() => {
    const wanted = fontFamily(settings.font);
    let stale = false;
    document.fonts.load(`40px ${wanted}`).then(() => { if (!stale) setFamily(wanted); });
    return () => { stale = true; };
  }, [settings.font]);

  const set = (change: Partial<TickerSettings>) => setSettings((old) => { const next = { ...old, ...change }; saveTicker(next); return next; });
  const { state } = exporter;

  return (
    <main className="bt">
      {family && <TickerStage settings={settings} family={family} backdrop={backdrop} />}
      <aside className="bt-panel">
        <h1>Birth ticker</h1>
        <p className="bt-lede">The date, time and place rolling to the birth, to lay over the film. The defaults are timed to the chart: a second still, then 5.2 seconds while the planets sweep in.</p>
        <div className="bt-seg" role="group" aria-label="Preview background">
          {(['paper', 'dark', 'checks'] as Backdrop[]).map((b) => <button key={b} type="button" aria-pressed={b === backdrop} onClick={() => setBackdrop(b)}>{b === 'paper' ? 'On paper' : b === 'dark' ? 'On dark' : 'Transparent'}</button>)}
        </div>
        <TickerControls s={settings} set={set} />
        <div className="bt-export">
          <button type="button" className="bt-go" disabled={state.busy || !family} onClick={() => exporter.run(settings, family)}>
            {state.busy ? `Exporting ${state.done} of ${state.total}` : 'Export transparent movie'}
          </button>
          <button type="button" className="bt-plain" onClick={() => set(TICKER_DEFAULTS)}>Reset</button>
          <p className="bt-note">{tickerSeconds(settings).toFixed(1)} seconds, {tickerFrames(settings)} frames. Apple ProRes 4444 with transparency, which Final Cut takes as it is.</p>
          {state.file && !state.busy && <p className="bt-note">Saved as <code>{state.file}</code> ({(state.bytes / 1e6).toFixed(1)} MB). <a href={exporter.downloadUrl}>Download it</a></p>}
          {state.error && <p className="bt-error">{state.error}</p>}
        </div>
      </aside>
    </main>
  );
}
