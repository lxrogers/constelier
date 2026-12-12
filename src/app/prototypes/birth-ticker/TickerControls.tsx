'use client';
import type { TickerSettings } from './ticker-settings';

type Set = (change: Partial<TickerSettings>) => void;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="bt-row"><span>{label}</span>{children}</label>;
}

function Slider({ label, value, min, max, step, unit = '', onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (v: number) => void }) {
  return (
    <Row label={label}>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(+e.target.value)} />
      <output>{value}{unit}</output>
    </Row>
  );
}

function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <label className="bt-check"><input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} /> {label}</label>;
}

// Every setting of the ticker, grouped.
export default function TickerControls({ s, set }: { s: TickerSettings; set: Set }) {
  return (
    <>
      <fieldset>
        <legend>What it says</legend>
        <Row label="From"><input type="date" value={s.fromDate} onChange={(e) => set({ fromDate: e.target.value })} /><input type="time" value={s.fromTime} onChange={(e) => set({ fromTime: e.target.value })} /></Row>
        <Row label="To (the birth)"><input type="date" value={s.toDate} onChange={(e) => set({ toDate: e.target.value })} /><input type="time" value={s.toTime} onChange={(e) => set({ toTime: e.target.value })} /></Row>
        <Row label="Place"><input type="text" value={s.place} onChange={(e) => set({ place: e.target.value })} /></Row>
        <Row label="Date written as">
          <select value={s.dateStyle} onChange={(e) => set({ dateStyle: e.target.value as TickerSettings['dateStyle'] })}>
            <option value="long">13 May 2000</option><option value="us">May 13, 2000</option><option value="numeric">13.05.2000</option>
          </select>
        </Row>
        <div className="bt-ticks">
          <Check label="Date" value={s.showDate} onChange={(v) => set({ showDate: v })} />
          <Check label="Time" value={s.showTime} onChange={(v) => set({ showTime: v })} />
          <Check label="Place" value={s.showPlace} onChange={(v) => set({ showPlace: v })} />
        </div>
      </fieldset>

      <fieldset>
        <legend>Timing</legend>
        <Slider label="Still at the start" value={s.hold} min={0} max={5} step={0.1} unit=" s" onChange={(v) => set({ hold: v })} />
        <Slider label="Rolling" value={s.roll} min={0.5} max={12} step={0.1} unit=" s" onChange={(v) => set({ roll: v })} />
        <Slider label="Still at the end" value={s.tail} min={0} max={10} step={0.1} unit=" s" onChange={(v) => set({ tail: v })} />
        <Row label="Pace">
          <select value={s.easing} onChange={(e) => set({ easing: e.target.value as TickerSettings['easing'] })}>
            <option value="chart">Like the planets (slow, fast, slow)</option><option value="out">Fast, then settling</option><option value="linear">Steady</option>
          </select>
        </Row>
        <Slider label="Clock runs through" value={s.spins} min={0} max={12} step={1} unit=" days" onChange={(v) => set({ spins: v })} />
        <Slider label="Day goes round" value={s.dayTurns} min={0} max={4} step={1} unit="×" onChange={(v) => set({ dayTurns: v })} />
        <Slider label="Month goes round" value={s.monthTurns} min={0} max={3} step={1} unit="×" onChange={(v) => set({ monthTurns: v })} />
        <div className="bt-ticks">
          <Check label="Digits roll" value={s.rolling} onChange={(v) => set({ rolling: v })} />
          <Check label="Motion blur" value={s.blur} onChange={(v) => set({ blur: v })} />
        </div>
        <Slider label="Fade in" value={s.fadeIn} min={0} max={3} step={0.1} unit=" s" onChange={(v) => set({ fadeIn: v })} />
        <Slider label="Fade out" value={s.fadeOut} min={0} max={3} step={0.1} unit=" s" onChange={(v) => set({ fadeOut: v })} />
      </fieldset>

      <fieldset>
        <legend>Look</legend>
        <Row label="Typeface">
          <select value={s.font} onChange={(e) => set({ font: e.target.value as TickerSettings['font'] })}>
            <option value="moulin">Moulin (the headlines)</option><option value="graphik">Graphik (the body)</option><option value="bodoni">Bodoni Moda (the wordmark)</option>
          </select>
        </Row>
        <Slider label="Size" value={s.size} min={2} max={14} step={0.1} unit="%" onChange={(v) => set({ size: v })} />
        <Slider label="Time and place" value={s.small} min={0.25} max={1} step={0.01} unit="×" onChange={(v) => set({ small: v })} />
        <Slider label="Letter spacing" value={s.tracking} min={-0.05} max={0.4} step={0.005} unit=" em" onChange={(v) => set({ tracking: v })} />
        <Slider label="Line spacing" value={s.gap} min={0.9} max={2.5} step={0.05} unit="×" onChange={(v) => set({ gap: v })} />
        <Slider label="Across" value={s.x} min={0} max={100} step={0.5} unit="%" onChange={(v) => set({ x: v })} />
        <Slider label="Down" value={s.y} min={0} max={100} step={0.5} unit="%" onChange={(v) => set({ y: v })} />
        <Row label="Colour"><input type="color" value={s.colour} onChange={(e) => set({ colour: e.target.value })} /></Row>
        <div className="bt-ticks">
          <Check label="Centred" value={s.align === 'center'} onChange={(v) => set({ align: v ? 'center' : 'left' })} />
          <Check label="Capitals" value={s.uppercase} onChange={(v) => set({ uppercase: v })} />
        </div>
      </fieldset>

      <fieldset>
        <legend>Movie</legend>
        <Row label="Size">
          <select value={`${s.width}x${s.height}`} onChange={(e) => { const [width, height] = e.target.value.split('x').map(Number); set({ width, height }); }}>
            <option value="2160x3840">2160 × 3840 (4K vertical)</option><option value="1080x1920">1080 × 1920 (vertical)</option>
            <option value="3840x2160">3840 × 2160 (4K wide)</option><option value="1920x1080">1920 × 1080 (wide)</option>
          </select>
        </Row>
        <Row label="Frames a second">
          <select value={s.fps} onChange={(e) => set({ fps: +e.target.value })}>
            <option value={24}>24 (as the film)</option><option value={25}>25</option><option value={30}>30</option><option value={60}>60</option>
          </select>
        </Row>
      </fieldset>
    </>
  );
}
