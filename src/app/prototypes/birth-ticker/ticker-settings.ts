// What can be tuned on the birth ticker: the text that rolls from one date,
// time and place to the birth's, timed to the film's chart.

export type TickerFont = 'moulin' | 'graphik' | 'bodoni';
export type TickerEasing = 'chart' | 'out' | 'linear';
export type DateStyle = 'long' | 'us' | 'numeric';

export interface TickerSettings {
  // Where the date and clock start, and the birth they arrive at.
  fromDate: string; fromTime: string;      // '1999-10-26', '17:00'
  toDate: string; toTime: string;
  place: string;
  showDate: boolean; showTime: boolean; showPlace: boolean;
  dateStyle: DateStyle;
  // Seconds: still at the start, rolling, still at the end.
  hold: number; roll: number; tail: number;
  easing: TickerEasing;
  spins: number;             // whole extra days the clock runs through on the way
  dayTurns: number;          // whole extra times the day's wheel goes round on the way
  monthTurns: number;        // and the month's
  rolling: boolean;          // digits roll up like an odometer, rather than switching
  blur: boolean;             // smear fast rolls, like a shutter would
  // Look.
  font: TickerFont;
  size: number;              // the date's cap height-ish size, as % of the frame's width
  small: number;             // the time and place, as a share of the date's size
  tracking: number;          // letter spacing, in em
  gap: number;               // line spacing, as a multiple of the size
  uppercase: boolean;
  colour: string;
  align: 'left' | 'center';
  x: number; y: number;      // where the block sits, as % of the frame
  fadeIn: number; fadeOut: number;       // seconds
  // The exported movie.
  fps: number;
  width: number; height: number;
}

// The defaults match the Lawrence cut of the film (tools/blender/cuts/lawrence.py):
// a second on the still chart, then the planets sweep in over 5.2 seconds.
export const TICKER_DEFAULTS: TickerSettings = {
  fromDate: '1999-10-26', fromTime: '17:00',
  toDate: '2000-05-13', toTime: '17:10',
  place: 'San Francisco, California',
  showDate: true, showTime: true, showPlace: true,
  dateStyle: 'long',
  hold: 1.0, roll: 5.2, tail: 3.0,
  easing: 'chart',
  spins: 3,
  dayTurns: 1, monthTurns: 1,
  rolling: true,
  blur: true,
  font: 'moulin',
  size: 6.4, small: 0.5, tracking: 0.01, gap: 1.35,
  uppercase: false,
  colour: '#3a3834',
  align: 'center',
  x: 50, y: 82,
  fadeIn: 0.5, fadeOut: 0,
  fps: 24,
  width: 2160, height: 3840,
};

export const tickerSeconds = (s: TickerSettings) => s.hold + s.roll + s.tail;
export const tickerFrames = (s: TickerSettings) => Math.round(tickerSeconds(s) * s.fps);

const KEY = 'constelier-birth-ticker';

export function loadTicker(): TickerSettings {
  try {
    return { ...TICKER_DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return TICKER_DEFAULTS;
  }
}

export function saveTicker(s: TickerSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
