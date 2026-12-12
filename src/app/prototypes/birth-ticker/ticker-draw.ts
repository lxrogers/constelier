// Draws one frame of the birth ticker onto a canvas with a transparent
// background. Pure: the same settings, time and font families always give the
// same picture, which is what lets the preview and the exported movie agree.
import { type TickerSettings, tickerSeconds } from './ticker-settings';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const EASE = {
  chart: (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),      // the chart engine's own curve for the planets
  out: (x: number) => 1 - Math.pow(1 - x, 3),
  linear: (x: number) => x,
};

const partsOf = (date: string) => { const [year, month, day] = date.split('-').map(Number); return { year, month: month - 1, day }; };
const minutesOf = (time: string) => { const [h, m] = time.split(':').map(Number); return h * 60 + m; };
const mod = (n: number, by: number) => ((n % by) + by) % by;

// One piece of a line, as a wheel with its values printed round it: `at` is how
// far it has turned (a whole number means value `at` is square in the window)
// and `name` is what is printed at each place. `all` is everything it can ever
// read, which fixes how wide its place is, so nothing beside it shifts as it
// turns; `align` is where a value sits in that place.
type Align = 'left' | 'center' | 'right';
interface Slot { at: number; name: (i: number) => string; all: string[]; align: Align }
const fixed = (text: string): Slot => ({ at: 0, name: () => text, all: [text], align: 'left' });

// A wheel that turns `steps` places while k runs 0 to 1, without ever stopping
// on the way: its speed on screen is the speed of k, so wheels with more steps
// turn faster, they all slow down together and all come to rest together.
function wheel(from: number, steps: number, k: number, name: (n: number) => string | number, align: Align = 'center'): Slot {
  const dir = Math.sign(steps), count = Math.abs(steps);
  const read = (i: number) => String(name(from + dir * i));
  return { at: count * k, name: read, all: Array.from({ length: count + 1 }, (_, i) => read(i)), align };
}

// The day, the month and the year each turn on their own wheel, at their own
// rate, instead of counting through the calendar: the day goes round fastest.
function dateSlots(s: TickerSettings, k: number): Slot[] {
  const a = partsOf(s.fromDate), b = partsOf(s.toDate);
  const two = (n: number | string) => String(n).padStart(2, '0');
  const numeric = s.dateStyle === 'numeric';
  const dayOf = (n: number) => mod(n - 1, 31) + 1, monthOf = (n: number) => mod(n, 12);
  const day = wheel(a.day, mod(b.day - a.day, 31) + 31 * Math.round(s.dayTurns), k, (n) => (numeric ? two(dayOf(n)) : dayOf(n)), s.dateStyle === 'long' ? 'right' : 'center');
  const month = wheel(a.month, mod(b.month - a.month, 12) + 12 * Math.round(s.monthTurns), k, (n) => (numeric ? two(monthOf(n) + 1) : MONTHS[monthOf(n)]), s.dateStyle === 'us' ? 'right' : 'center');
  const year = wheel(a.year, b.year - a.year, k, (n) => n, 'left');
  if (numeric) return [day, fixed('.'), month, fixed('.'), year];
  if (s.dateStyle === 'us') return [month, fixed(' '), day, fixed(', '), year];
  return [day, fixed(' '), month, fixed(' '), year];
}

const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

// The clock, geared like an odometer: the minutes turn steadily, and the hour
// (and am/pm) is carried round during the last minute before it changes, so a
// whole minute always shows a whole hour.
function timeSlots(minutes: number): Slot[] {
  const carried = (every: number) => { const n = Math.floor(minutes / every); return n + clamp01(minutes - (n * every + every - 1)); };
  return [
    { at: carried(60), name: (i) => String(mod(i, 12) || 12), all: HOURS, align: 'right' }, fixed(':'),
    { at: minutes, name: (i) => MINUTES[mod(i, 60)], all: MINUTES, align: 'left' }, fixed(' '),
    { at: carried(720), name: (i) => (mod(i, 2) ? 'pm' : 'am'), all: ['am', 'pm'], align: 'left' },
  ];
}

// One line of the ticker: what its slots read at a given moment, and its size.
interface Line { at: (t: number) => Slot[]; px: number; drop: number }

function linesOf(s: TickerSettings, width: number): Line[] {
  const moment = (t: number) => {
    const k = EASE[s.easing](clamp01((t - s.hold) / Math.max(0.01, s.roll)));
    return {
      k,
      minutes: lerp(minutesOf(s.fromTime), minutesOf(s.toTime) + 1440 * Math.round(s.spins), k),
    };
  };
  const big = (s.size / 100) * width, little = big * s.small;
  const lines: Line[] = [];
  if (s.showDate) lines.push({ at: (t) => dateSlots(s, moment(t).k), px: big, drop: 0 });
  if (s.showTime) lines.push({ at: (t) => timeSlots(moment(t).minutes), px: little, drop: (little - big) * 0.2 });
  if (s.showPlace) lines.push({ at: () => [fixed(s.place)], px: little, drop: 0 });
  return lines;
}

// `family` is the CSS font family to draw with (see fontFamily in BirthTicker).
// `samples` > 1 smears each frame across the time it covers, so fast turns blur
// instead of strobing. Every slot keeps one place, as wide as its widest value,
// so the line never shifts sideways. A slot shows its wheel through a window one
// value tall: the value leaving rises and dims as the next comes up under it.
export function drawTicker(ctx: CanvasRenderingContext2D, s: TickerSettings, t: number, family: string, samples = 1) {
  const { width, height } = ctx.canvas;
  ctx.clearRect(0, 0, width, height);
  const total = tickerSeconds(s);
  const fade = (s.fadeIn > 0 ? clamp01(t / s.fadeIn) : 1) * (s.fadeOut > 0 ? clamp01((total - t) / s.fadeOut) : 1);
  if (fade <= 0) return;
  const n = s.blur ? Math.max(1, samples) : 1;
  const text = (v: string) => (s.uppercase ? v.toUpperCase() : v);
  ctx.save();
  ctx.fillStyle = s.colour;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  // Adding up n faint copies gives exactly one solid copy wherever nothing moved.
  ctx.globalCompositeOperation = 'lighter';
  const x = (s.x / 100) * width;
  let y = (s.y / 100) * height;
  for (const line of linesOf(s, width)) {
    const px = line.px;
    y += line.drop;
    ctx.font = `${px}px ${family}`;
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${s.tracking * px}px`;
    const wide = (v: string) => ctx.measureText(text(v)).width;
    const widths = line.at(t).map((slot) => Math.max(...slot.all.map(wide)));
    const start = s.align === 'center' ? x - widths.reduce((a, b) => a + b, 0) / 2 : x;
    const pitch = px * 0.85;                                  // how far apart the values sit round a wheel
    // Keep the browser's work to this line's own band (nothing is cut: a value has dimmed to nothing before it gets near the edge).
    ctx.save();
    ctx.beginPath();
    ctx.rect(start - px, y - px - pitch, widths.reduce((a, b) => a + b, 0) + 2 * px, px * 1.4 + 2 * pitch);
    ctx.clip();
    for (let i = 0; i < n; i++) {
      let at = start;
      line.at(t + (i / n) / s.fps).forEach((slot, j) => {
        const put = (v: string, dy: number, alpha: number) => {
          const spare = widths[j] - wide(v);
          ctx.globalAlpha = (fade / n) * alpha;
          ctx.fillText(text(v), at + (slot.align === 'center' ? spare / 2 : slot.align === 'right' ? spare : 0), y + dy);
        };
        const whole = Math.floor(slot.at), part = slot.at - whole;
        if (part < 1e-6 || !s.rolling) put(slot.name(Math.round(slot.at)), 0, 1);
        else {
          // A value dims in step with how far it is from the centre of the window: solid at rest, gone one place away.
          put(slot.name(whole), -part * pitch, 1 - part);
          put(slot.name(whole + 1), (1 - part) * pitch, part);
        }
        at += widths[j];
      });
    }
    ctx.restore();
    y += px * s.gap;
  }
  ctx.restore();
}
