// Check the 2D cut outline against an existing pendant STL: slice the mesh
// halfway up and measure how far each slice point is from the outline.
//   node validate-stl.mjs <people.json> <id> <file.stl> <settings.json>
import fs from 'fs';
import { buildCutOutline, segments, polyline } from './outline.mjs';

const [peopleFile, id, stlFile, settingsFile] = process.argv.slice(2);
const person = JSON.parse(fs.readFileSync(peopleFile, 'utf8')).find((p) => p.id === id);
const S = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
const out = buildCutOutline(person, S);
const polys = out.loops.map((l) => polyline(segments(l), 0.0005));

const buf = fs.readFileSync(stlFile);
const n = buf.readUInt32LE(80);
let zmin = Infinity, zmax = -Infinity;
const tri = [];
for (let i = 0; i < n; i++) {
  const o = 84 + i * 50 + 12;
  const v = [0, 1, 2].map((k) => [buf.readFloatLE(o + k * 12), -buf.readFloatLE(o + k * 12 + 4), buf.readFloatLE(o + k * 12 + 8)]);
  for (const p of v) { zmin = Math.min(zmin, p[2]); zmax = Math.max(zmax, p[2]); }
  tri.push(v);
}
const z = (zmin + zmax) / 2;
const slice = [];
for (const v of tri) {
  const pts = [];
  for (let k = 0; k < 3; k++) {
    const a = v[k], b = v[(k + 1) % 3];
    if ((a[2] - z) * (b[2] - z) < 0) { const t = (z - a[2]) / (b[2] - a[2]); pts.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); }
  }
  if (pts.length === 2) slice.push(pts[0], pts[1]);
}
// distance from each slice point to nearest outline segment (grid-bucketed)
const segs = [];
for (const P of polys) for (let i = 0; i < P.length; i++) segs.push([P[i], P[(i + 1) % P.length]]);
const cell = 0.2, grid = new Map();
const key = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
for (const s of segs) {
  const x0 = Math.min(s[0][0], s[1][0]), x1 = Math.max(s[0][0], s[1][0]), y0 = Math.min(s[0][1], s[1][1]), y1 = Math.max(s[0][1], s[1][1]);
  for (let gx = Math.floor(x0 / cell); gx <= Math.floor(x1 / cell); gx++) for (let gy = Math.floor(y0 / cell); gy <= Math.floor(y1 / cell); gy++) {
    const k = `${gx},${gy}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s);
  }
}
const dseg = (p, [a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1]; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
let max = 0, sum = 0;
for (const p of slice) {
  let best = Infinity;
  const gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell);
  for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (const s of grid.get(`${gx + dx},${gy + dy}`) || []) best = Math.min(best, dseg(p, s));
  max = Math.max(max, best); sum += best;
}
console.log(JSON.stringify({ id, voids: out.voids, slicePts: slice.length, maxDevMm: +max.toFixed(4), meanDevMm: +(sum / slice.length).toFixed(5), thicknessMm: +(zmax - zmin).toFixed(3) }));
