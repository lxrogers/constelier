// Laser-cut files for a set of pendants: true-size cut outlines in mm.
//
//   node tools/laser-cut/export.mjs <people.json> <sizes.json> <outDir>
//
// people.json: birth details, as tools/march-remake (keep it out of git).
// sizes.json:  { "<id>": <diameter mm>, ... } — which pendants, at what size.
// Settings come from src/config/pendant-defaults.json, with the diameter
// replaced per pendant (bar and rim widths stay fixed in mm, as on the site).
//
// Writes, per pendant: <name>.pdf, .svg, .dxf (cut lines only: 0.001" red
// hairline, no fill, no text). Plus all-pendants-sheet.{pdf,svg,dxf} with
// every piece laid out 4 mm apart, proof.pdf (labelled, with sizes and a
// 10 mm scale bar, not for cutting) and report.json.
import fs from 'fs';
import path from 'path';
import { buildCutOutline, segments, polyline, maxGap } from './outline.mjs';

const [peopleFile, sizesFile, outDir] = process.argv.slice(2);
if (!peopleFile || !sizesFile || !outDir) { console.error('usage: export.mjs <people.json> <sizes.json> <outDir>'); process.exit(1); }
const people = JSON.parse(fs.readFileSync(peopleFile, 'utf8'));
const sizes = JSON.parse(fs.readFileSync(sizesFile, 'utf8'));
const D = JSON.parse(fs.readFileSync(new URL('../../src/config/pendant-defaults.json', import.meta.url), 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

const PT = 72 / 25.4;
const HAIR = 0.072; // pt = 0.001 inch
const MARGIN = 3; // mm around a single piece
const GAP = 4; // mm between pieces on the sheet
const f = (v) => (Math.abs(v) < 5e-7 ? 0 : v).toFixed(6).replace(/\.?0+$/, '');

function bboxOf(polys) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const P of polys) for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
const shift = (segs, dx, dy) => segs.map((s) => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, Array.isArray(v) ? [v[0] + dx, v[1] + dy] : v])));

// ── writers. `pieces`: [{ loops: [segs...], polys: [[pts]...] }] already placed in page mm (y up, origin bottom-left)
function pdfDoc(pages) {
  // pages: [{ w, h, content }] in mm / PDF content string in pt
  const objs = [];
  const add = (s) => { objs.push(s); return objs.length; };
  const catalog = add(null), pagesId = add(null), font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const kids = [];
  for (const p of pages) {
    const stream = add(`<< /Length ${Buffer.byteLength(p.content)} >>\nstream\n${p.content}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f(p.w * PT)} ${f(p.h * PT)}] /Contents ${stream} 0 R /Resources << /Font << /F1 ${font} 0 R >> >> >>`));
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
  const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info << /Producer (Constelier laser-cut export) /Title (Constelier pendant cut outlines, mm) >> >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
function pdfPath(loops) {
  let s = '';
  for (const segs of loops) {
    s += `${f(segs[0].p0[0] * PT)} ${f(segs[0].p0[1] * PT)} m\n`;
    for (const g of segs) s += g.kind === 'L' ? `${f(g.p1[0] * PT)} ${f(g.p1[1] * PT)} l\n`
      : `${f(g.c1[0] * PT)} ${f(g.c1[1] * PT)} ${f(g.c2[0] * PT)} ${f(g.c2[1] * PT)} ${f(g.p1[0] * PT)} ${f(g.p1[1] * PT)} c\n`;
    s += 'h\n';
  }
  return s;
}
const cutContent = (pieces) => `1 0 0 RG ${HAIR} w 1 J 1 j\n${pieces.map((p) => pdfPath(p.loops)).join('')}S\n`;

function svgDoc(pieces, w, h) {
  // SVG is y-down: flip
  const P = (p) => `${f(p[0])},${f(h - p[1])}`;
  const paths = pieces.map((pc) => pc.loops.map((segs) => {
    let d = `M${P(segs[0].p0)}`;
    for (const g of segs) d += g.kind === 'L' ? `L${P(g.p1)}` : `C${P(g.c1)} ${P(g.c2)} ${P(g.p1)}`;
    return `  <path d="${d}Z"/>`;
  }).join('\n')).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Constelier pendant cut outlines. Units: millimetres (1 user unit = 1 mm). True size. -->
<svg xmlns="http://www.w3.org/2000/svg" width="${f(w)}mm" height="${f(h)}mm" viewBox="0 0 ${f(w)} ${f(h)}">
 <g id="CUT" fill="none" stroke="#FF0000" stroke-width="0.0254">
${paths}
 </g>
</svg>
`;
}

function dxfDoc(pieces) {
  const L = [];
  const g = (c, v) => L.push(String(c), String(v));
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, 4);
  g(9, '$MEASUREMENT'); g(70, 1);
  g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, 1);
  g(0, 'LAYER'); g(2, 'CUT'); g(70, 0); g(62, 1); g(6, 'CONTINUOUS');
  g(0, 'ENDTAB'); g(0, 'ENDSEC');
  g(0, 'SECTION'); g(2, 'ENTITIES');
  for (const pc of pieces) for (const pts of pc.polys) {
    g(0, 'POLYLINE'); g(8, 'CUT'); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, 1);
    for (const [x, y] of pts) { g(0, 'VERTEX'); g(8, 'CUT'); g(10, f(x)); g(20, f(y)); g(30, 0); }
    g(0, 'SEQEND'); g(8, 'CUT');
  }
  g(0, 'ENDSEC'); g(0, 'EOF');
  return L.join('\r\n') + '\r\n';
}

// ── build
const report = [];
const placed = [];
for (const [id, diameterMm] of Object.entries(sizes)) {
  const person = people.find((p) => p.id === id);
  if (!person) throw new Error('no birth details for ' + id);
  const S = { diameterMm, rimWidthMm: D.rimWidthMm, barWidthMm: D.barWidthMm, liquidity: D.liquidity, filletRadius: D.filletRadius,
    minArea: D.minArea, minAngle: D.minAngle, aspects: D.aspects, bailEnabled: D.bailEnabled, bailInnerMm: D.bailInnerMm,
    bailBand: D.bailBand, bailGapMm: D.bailGapMm, bailBlend: D.bailBlend };
  const o = buildCutOutline(person, S);
  let loops = o.loops.map(segments);
  const gaps = Math.max(...loops.map(maxGap));
  let polys = loops.map((l) => polyline(l, 0.001));
  const bb = bboxOf(polys);
  // origin at the bottom-left of the piece
  loops = loops.map((l) => shift(l, -bb.x0, -bb.y0));
  polys = polys.map((P) => P.map(([x, y]) => [x - bb.x0, y - bb.y0]));
  const name = `${id}-${String(diameterMm).replace('.', 'p')}mm`;
  const single = { loops: loops.map((l) => shift(l, MARGIN, MARGIN)), polys: polys.map((P) => P.map(([x, y]) => [x + MARGIN, y + MARGIN])) };
  const W = bb.w + 2 * MARGIN, H = bb.h + 2 * MARGIN;
  fs.writeFileSync(path.join(outDir, `${name}.pdf`), pdfDoc([{ w: W, h: H, content: cutContent([single]) }]));
  fs.writeFileSync(path.join(outDir, `${name}.svg`), svgDoc([single], W, H));
  fs.writeFileSync(path.join(outDir, `${name}.dxf`), dxfDoc([{ polys }]));
  const r = {
    id, label: person.label, files: [`${name}.pdf`, `${name}.svg`, `${name}.dxf`],
    diameterMm, widthMm: +bb.w.toFixed(2), heightMm: +bb.h.toFixed(2),
    cutouts: o.voids, bailHoleMm: +o.bail.holeMm.toFixed(3), bailBandMm: +o.bail.bandMm.toFixed(3),
    rimMm: S.rimWidthMm, barMm: S.barWidthMm, narrowestMetalMm: +o.minBarMm.toFixed(3), smallestCutoutMm2: +o.minVoidAreaMm2.toFixed(2),
    cutLengthMm: +polys.reduce((s, P) => s + P.reduce((t, p, i) => t + Math.hypot(P[(i + 1) % P.length][0] - p[0], P[(i + 1) % P.length][1] - p[1]), 0), 0).toFixed(1),
    maxJoinGapMm: +gaps.toExponential(2),
  };
  report.push(r);
  placed.push({ name, label: person.label, diameterMm, bb, loops, polys, r });
  console.log(JSON.stringify(r));
}

// sheet: one row
let x = GAP;
const sheetPieces = [];
const H = Math.max(...placed.map((p) => p.bb.h)) + 2 * GAP;
for (const p of placed) {
  const dy = GAP + (H - 2 * GAP - p.bb.h); // align tops... keep bottoms level instead:
  const oy = GAP;
  sheetPieces.push({ ...p, ox: x, oy, loops2: p.loops.map((l) => shift(l, x, oy)), polys2: p.polys.map((P) => P.map(([a, b]) => [a + x, b + oy])) });
  x += p.bb.w + GAP;
}
const SW = x;
fs.writeFileSync(path.join(outDir, 'all-pendants-sheet.pdf'), pdfDoc([{ w: SW, h: H, content: cutContent(sheetPieces.map((p) => ({ loops: p.loops2 }))) }]));
fs.writeFileSync(path.join(outDir, 'all-pendants-sheet.svg'), svgDoc(sheetPieces.map((p) => ({ loops: p.loops2 })), SW, H));
fs.writeFileSync(path.join(outDir, 'all-pendants-sheet.dxf'), dxfDoc(sheetPieces.map((p) => ({ polys: p.polys2 }))));

// proof: filled shapes, labels, sizes, scale bar. Not for cutting.
{
  const PW = Math.max(SW, 120), PH = H + 34;
  const tx = (s) => s.replace(/[()\\]/g, '\\$&');
  let c = '0.25 0.25 0.25 rg\n';
  for (const p of sheetPieces) c += pdfPath(p.loops2.map((l) => shift(l, 0, 22))) + 'f*\n';
  c += '0 0 0 rg\n';
  for (const p of sheetPieces) {
    const cx = (p.ox + p.bb.w / 2) * PT;
    const line = (txt, y, size) => `BT /F1 ${size} Tf ${f(cx - txt.length * size * 0.25)} ${f(y * PT)} Td (${tx(txt)}) Tj ET\n`;
    c += line(p.label, 17, 7) + line(`${p.diameterMm} mm disc`, 13.5, 5.5) + line(`${p.r.widthMm} x ${p.r.heightMm} mm`, 10.5, 5.5);
  }
  // 10 mm scale bar
  c += `0 0 0 RG 0.5 w ${f(GAP * PT)} ${f(4 * PT)} m ${f((GAP + 10) * PT)} ${f(4 * PT)} l S\n`;
  c += `${f(GAP * PT)} ${f(3 * PT)} m ${f(GAP * PT)} ${f(5 * PT)} l S ${f((GAP + 10) * PT)} ${f(3 * PT)} m ${f((GAP + 10) * PT)} ${f(5 * PT)} l S\n`;
  c += `BT /F1 6 Tf ${f((GAP + 12) * PT)} ${f(3 * PT)} Td (10 mm. Print at 100% to check scale. Proof only, not for cutting.) Tj ET\n`;
  c += `BT /F1 6 Tf ${f(GAP * PT)} ${f((PH - 5) * PT)} Td (Constelier pendants, true size, top view. Bail at top.) Tj ET\n`;
  fs.writeFileSync(path.join(outDir, 'proof.pdf'), pdfDoc([{ w: PW, h: PH, content: c }]));
}
fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify({
  units: 'mm', createdAt: new Date().toISOString(),
  settings: { outline: D.outlineStyle, liquidity: D.liquidity, rimWidthMm: D.rimWidthMm, barWidthMm: D.barWidthMm, bailHoleMm: D.bailInnerMm },
  pendants: report,
}, null, 1));
