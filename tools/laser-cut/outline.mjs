// Flat 2D cut outline of a pendant, in millimetres, for laser cutting.
//
// Same geometry as the cast pendants: the Liquid outline from
// modules/organic and the bail from modules/pendant-build.js
// (meshOptionsFor + bailOuterLinks, copied here so this runs without the
// three/makerjs imports those files pull in). Output is a list of closed
// loops, each a list of links (arc / bezier / line) in mm, y pointing up,
// bail at the top. Loop 0 is the outer edge; the rest are holes.
import { Horoscope, Origin } from '../../horoscope-bundle.js';
import { buildLiquidOutline } from '../../modules/organic/outline-liquid.js';
import { castabilityMetrics, outlineDataToLoops } from '../../modules/organic/outline-common.js';

const PLANET_KEYS = ['sun', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'];
const normDeg = (d) => ((d % 360) + 360) % 360;

export function chordsFor(p, aspects) {
  const origin = new Origin({ year: p.year, month: p.month - 1, date: p.day, hour: p.hour, minute: p.minute, latitude: p.lat, longitude: p.lon });
  const h = new Horoscope({ origin, houseSystem: 'placidus', zodiac: 'tropical', aspectPoints: ['all'], aspectTypes: ['major'], language: 'en' });
  const asc = h.Ascendant.ChartPosition.Ecliptic.DecimalDegrees;
  const ang = {};
  for (const k of PLANET_KEYS) {
    const e = h.CelestialBodies[k]?.ChartPosition?.Ecliptic?.DecimalDegrees;
    if (typeof e === 'number') ang[k] = normDeg(180 - e + asc) * Math.PI / 180;
  }
  const chords = [];
  for (const a of h.Aspects.all) {
    if (!aspects.includes(a.aspectKey)) continue;
    const a1 = ang[a.point1Key], a2 = ang[a.point2Key];
    if (a1 !== undefined && a2 !== undefined) chords.push({ a1, a2 });
  }
  return chords;
}

// Model-unit settings from mm settings, as withDerived() in
// src/config/pendant-params.ts does.
export function derive(S) {
  const rimMm = Math.min(S.rimWidthMm, S.diameterMm / 2 - 1);
  const u = 100 / Math.max(1, S.diameterMm / 2 - rimMm);
  return { ...S, borderThickness: rimMm * u, lineThickness: (S.barWidthMm / 2) * u };
}

// ── copied from modules/pendant-build.js (meshOptionsFor's bail part) ──
function neckWidth(A, B, cy, f) {
  const a = A + f, b = B + f;
  if (-cy >= a + b) return 0;
  const py = (cy * cy - b * b + a * a) / (2 * cy);
  const px = Math.sqrt(Math.max(0, a * a - py * py));
  return Math.max(0, 2 * (px - f));
}
function minBlendForNeck(A, B, cy, minWidth) {
  if (neckWidth(A, B, cy, 0) >= minWidth) return 0;
  let best = 0, bestW = 0;
  for (let f = 0.25; f <= 4 * B; f += 0.25) {
    const w = neckWidth(A, B, cy, f);
    if (w >= minWidth) return f;
    if (w > bestW) { bestW = w; best = f; }
  }
  return best;
}
function bailFor({ borderThickness, diameterMm, bailInnerMm, bailBand, bailGapMm, bailBlend }) {
  const outerR = 100 + borderThickness;
  const unitsPerMm = (2 * outerR) / Math.max(1, diameterMm);
  const rim = Math.max(1, borderThickness);
  const innerR = Math.max(0.5, bailInnerMm / 2 * unitsPerMm);
  const band = Math.max(0.5, bailBand * rim);
  const gap = Math.max(0, bailGapMm) * unitsPerMm;
  const cy = -(outerR + gap + innerR);
  const blend = Math.max(Math.max(0, bailBlend) * rim, minBlendForNeck(outerR, innerR + band, cy, 1.5 * band));
  return { cy, innerR, outerR: innerR + band, blend };
}
// ── copied from modules/fast-pendant-mesh.js ──
function bailOuterLinks(A, { cy, outerR: B, blend }) {
  const f = Math.max(0, blend);
  const a = A + f, b = B + f;
  const py = (cy * cy - b * b + a * a) / (2 * cy);
  const px = Math.sqrt(Math.max(0, a * a - py * py));
  const deg = (r) => r * 180 / Math.PI;
  const arc = (origin, radius, start, end, reversed = false) =>
    ({ type: 'arc', origin, radius, startAngle: deg(start), endAngle: deg(end), reversed });
  const links = [arc([0, 0], A, Math.atan2(py, px), Math.atan2(py, -px))];
  if (f > 1e-3) links.push(arc([-px, py], f, Math.atan2(cy - py, px), Math.atan2(-py, px), true));
  links.push(arc([0, cy], B, Math.atan2(py - cy, -px), Math.atan2(py - cy, px)));
  if (f > 1e-3) links.push(arc([px, py], f, Math.atan2(-py, -px), Math.atan2(cy - py, -px), true));
  return links;
}

// Pendant -> { loops (mm, y up), metrics }.
export function buildCutOutline(person, settings) {
  const S = derive(settings);
  const chords = chordsFor(person, S.aspects);
  const data = buildLiquidOutline(chords, 100, S.borderThickness, {
    midHalfWidth: S.lineThickness, minArea: S.minArea, minAngle: S.minAngle, blend: S.liquidity, resolution: 0.25,
  });
  const mm = S.diameterMm / (2 * (100 + S.borderThickness));
  const outerR = 100 + S.borderThickness;
  const bail = S.bailEnabled ? bailFor(S) : null;
  const outer = bail ? bailOuterLinks(outerR, bail)
    : [{ type: 'arc', origin: [0, 0], radius: outerR, startAngle: 0, endAngle: 360, reversed: false }];
  const holes = [];
  if (bail) holes.push([{ type: 'arc', origin: [0, bail.cy], radius: bail.innerR, startAngle: 0, endAngle: 360, reversed: false }]);
  for (const ch of data.voidChains) holes.push(ch.links);
  // model units, y down (bail at negative y) -> mm, y up
  const T = ([x, y]) => [x * mm, -y * mm];
  const loops = [outer, ...holes].map((links) => links.map((l) => toMM(l, mm, T)));
  const metrics = castabilityMetrics(outlineDataToLoops(data, 0.3), 100, S.borderThickness);
  return {
    loops, chords: chords.length, voids: data.voidChains.length, mmPerUnit: mm,
    minBarMm: metrics.minWire * mm, minVoidAreaMm2: metrics.minVoid * mm * mm,
    bail: bail ? { holeMm: 2 * bail.innerR * mm, bandMm: (bail.outerR - bail.innerR) * mm, topMm: (-bail.cy + bail.outerR) * mm } : null,
    settings: S,
  };
}

function toMM(l, mm, T) {
  if (l.type === 'line') return { type: 'line', origin: T(l.origin), end: T(l.end), reversed: l.reversed };
  if (l.type === 'bezier') return { type: 'bezier', p0: T(l.p0), c1: T(l.c1), c2: T(l.c2), p3: T(l.p3), reversed: l.reversed };
  // y flip mirrors angles: a -> -a, so start/end swap and the sweep keeps its sense reversed
  return { type: 'arc', origin: T(l.origin), radius: l.radius * mm, startAngle: -l.endAngle, endAngle: -l.startAngle, reversed: !l.reversed };
}

// Links -> ordered list of drawing segments in traversal order:
// { kind: 'L', p0, p1 } or { kind: 'C', p0, c1, c2, p1 } (arcs split into
// cubic pieces of at most 45°, error under 1e-6 of the radius).
export function segments(links) {
  const segs = [];
  for (const l of links) {
    if (l.type === 'line') {
      const [a, b] = l.reversed ? [l.end, l.origin] : [l.origin, l.end];
      segs.push({ kind: 'L', p0: a, p1: b });
    } else if (l.type === 'bezier') {
      segs.push(l.reversed ? { kind: 'C', p0: l.p3, c1: l.c2, c2: l.c1, p1: l.p0 } : { kind: 'C', p0: l.p0, c1: l.c1, c2: l.c2, p1: l.p3 });
    } else {
      let span = l.endAngle - l.startAngle;
      while (span <= 0) span += 360;
      const n = Math.max(1, Math.ceil(span / 45));
      const d = span / n * Math.PI / 180;
      const k = 4 / 3 * Math.tan(d / 4);
      const [ox, oy] = l.origin, r = l.radius;
      for (let i = 0; i < n; i++) {
        let a0 = (l.startAngle * Math.PI / 180) + i * d, a1 = a0 + d;
        let s = 1;
        if (l.reversed) { a0 = (l.endAngle * Math.PI / 180) - i * d; a1 = a0 - d; s = -1; }
        const p0 = [ox + r * Math.cos(a0), oy + r * Math.sin(a0)], p1 = [ox + r * Math.cos(a1), oy + r * Math.sin(a1)];
        const c1 = [p0[0] - s * k * r * Math.sin(a0), p0[1] + s * k * r * Math.cos(a0)];
        const c2 = [p1[0] + s * k * r * Math.sin(a1), p1[1] - s * k * r * Math.cos(a1)];
        segs.push({ kind: 'C', p0, c1, c2, p1 });
      }
    }
  }
  return segs;
}

// Segments -> polyline with chord error under `tol` (mm).
export function polyline(segs, tol = 0.001) {
  const pts = [];
  const bez = (s, t) => {
    const u = 1 - t;
    return [0, 1].map((k) => u * u * u * s.p0[k] + 3 * u * u * t * s.c1[k] + 3 * u * t * t * s.c2[k] + t * t * t * s.p1[k]);
  };
  for (const s of segs) {
    if (s.kind === 'L') { pts.push(s.p0); continue; }
    const len = Math.hypot(s.c1[0] - s.p0[0], s.c1[1] - s.p0[1]) + Math.hypot(s.c2[0] - s.c1[0], s.c2[1] - s.c1[1]) + Math.hypot(s.p1[0] - s.c2[0], s.p1[1] - s.c2[1]);
    // second-difference bound for the cubic
    const dd = Math.max(...[0, 1].map((k) => Math.max(Math.abs(s.p0[k] - 2 * s.c1[k] + s.c2[k]), Math.abs(s.c1[k] - 2 * s.c2[k] + s.p1[k]))));
    const n = Math.max(1, Math.ceil(Math.sqrt((6 * Math.SQRT2 * dd) / (8 * tol))), Math.ceil(len / 0.25));
    for (let i = 0; i < n; i++) pts.push(bez(s, i / n));
  }
  const out = [];
  for (const p of pts) { const q = out.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-7) out.push(p); }
  if (out.length > 1 && Math.hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) < 1e-7) out.pop();
  return out;
}

// Gaps between consecutive segments (should all be ~0 for a closed loop).
export function maxGap(segs) {
  let g = 0;
  for (let i = 0; i < segs.length; i++) {
    const a = segs[i].p1, b = segs[(i + 1) % segs.length].p0;
    g = Math.max(g, Math.hypot(a[0] - b[0], a[1] - b[1]));
  }
  return g;
}
