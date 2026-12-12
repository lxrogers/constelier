// @ts-nocheck
// Chart engine — extracted from natal-chart.html inline <script>
// Imperative canvas/animation logic, called from React useEffect

import { Horoscope, Origin } from '@/lib/horoscope';
import { cubicBezier, easeInOutCubic, easeOutQuartic } from '@/modules/easing';
import { polygonArea, buildPendantModel } from '@/modules/pendant-geometry';
import { buildPreview, buildOutlineLoops, meshOptionsFor, pendantExtent, OUTLINE_STYLE_IDS, LIQUIDITY } from '@/modules/pendant-build';
import { chordsFromHoroscope } from '@/lib/natal-chords';
import { withDerived, type PendantParams } from '@/config/pendant-params';
import makerjs from 'makerjs';
import { createPerfMeter } from './perf-meter';

const m = makerjs;

// ── Constants ──────────────────────────────────────────────

const SIGNS = [
  { key: 'aries',       glyph: '\u2648', abbr: 'Ari', name: 'Aries',       element: 'fire' },
  { key: 'taurus',      glyph: '\u2649', abbr: 'Tau', name: 'Taurus',      element: 'earth' },
  { key: 'gemini',      glyph: '\u264A', abbr: 'Gem', name: 'Gemini',      element: 'air' },
  { key: 'cancer',      glyph: '\u264B', abbr: 'Can', name: 'Cancer',      element: 'water' },
  { key: 'leo',         glyph: '\u264C', abbr: 'Leo', name: 'Leo',         element: 'fire' },
  { key: 'virgo',       glyph: '\u264D', abbr: 'Vir', name: 'Virgo',       element: 'earth' },
  { key: 'libra',       glyph: '\u264E', abbr: 'Lib', name: 'Libra',       element: 'air' },
  { key: 'scorpio',     glyph: '\u264F', abbr: 'Sco', name: 'Scorpio',     element: 'water' },
  { key: 'sagittarius', glyph: '\u2650', abbr: 'Sag', name: 'Sagittarius', element: 'fire' },
  { key: 'capricorn',   glyph: '\u2651', abbr: 'Cap', name: 'Capricorn',   element: 'earth' },
  { key: 'aquarius',    glyph: '\u2652', abbr: 'Aqu', name: 'Aquarius',    element: 'air' },
  { key: 'pisces',      glyph: '\u2653', abbr: 'Pis', name: 'Pisces',      element: 'water' },
];

const PLANET_KEYS = [
  'sun', 'moon', 'mercury', 'venus', 'mars',
  'jupiter', 'saturn', 'uranus', 'neptune', 'pluto',
];

const PLANET_GLYPHS = {
  sun: '\u2609', moon: '\u263D', mercury: '\u263F', venus: '\u2640',
  mars: '\u2642', jupiter: '\u2643', saturn: '\u2644', uranus: '\u2645',
  neptune: '\u2646', pluto: '\u2647', chiron: '\u26B7', northnode: '\u260A',
  sirius: '\u2605', southnode: '\u260B', lilith: '\u26B8',
};

const PLANET_NAMES = {
  sun: 'Sun', moon: 'Moon', mercury: 'Mercury', venus: 'Venus',
  mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus',
  neptune: 'Neptune', pluto: 'Pluto',
};

const ASPECT_VERBS: Record<string, string> = {
  conjunction: 'conjunct',
  sextile: 'sextile',
  square: 'square',
  trine: 'trine',
  opposition: 'opposite',
};

const ASPECT_STYLES = {
  conjunction: { color: '#2c2c2c', width: 1.2, dash: [],     opacity: 0.5 },
  sextile:     { color: '#2c2c2c', width: 0.8, dash: [4, 4], opacity: 0.5 },
  square:      { color: '#2c2c2c', width: 1.2, dash: [],     opacity: 0.35 },
  trine:       { color: '#2c2c2c', width: 1.2, dash: [],     opacity: 0.5 },
  opposition:  { color: '#2c2c2c', width: 1.5, dash: [],     opacity: 0.35 },
};

const MONTH_ABBR = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export interface ChartEngineOptions {
  params: PendantParams;
  // Prod: the URL may override aspects/outline (shared links, reopened bag
  // designs) and is kept in sync. The lab drives every setting itself.
  urlOverrides?: boolean;
  // Drag to orbit the 3D pendant, scroll to zoom, double-click to reset
  // (lab only). Emits `pendant-camera` on window with the view direction.
  orbit?: boolean;
  // false: leave the page's address alone (the homepage hero).
  syncUrl?: boolean;
  // For baking the chart to image frames (tools/blender): a fixed, larger
  // drawing size for the 2D canvas in pixels, and more steps in the
  // outline's thickening than the live page can afford.
  canvasPx?: number;
  growSteps?: number;
  // The thickening outline's frames, made ahead of time for the chart about
  // to be drawn (a list of frames, each a list of loops of [x, y]), or null to
  // build them live. With them the outline can have many more steps than a
  // device could build while it animates.
  growFrames?: () => number[][][][] | null;
  // The birth to open on, instead of the form's own: the first chart drawn is
  // this one, with nothing drawn or built for another first.
  birth?: { year: number; month: number; day: number; hour: number; minute: number; lat: number; lon: number };
  // Draw the lines in while the planets are still spreading apart, not after
  // (for a page that wants the pendant sooner).
  eagerLines?: boolean;
  // Open with the planets travelling in from another sky, instead of already
  // in place: the first chart drawn is `from`'s, and everything then sweeps
  // to the real birth over `ms`, the wheel making `wheel` extra turns and each
  // planet named in `turns` that many extra circuits of the zodiac.
  sweep?: { from: { year: number; month: number; day: number; hour: number; minute: number; lat: number; lon: number }; ms: number; wheel: number; turns: Record<string, number> };
  // Start the gold this many ms before the lines finish drawing, ahead of
  // the outline's thickening (which otherwise starts it). Only happens if the
  // pendant's 3D build is ready by then.
  pourLead?: number;
}

// What the reading is currently about: these aspect lines (and planets) are
// highlighted, the 3D pendant fades so they show through, and with `zoom`
// the chart eases in toward them.
export interface FocusSpec {
  aspects: { point1Key: string; point2Key: string; aspectKey: string }[];
  planets?: string[];
  zoom?: boolean;
  // 'wide' pulls the camera back so the pendant reads as a small object
  // (the reading's opening). Ignored when `zoom` is set.
  // 'lines' is about the chart itself: the 3D pendant fades almost away and
  // every aspect line is drawn strong (the "how to read a line" section).
  view?: 'wide' | 'lines';
}

export interface ChartEngine {
  destroy(): void;
  setFocus(spec: FocusSpec | null): void;
  // `draft`: a slider is mid-drag, so a quick build is fine; a call with
  // draft false afterwards settles it at full quality.
  setParams(next: Partial<PendantParams>, opts?: { draft?: boolean }): void;
  // Redraw for another birth, as if the form had been changed.
  setBirth(b: { year: number; month: number; day: number; hour: number; minute: number; lat: number; lon: number }): void;
  // The 3D viewer, once it has loaded, and half the width the 2D canvas
  // covers in the pendant's units: for a stage that films the chart itself.
  viewer(): Promise<any>;
  // The frames of the last outline to thicken, for saving (see growFrames above).
  lastGrowFrames(): number[][][][] | null;
  // The thickened 2D outline under the pendant: 'on' keeps it drawn even once
  // the 3D pendant is in, 'off' never draws it, 'auto' is the usual hand-over.
  setOutline(mode: 'auto' | 'on' | 'off'): void;
  chartHalf(): number;
  // Start idle movement, or (null) ease the pendant back flat on the chart.
}

export function initChartEngine(canvas: HTMLCanvasElement, canvas3d: HTMLCanvasElement, options: ChartEngineOptions): ChartEngine {
  const urlOverrides = options.urlOverrides !== false;
  let P: PendantParams = { ...options.params, aspects: [...options.params.aspects] };

  // ── URL Params ────────────────────────────────────────────────

  const urlParams = new URLSearchParams(window.location.search);
  const perf = createPerfMeter(urlParams);   // ?perf=1 (see perf-meter.ts)

  // ── Enabled aspects ─────────────────────────────────────────

  const urlAspects = urlOverrides ? urlParams.get('a') : null;
  let enabledAspects = new Set<string>(
    urlAspects ? urlAspects.split(',').filter(a => ASPECT_STYLES[a]) : P.aspects
  );

  function onAspectsChanged() {
    // Cancel any in-progress animations
    if (aspectAnimId) { cancelAnimationFrame(aspectAnimId); aspectAnimId = null; }
    if (expansionAnimId) { cancelAnimationFrame(expansionAnimId); expansionAnimId = null; }
    if (pendantFadeId) { cancelAnimationFrame(pendantFadeId); pendantFadeId = null; }
    stopGrowIn();
    stopGrowth();
    // Fade out old pendant + crossfade 3D back to ring
    pendantAlpha = 0;
    pendantModelData = null;
    pouredKey = null;
    aspectAnimLines = [];
    aspectAnimDone = false;
    if (pendantViewer && shown3d) {
      drainPendant();
    }
    if (displayState) drawChartState(displayState);
    prebuildGrowIn(displayState);
    startAspectAnim();
    syncURL();
  }

  // ── Canvas Setup ───────────────────────────────────────────

  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const SIZE = 700;
  // Drawing is always in SIZE units; the backing store only needs enough
  // pixels for the size the canvas is shown at (plus the reading zoom).
  // The chart is redrawn every frame while it animates, so this matters:
  // phones report 3x, and 2x with the zoom's headroom is still more than a
  // device pixel each until the reading zooms in, for under half the pixels.
  const MAX_ZOOM = 1.9;
  const MAX_DENSITY = 2;
  let canvasRes = 0;
  function sizeCanvas() {
    const shown = canvas.clientWidth || SIZE;
    const density = Math.min(dpr, MAX_DENSITY);
    const res = options.canvasPx || Math.min(SIZE * density, Math.ceil((shown * density * MAX_ZOOM) / 50) * 50);
    if (res === canvasRes) return false;
    canvasRes = res;
    canvas.width = res;
    canvas.height = res;
    ctx.setTransform(res / SIZE, 0, 0, res / SIZE, 0, 0);
    return true;
  }
  sizeCanvas();
  const canvasResize = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => { if (sizeCanvas() && displayState) drawChartState(displayState); })
    : null;
  canvasResize?.observe(canvas);

  const CX = SIZE / 2;
  const CY = SIZE / 2;
  const OUTER_R = 310;
  const ZODIAC_INNER_R = 265;
  const ASPECT_R = 265;
  const PLANET_R = (OUTER_R + ASPECT_R) / 2;
  const PLANET_INNER_R = 205;
  const INNER_R = 145;
  // Model units that fit inside the aspect ring (ASPECT_R - 10 px). Chosen so
  // the default rim (r 100 + ~12 border) sits just inside the zodiac ring;
  // the 2D outline, aspect lines and 3D camera all scale from it.
  const FIT_R = 114;
  const PENDANT_R = 100 * (ASPECT_R - 10) / FIT_R;

  // ── State ──────────────────────────────────────────────────

  let selectedLat = urlParams.has('lat') ? parseFloat(urlParams.get('lat')!) : 40.6782;
  let selectedLon = urlParams.has('lon') ? parseFloat(urlParams.get('lon')!) : -73.9442;
  let chartOpacity = 0.85;
  let filletRadius = P.filletRadius;
  let borderThickness = P.borderThickness;
  let lineThickness = P.lineThickness;
  let scale3d = 1.0;

  let displayState = null;
  let fromState = null;
  let targetState = null;
  let animStartTime = null;
  let animFrameId = null;
  const ANIM_DURATION = 600;

  let spreadT = 1;
  let spreadAnimId = null;
  let spreadAnimStart = null;
  const SPREAD_DURATION = 350;

  let aspectAnimId = null;
  let aspectAnimStart = null;
  let aspectAnimLines = [];
  let aspectAnimDone = false;
  let showPendantRing = false;
  // The steps of the 2D drawing fade in rather than appearing at once: the
  // bare rim when the lines begin, then the outline and its moving dots.
  const STEP_FADE_MS = 450;
  let ringShownAt = 0;       // when the bare rim last appeared
  let outlineShownAt = 0;    // when the growing outline's first frame appeared
  const fadeIn = (since) => { const x = Math.min(1, Math.max(0, (performance.now() - since) / STEP_FADE_MS)); return x * x * (3 - 2 * x); };
  const ASPECT_LINE_DURATION = 400;
  const ASPECT_STAGGER_INITIAL = 70;
  const ASPECT_STAGGER_MIN = 18;

  let hoveredAspect = null;
  let drawnAspects = [];
  const HOVER_THRESHOLD = 6;

  // Reading focus (see FocusSpec). Pairs are stored both ways round.
  let focus: { pairs: Set<string>; planets: Set<string>; zoom: boolean; wide: boolean; lines: boolean } | null = null;
  let shown3d = false; // the 3D pendant has faded in at least once
  const pairKey = (a: string, b: string) => a + '|' + b;
  const isFocusedPair = (a: string, b: string) => !!focus && focus.pairs.has(pairKey(a, b));

  // DOM tooltip — renders above both 2D and 3D canvases
  const tooltip = document.createElement('div');
  tooltip.id = 'aspect-tooltip';
  tooltip.style.cssText = 'position:absolute;pointer-events:none;z-index:300;' +
    'background:rgba(58,54,48,0.9);color:#f5f0e6;font:12px Graphik Web,system-ui,sans-serif;' +
    'padding:5px 8px;border-radius:4px;white-space:nowrap;display:none;';
  canvas.parentElement!.appendChild(tooltip);

  // SVG overlay for hovered aspect line — renders above 3D canvas
  const hoverSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  hoverSvg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;' +
    'pointer-events:none;z-index:1;display:none;';
  const hoverLine = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  hoverLine.setAttribute('stroke', 'none');
  hoverLine.setAttribute('stroke-width', '0');
  hoverLine.setAttribute('stroke-linecap', 'round');
  hoverSvg.appendChild(hoverLine);
  canvas.parentElement!.appendChild(hoverSvg);

  // Thin foreground line on top of 3D model
  const hoverSvgFg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  hoverSvgFg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;' +
    'pointer-events:none;z-index:3;display:none;';
  const hoverLineFg = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  hoverLineFg.setAttribute('stroke', 'rgba(44,42,38,0.75)');
  hoverLineFg.setAttribute('stroke-width', '1.5');
  hoverLineFg.setAttribute('stroke-linecap', 'round');
  hoverSvgFg.appendChild(hoverLineFg);
  canvas.parentElement!.appendChild(hoverSvgFg);

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function focusedSegments() {
    if (!focus || !aspectAnimDone) return [];
    return drawnAspects.filter(a => isFocusedPair(a.point1Key, a.point2Key));
  }

  // While a reading line is in focus the 3D pendant fades way back, so the
  // line, its planets and the 2D outline growing in all read through it.
  const FOCUS_3D_OPACITY = 0.18;
  const LINES_3D_OPACITY = 0.1;
  function apply3DFade(seconds = 0.15) {
    if (!shown3d) return;
    const dim = growth?.hide3d || (focus?.zoom && focusedSegments().length > 0);
    chart3dCanvas.style.transition = `opacity ${seconds}s ease`;
    chart3dCanvas.style.opacity = focus?.lines ? String(LINES_3D_OPACITY) : dim ? String(FOCUS_3D_OPACITY) : '1';
  }

  // The focused line(s), drawn above the 3D model: draws in, then flashes.
  const focusSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  focusSvg.setAttribute('viewBox', `0 0 ${SIZE} ${SIZE}`);
  focusSvg.classList.add('focus-overlay');
  focusSvg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;' +
    'pointer-events:none;z-index:3;overflow:visible;';
  canvas.parentElement!.appendChild(focusSvg);
  let focusSvgKey = '';

  function updateFocusOverlay() {
    const segs = focus?.zoom ? focusedSegments() : [];
    const key = segs.map(a => `${pairKey(a.point1Key, a.point2Key)}@${a.x1.toFixed(0)},${a.y1.toFixed(0)}`).join(',');
    if (key === focusSvgKey) return;
    focusSvgKey = key;
    focusSvg.replaceChildren();
    for (const a of segs) {
      const len = Math.hypot(a.x2 - a.x1, a.y2 - a.y1);
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('class', 'focus-line');
      g.style.setProperty('--len', len.toFixed(1));
      const mk = (tag: string, attrs: Record<string, string | number>) => {
        const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const k in attrs) el.setAttribute(k, String(attrs[k]));
        g.appendChild(el);
        return el;
      };
      mk('line', { class: 'focus-line-glow', x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 });
      mk('line', { class: 'focus-line-core', x1: a.x1, y1: a.y1, x2: a.x2, y2: a.y2 });
      mk('circle', { class: 'focus-line-end', cx: a.x1, cy: a.y1, r: 5 });
      mk('circle', { class: 'focus-line-end', cx: a.x2, cy: a.y2, r: 5 });
      focusSvg.appendChild(g);
    }
  }

  // Ease the whole chart (2D + 3D together) toward the focused lines.
  function applyZoom() {
    const wrapper = canvas.parentElement!;
    wrapper.style.transition = 'transform 1.4s cubic-bezier(.22,.7,.2,1)';
    const segs = focus?.zoom ? focusedSegments() : [];
    if (!segs.length) {
      // The opening of the reading sits back so the pendant reads as small.
      const s = focus?.wide && !focus.zoom ? 0.74 : 1;
      wrapper.style.transform = `scale(${s}) translate(0%, 0%)`;
      wrapper.style.setProperty('--zoom', String(s));
      delete wrapper.dataset.zoomed;
      return;
    }
    // Lets the page soften whatever the zoomed chart slides under.
    wrapper.dataset.zoomed = '';
    const xs = segs.flatMap(a => [a.x1, a.x2]);
    const ys = segs.flatMap(a => [a.y1, a.y2]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const extent = Math.max(maxX - minX, maxY - minY, 1);
    // Long lines (oppositions) still come in a little; short ones up to 1.85x.
    // Phones zoom less so the planets and their signs stay on screen.
    const narrow = window.innerWidth <= 768;
    const s = Math.max(narrow ? 1.2 : 1.3, Math.min(narrow ? 1.55 : 1.85, (PENDANT_R * 1.9) / extent));
    // Pull most of the way toward the lines, keeping the planets in view.
    const pull = 0.9;
    const tx = (CX - (minX + maxX) / 2) / SIZE * 100 * pull;
    const ty = (CY - (minY + maxY) / 2) / SIZE * 100 * pull;
    wrapper.style.transform = `scale(${s.toFixed(3)}) translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%)`;
    wrapper.style.setProperty('--zoom', s.toFixed(3));
  }

  function refreshFocus() {
    if (displayState) drawChartState(displayState);
    applyZoom();
    updateFocusOverlay();
    apply3DFade(0.6);
    // One line being read: replay it drawing in and thickening.
    const segs = focus?.zoom ? focusedSegments() : [];
    if (segs.length === 1) {
      const key = pairKey(segs[0].point1Key, segs[0].point2Key);
      if (growth?.key !== key) startGrowth(segs[0].point1Key, segs[0].point2Key);
    } else {
      stopGrowth();
    }
  }

  function setFocus(spec: FocusSpec | null) {
    if (!spec || (!spec.aspects.length && !spec.planets?.length && !spec.view)) {
      focus = null;
    } else {
      const pairs = new Set<string>();
      const planets = new Set<string>(spec.planets || []);
      for (const a of spec.aspects) {
        pairs.add(pairKey(a.point1Key, a.point2Key));
        pairs.add(pairKey(a.point2Key, a.point1Key));
        planets.add(a.point1Key);
        planets.add(a.point2Key);
      }
      focus = { pairs, planets, zoom: !!spec.zoom, wide: spec.view === 'wide', lines: spec.view === 'lines' };
    }
    refreshFocus();
  }

  function updateHoverOverlays() {
    if (hoveredAspect && aspectAnimDone) {
      const ha = hoveredAspect;
      const name1 = PLANET_NAMES[ha.point1Key] || ha.point1Key;
      const name2 = PLANET_NAMES[ha.point2Key] || ha.point2Key;
      const verb = ASPECT_VERBS[ha.aspectKey] || ha.aspectKey;
      tooltip.textContent = `${name1} ${verb} ${name2}`;
      // Layout size, not the on-screen rect: the overlay sits inside the same
      // (possibly scaled) frame as the canvas.
      const scale = canvas.offsetWidth / SIZE;
      const cx = (SIZE / 2) * scale;
      const cy = (SIZE / 2) * scale;
      tooltip.style.display = '';
      tooltip.style.left = cx + 'px';
      tooltip.style.top = cy + 'px';
      tooltip.style.transform = 'translate(-50%, -50%)';
      const canvasLeft = canvas.offsetLeft;
      const canvasTop = canvas.offsetTop;
      hoverLine.setAttribute('x1', String(canvasLeft + ha.x1 * scale));
      hoverLine.setAttribute('y1', String(canvasTop + ha.y1 * scale));
      hoverLine.setAttribute('x2', String(canvasLeft + ha.x2 * scale));
      hoverLine.setAttribute('y2', String(canvasTop + ha.y2 * scale));
      hoverSvg.style.display = '';
      hoverLineFg.setAttribute('x1', String(canvasLeft + ha.x1 * scale));
      hoverLineFg.setAttribute('y1', String(canvasTop + ha.y1 * scale));
      hoverLineFg.setAttribute('x2', String(canvasLeft + ha.x2 * scale));
      hoverLineFg.setAttribute('y2', String(canvasTop + ha.y2 * scale));
      hoverSvgFg.style.display = '';
    } else {
      tooltip.style.display = 'none';
      hoverSvg.style.display = 'none';
      hoverSvgFg.style.display = 'none';
    }
  }

  function setHoveredAspect(next) {
    const prev = hoveredAspect;
    hoveredAspect = next;
    const changed = (prev?.point1Key !== hoveredAspect?.point1Key ||
                     prev?.point2Key !== hoveredAspect?.point2Key);
    if (changed && displayState) drawChartState(displayState);
    if (changed) {
      apply3DFade(0.15);
      canvas.dispatchEvent(new CustomEvent('hover-changed', {
        detail: hoveredAspect ? {
          point1Key: hoveredAspect.point1Key,
          point2Key: hoveredAspect.point2Key,
          aspectKey: hoveredAspect.aspectKey,
          // Chord ends in 0..1 of the chart, for pages that frame the view.
          x1: hoveredAspect.x1 / SIZE, y1: hoveredAspect.y1 / SIZE,
          x2: hoveredAspect.x2 / SIZE, y2: hoveredAspect.y2 / SIZE,
        } : null,
      }));
    }
    updateHoverOverlays();
  }

  const onMouseMove = (e) => {
    if (!aspectAnimDone || !drawnAspects.length) {
      if (hoveredAspect) { setHoveredAspect(null); canvas.style.cursor = ''; }
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (SIZE / rect.width);
    const my = (e.clientY - rect.top) * (SIZE / rect.height);

    let closest = null, closestDist = Infinity;
    for (const a of drawnAspects) {
      const d = distToSegment(mx, my, a.x1, a.y1, a.x2, a.y2);
      if (d < closestDist) { closestDist = d; closest = a; }
    }

    if (closest && closestDist < HOVER_THRESHOLD) {
      setHoveredAspect({ ...closest, tooltipX: mx, tooltipY: my });
      canvas.style.cursor = 'pointer';
    } else {
      setHoveredAspect(null);
      canvas.style.cursor = '';
    }
  };
  canvas.addEventListener('mousemove', onMouseMove);

  // Listen for programmatic hover from React aspect list
  const onAspectHover = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (!detail) {
      setHoveredAspect(null);
      return;
    }
    // Find the matching drawn aspect
    const match = drawnAspects.find(a =>
      a.point1Key === detail.point1Key && a.point2Key === detail.point2Key &&
      a.aspectKey === detail.aspectKey
    );
    if (match) {
      setHoveredAspect({ ...match });
    }
  };
  canvas.addEventListener('aspect-hover', onAspectHover);

  const onMouseLeave = () => {
    setHoveredAspect(null);
    canvas.style.cursor = '';
  };
  canvas.addEventListener('mouseleave', onMouseLeave);

  // ── Coordinate Helpers ─────────────────────────────────────

  function eclToAngle(eclDeg, ascDeg) {
    return (180 - eclDeg + ascDeg) * Math.PI / 180;
  }

  function eclToXY(eclDeg, radius, ascDeg) {
    const a = eclToAngle(eclDeg, ascDeg);
    return { x: CX + radius * Math.cos(a), y: CY + radius * Math.sin(a) };
  }

  function normDeg(d) { return ((d % 360) + 360) % 360; }

  function lerpAngle(from, to, t) {
    let diff = to - from;
    while (diff > 180) diff -= 360;
    while (diff < -180) diff += 360;
    return normDeg(from + diff * t);
  }

  // ── Geocoding ──────────────────────────────────────────────

  let searchTimeout = null;
  const locationInput = document.getElementById('location') as HTMLInputElement;
  const dropdown = document.getElementById('location-dropdown');
  const locationInfo = document.getElementById('location-info');

  const onLocationInput = () => {
    clearTimeout(searchTimeout);
    const q = locationInput.value.trim();
    if (q.length < 2) { dropdown.classList.remove('open'); return; }
    searchTimeout = setTimeout(() => searchLocation(q), 300);
  };
  locationInput.addEventListener('input', onLocationInput);

  const onLocationBlur = () => {
    setTimeout(() => dropdown.classList.remove('open'), 200);
  };
  locationInput.addEventListener('blur', onLocationBlur);

  async function searchLocation(query) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5`;
      const res = await fetch(url, { headers: { 'Accept': 'application/json' } });
      const data = await res.json();
      dropdown.innerHTML = '';
      if (!data.length) {
        dropdown.innerHTML = '<div class="dropdown-item" style="color:#8899aa">No results</div>';
        dropdown.classList.add('open');
        return;
      }
      for (const item of data) {
        const div = document.createElement('div');
        div.className = 'dropdown-item';
        div.textContent = item.display_name;
        div.addEventListener('mousedown', (e) => {
          e.preventDefault();
          selectedLat = parseFloat(item.lat);
          selectedLon = parseFloat(item.lon);
          const name = item.display_name.split(',').slice(0, 2).join(',');
          locationInput.value = name;
          locationInfo.textContent = `${selectedLat.toFixed(4)}°, ${selectedLon.toFixed(4)}°`;
          dropdown.classList.remove('open');
          // Close the phone keyboard so the pendant redrawing is in view.
          locationInput.blur();
          generateChart();
          syncURL();
        });
        dropdown.appendChild(div);
      }
      dropdown.classList.add('open');
    } catch (err) {
      console.error('Geocoding error:', err);
    }
  }

  // ── Chart State Extraction ─────────────────────────────────

  function extractState(h) {
    const ascDeg = getAscendantDeg(h);
    const mcDeg = getMidheavenDeg(h);
    const planets = getBodyPositions(h);
    const cusps = getHouseCusps(h);
    return { ascDeg, mcDeg, planets, cusps, horoscope: h };
  }

  // `sweep` (options.sweep) adds whole turns on the way: the wheel's, which
  // the houses turn with, and each planet's own circuits of the zodiac.
  function lerpState(from, to, t, sweep = null) {
    const wheel = sweep ? 360 * sweep.wheel * t : 0;
    return {
      ascDeg: normDeg(lerpAngle(from.ascDeg, to.ascDeg, t) + wheel),
      mcDeg: (from.mcDeg != null && to.mcDeg != null)
        ? normDeg(lerpAngle(from.mcDeg, to.mcDeg, t) + wheel) : to.mcDeg,
      planets: to.planets.map(tp => {
        const fp = from.planets.find(p => p.key === tp.key);
        if (!fp) return tp;
        return { ...tp, deg: normDeg(lerpAngle(fp.deg, tp.deg, t) + (sweep ? 360 * (sweep.turns[tp.key] || 0) * t : 0)) };
      }),
      cusps: to.cusps.map((tc, i) => {
        const fc = from.cusps[i];
        if (!fc) return tc;
        return { ...tc, deg: normDeg(lerpAngle(fc.deg, tc.deg, t) + wheel) };
      }),
      horoscope: to.horoscope,
    };
  }

  // ── Chart Generation & Animation ───────────────────────────

  const errorEl = document.getElementById('error');

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.style.display = 'block';
    setTimeout(() => { errorEl.style.display = 'none'; }, 5000);
  }

  function horoscopeOf(b) {
    return new Horoscope({
      origin: new Origin({ year: b.year, month: b.month - 1, date: b.day, hour: b.hour, minute: b.minute, latitude: b.lat, longitude: b.lon }),
      houseSystem: 'placidus',
      zodiac: 'tropical',
      aspectPoints: ['all'],
      aspectTypes: ['major'],
      language: 'en',
    });
  }

  // The very first chart is travelling in from another sky (options.sweep).
  let sweeping = false;

  function generateChart() {
    errorEl.style.display = 'none';
    if (selectedLat === null) return;

    const year = parseInt((document.getElementById('birth-year') as HTMLSelectElement).value);
    const month = parseInt((document.getElementById('birth-month') as HTMLSelectElement).value);
    const date = parseInt((document.getElementById('birth-day') as HTMLSelectElement).value);
    const hour = parseInt((document.getElementById('birth-hour') as HTMLSelectElement).value);
    const minute = parseInt((document.getElementById('birth-minute') as HTMLSelectElement).value);

    let horoscope;
    try {
      horoscope = horoscopeOf({ year, month, day: date, hour, minute, lat: selectedLat, lon: selectedLon });
    } catch (err) {
      console.error('Horoscope error:', err);
      return showError('Error calculating chart. Check inputs.');
    }

    const newState = extractState(horoscope);
    animateTo(newState);
  }

  function animateTo(newState) {
    if (spreadAnimId) { cancelAnimationFrame(spreadAnimId); spreadAnimId = null; }
    if (aspectAnimId) { cancelAnimationFrame(aspectAnimId); aspectAnimId = null; }
    if (pendantFadeId) { cancelAnimationFrame(pendantFadeId); pendantFadeId = null; }
    if (expansionAnimId) { cancelAnimationFrame(expansionAnimId); expansionAnimId = null; }
    stopGrowIn();
    stopGrowth();
    if (pendantViewer && shown3d) {
      drainPendant();
    }
    spreadT = 0;
    aspectAnimLines = [];
    aspectAnimDone = false;
    pendantAlpha = 0;
    _3dModelReady = false;
    pendantModelData = null;
    pouredKey = null;
    prebuildGrowIn(newState);

    if (!displayState) {
      if (!options.sweep) {
        displayState = newState;
        drawChartState(displayState);
        startStage2();
        return;
      }
      // Open on the other sky's chart, its planets and wheel only, and travel in from it.
      displayState = { ...extractState(horoscopeOf(options.sweep.from)), horoscope: newState.horoscope };
      sweeping = true;
      drawChartState(displayState);
    }

    if (animFrameId) cancelAnimationFrame(animFrameId);

    fromState = { ...displayState };
    targetState = newState;
    animStartTime = null;
    animFrameId = requestAnimationFrame(animStep);
  }

  function animStep(timestamp) {
    if (!animStartTime) animStartTime = timestamp;
    const elapsed = timestamp - animStartTime;
    const t = Math.min(elapsed / (sweeping ? options.sweep.ms : ANIM_DURATION), 1);
    const eased = easeInOutCubic(t);

    displayState = lerpState(fromState, targetState, eased, sweeping ? options.sweep : null);
    displayState.horoscope = targetState.horoscope;
    drawChartState(displayState);

    if (t < 1) {
      animFrameId = requestAnimationFrame(animStep);
    } else {
      displayState = targetState;
      fromState = null;
      targetState = null;
      animFrameId = null;
      sweeping = false;
      startStage2();
    }
  }

  // ── Stage 2: Spread then Aspect Fade ────────────────────────

  function startStage2() {
    spreadT = 0;
    spreadAnimStart = null;
    spreadAnimId = requestAnimationFrame(spreadStep);
    if (options.eagerLines) startAspectAnim();
  }

  function spreadStep(timestamp) {
    if (!spreadAnimStart) spreadAnimStart = timestamp;
    const elapsed = timestamp - spreadAnimStart;
    spreadT = Math.min(elapsed / SPREAD_DURATION, 1);
    spreadT = easeInOutCubic(spreadT);
    drawChartState(displayState);
    if (spreadT < 1) {
      spreadAnimId = requestAnimationFrame(spreadStep);
    } else {
      spreadAnimId = null;
      if (!options.eagerLines) startAspectAnim();
    }
  }

  function startAspectAnim() {
    if (aspectAnimId) cancelAnimationFrame(aspectAnimId);
    aspectAnimDone = false;
    aspectAnimStart = null;
    if (!showPendantRing) ringShownAt = performance.now();
    showPendantRing = true;

    aspectAnimLines = [];
    if (!displayState?.horoscope) { aspectAnimDone = true; showPendantRing = false; renderPendantOnCanvas(); return; }

    const h = displayState.horoscope;
    const ascDeg = displayState.ascDeg;
    const degMap = {};
    for (const p of displayState.planets) degMap[p.key] = p.deg;

    let aspects = [];
    try {
      if (h.Aspects?.all) aspects = h.Aspects.all;
      else if (Array.isArray(h?.Aspects)) aspects = h.Aspects;
    } catch {}

    const collected = [];
    for (const asp of aspects) {
      const key = asp.aspectKey || asp.key || '';
      const style = ASPECT_STYLES[key];
      if (!style) continue;
      const d1 = degMap[asp.point1Key];
      const d2 = degMap[asp.point2Key];
      if (d1 === undefined || d2 === undefined) continue;
      collected.push({ d1, d2, style, aspectKey: key, point1Key: asp.point1Key, point2Key: asp.point2Key, enabled: enabledAspects.has(key) });
    }

    applyZoom();

    // Dispatch the chart and its aspects to the React UI
    canvas.dispatchEvent(new CustomEvent('chart-updated', {
      detail: {
        ascDeg,
        birthYear: h.origin?.year,
        planets: displayState.planets.map(p => ({ key: p.key, deg: p.deg })),
      },
    }));
    canvas.dispatchEvent(new CustomEvent('aspects-updated', {
      detail: collected.map(a => ({
        aspectKey: a.aspectKey,
        point1Key: a.point1Key,
        point2Key: a.point2Key,
        enabled: a.enabled,
        deg1: a.d1,
        deg2: a.d2,
      })),
    }));

    let cumDelay = 0;
    const n = collected.length;
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0;
      const stagger = ASPECT_STAGGER_INITIAL + (ASPECT_STAGGER_MIN - ASPECT_STAGGER_INITIAL) * t;
      aspectAnimLines.push({
        ...collected[i],
        delay: cumDelay,
        duration: ASPECT_LINE_DURATION,
      });
      cumDelay += stagger;
    }

    if (aspectAnimLines.length === 0) {
      aspectAnimDone = true;
      showPendantRing = false;
      renderPendantOnCanvas();
      return;
    }

    aspectAnimId = requestAnimationFrame(aspectAnimStep);
  }

  function aspectAnimStep(timestamp) {
    if (!aspectAnimStart) aspectAnimStart = timestamp;
    const elapsed = timestamp - aspectAnimStart;

    const lastLine = aspectAnimLines[aspectAnimLines.length - 1];
    const totalDuration = lastLine.delay + lastLine.duration;
    const allDone = elapsed >= totalDuration;

    drawChartState(displayState);
    if (options.pourLead && elapsed >= totalDuration - options.pourLead) pourAhead();

    if (!allDone) {
      aspectAnimId = requestAnimationFrame(aspectAnimStep);
    } else {
      aspectAnimId = null;
      aspectAnimDone = true;
      drawChartState(displayState);
      renderPendantOnCanvas();
      refreshFocus();
    }
  }

  // ── Input Setup & Listeners ─────────────────────────────────

  function daysInMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function updateDayMax() {
    const year = parseInt((document.getElementById('birth-year') as HTMLSelectElement).value);
    const month = parseInt((document.getElementById('birth-month') as HTMLSelectElement).value);
    const max = daysInMonth(year, month);
    const daySel = document.getElementById('birth-day') as HTMLSelectElement;
    const cur = parseInt(daySel.value);
    daySel.innerHTML = '';
    for (let d = 1; d <= max; d++) {
      const opt = document.createElement('option');
      opt.value = String(d);
      opt.textContent = String(d);
      daySel.appendChild(opt);
    }
    daySel.value = String(cur > max ? max : cur);
  }

  // Populate month dropdown
  {
    const monthSel = document.getElementById('birth-month') as HTMLSelectElement;
    for (let m = 1; m <= 12; m++) {
      const opt = document.createElement('option');
      opt.value = String(m);
      opt.textContent = MONTH_ABBR[m - 1];
      monthSel.appendChild(opt);
    }
    monthSel.value = '1';
  }

  // Populate year dropdown
  {
    const yearSel = document.getElementById('birth-year') as HTMLSelectElement;
    for (let y = 2026; y >= 1925; y--) {
      const opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = String(y);
      yearSel.appendChild(opt);
    }
    yearSel.value = '2000';
  }

  // Populate day dropdown (initial)
  {
    const daySel = document.getElementById('birth-day') as HTMLSelectElement;
    for (let d = 1; d <= 31; d++) {
      const opt = document.createElement('option');
      opt.value = String(d);
      opt.textContent = String(d);
      daySel.appendChild(opt);
    }
    daySel.value = '1';
  }

  // Populate hour dropdown
  {
    const hourSel = document.getElementById('birth-hour') as HTMLSelectElement;
    for (let h = 0; h < 24; h++) {
      const opt = document.createElement('option');
      opt.value = String(h);
      const display = h === 0 ? '12 AM' : h < 12 ? h + ' AM' : h === 12 ? '12 PM' : (h - 12) + ' PM';
      opt.textContent = display;
      hourSel.appendChild(opt);
    }
    hourSel.value = '12';
  }

  // Populate minute dropdown
  {
    const minSel = document.getElementById('birth-minute') as HTMLSelectElement;
    for (let mi = 0; mi < 60; mi++) {
      const opt = document.createElement('option');
      opt.value = String(mi);
      opt.textContent = String(mi).padStart(2, '0');
      minSel.appendChild(opt);
    }
    minSel.value = '0';
  }

  // ── Apply URL params to form elements ─────────────────────────
  {
    if (urlParams.has('y')) {
      (document.getElementById('birth-year') as HTMLSelectElement).value = urlParams.get('y')!;
    }
    if (urlParams.has('m')) {
      (document.getElementById('birth-month') as HTMLSelectElement).value = urlParams.get('m')!;
    }
    if (urlParams.has('d')) {
      (document.getElementById('birth-day') as HTMLSelectElement).value = urlParams.get('d')!;
    }
    if (urlParams.has('h')) {
      (document.getElementById('birth-hour') as HTMLSelectElement).value = urlParams.get('h')!;
    }
    if (urlParams.has('mi')) {
      (document.getElementById('birth-minute') as HTMLSelectElement).value = urlParams.get('mi')!;
    }
    if (urlParams.has('loc')) {
      (document.getElementById('location') as HTMLInputElement).value = urlParams.get('loc')!;
    }
    if (urlParams.has('lat') && urlParams.has('lon')) {
      document.getElementById('location-info')!.textContent = `${selectedLat.toFixed(4)}°, ${selectedLon.toFixed(4)}°`;
    }
    updateDayMax();
  }

  // ── URL Sync ──────────────────────────────────────────────────

  function syncURL() {
    if (options.syncUrl === false) return;
    const p = new URLSearchParams();
    // Keep page-level params (theme, where they came from, dev tools).
    const cur = new URLSearchParams(window.location.search);
    for (const k of ['theme', 'from', 'dev', 'capture']) { const v = cur.get(k); if (v !== null) p.set(k, v); }
    p.set('y', (document.getElementById('birth-year') as HTMLSelectElement).value);
    p.set('m', (document.getElementById('birth-month') as HTMLSelectElement).value);
    p.set('d', (document.getElementById('birth-day') as HTMLSelectElement).value);
    p.set('h', (document.getElementById('birth-hour') as HTMLSelectElement).value);
    p.set('mi', (document.getElementById('birth-minute') as HTMLSelectElement).value);
    p.set('lat', String(selectedLat));
    p.set('lon', String(selectedLon));
    p.set('loc', (document.getElementById('location') as HTMLInputElement).value);
    if (urlOverrides) {
      const aspects = [...enabledAspects].sort().join(',');
      p.set('a', aspects);
      if (outlineStyle !== options.params.outlineStyle) p.set('outline', outlineStyle);
      if (outlineStyle === 'liquid' && liquidity !== options.params.liquidity) p.set('liq', String(liquidity));
    }
    history.replaceState(null, '', '?' + p.toString());
  }

  const listeners: Array<[Element, string, EventListener]> = [];
  function addListener(id: string, event: string, handler: EventListener) {
    const el = document.getElementById(id);
    if (el) { el.addEventListener(event, handler); listeners.push([el, event, handler]); }
  }

  addListener('birth-year', 'change', () => {
    updateDayMax();
    generateChart();
    syncURL();
  });
  addListener('birth-month', 'change', () => {
    updateDayMax();
    generateChart();
    syncURL();
  });
  addListener('birth-day', 'change', () => {
    generateChart();
    syncURL();
  });
  addListener('birth-hour', 'change', () => { generateChart(); syncURL(); });
  addListener('birth-minute', 'change', () => { generateChart(); syncURL(); });
  addListener('chart-opacity', 'input', () => {
    const v = parseInt((document.getElementById('chart-opacity') as HTMLInputElement).value);
    document.getElementById('chart-opacity-val').textContent = v + '%';
    chartOpacity = v / 100;
    if (displayState) drawChartState(displayState);
  });
  function applyHdri() {
    if (!pendantViewer) return;
    pendantViewer.traced.setEnvRotation(P.hdriRx, P.hdriRy);
    pendantViewer.renderOnce();
  }

  // ── FPS Counter ───────────────────────────────────────────

  let _fpsFrames = 0;
  let _fpsLastTime = performance.now();
  let _fpsDisplay = 0;

  function _updateFps() {
    _fpsFrames++;
    const now = performance.now();
    if (now - _fpsLastTime >= 1000) {
      _fpsDisplay = _fpsFrames;
      _fpsFrames = 0;
      _fpsLastTime = now;
    }
  }

  function _drawFps() {
    ctx.save();
    ctx.font = '11px monospace';
    ctx.fillStyle = '#888';
    ctx.textAlign = 'right';
    ctx.fillText(_fpsDisplay + ' fps', SIZE - 8, 16);
    ctx.restore();
  }

  // ── Drawing from State ─────────────────────────────────────

  // ── Theme ──────────────────────────────────────────────────
  // Colors come from CSS custom properties on the chart wrapper, so a page
  // can restyle the chart (night, paper, mono) without touching the engine.
  // Fallbacks are the original paper palette.
  const THEME_DEFAULTS = {
    paper: '#f5f0e6', ring: '#665e54', ringInner: '#766e63', label: '#4f4840',
    tick: '#514a42', glyph: '#2c2c2c', glyphHi: '#000000', aspect: '#2c2c2c',
    aspectHi: '#2c2c2c', angle: '#5a524a', angle2: '#7a7268', angleText: '#3a3630',
    outline: '#5a524a', dot: '#c9a227', hover: 'rgba(0,0,0,0.4)', hoverFg: 'rgba(255,255,255,0.8)',
    hoverWidth: '30', dim: '0.3',
  };
  const THEME_VARS = {
    paper: '--chart-paper', ring: '--chart-ring', ringInner: '--chart-ring-inner', label: '--chart-label',
    tick: '--chart-tick', glyph: '--chart-glyph', glyphHi: '--chart-glyph-hi', aspect: '--chart-aspect',
    aspectHi: '--chart-aspect-hi', angle: '--chart-angle', angle2: '--chart-angle-2', angleText: '--chart-angle-text',
    outline: '--chart-outline', dot: '--chart-dot', hover: '--chart-hover', hoverFg: '--chart-hover-fg',
    hoverWidth: '--chart-hover-width', dim: '--chart-dim',
  };
  let T = { ...THEME_DEFAULTS };
  function readTheme() {
    const cs = getComputedStyle(canvas.parentElement || canvas);
    const next = { ...THEME_DEFAULTS };
    for (const [k, v] of Object.entries(THEME_VARS)) {
      const val = cs.getPropertyValue(v).trim();
      if (val) next[k] = val;
    }
    T = next;
    hoverLine.setAttribute('stroke', T.hover);
    hoverLine.setAttribute('stroke-width', T.hoverWidth);
    hoverLineFg.setAttribute('stroke', T.hoverFg);
  }
  readTheme();
  // Re-read when the page swaps theme (class or data-theme on <html>/<body>).
  const themeObserver = new MutationObserver(() => { readTheme(); if (displayState) drawChartState(displayState); });
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  themeObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-theme'] });

  function drawChartState(state) {
    if (perf.on) perf.work('draw 2D', () => paintChartState(state));
    else paintChartState(state);
  }

  function paintChartState(state) {
    _updateFps();
    const { ascDeg, mcDeg, planets, cusps } = state;
    ctx.clearRect(0, 0, SIZE, SIZE);

    if (showPendantRing) {
      const outerR = PENDANT_R * (1 + borderThickness / 100);   // the rim as it will be made, so the outline grows in on the same circle
      const innerR = PENDANT_R;
      ctx.save();
      ctx.globalAlpha = fadeIn(ringShownAt);
      ctx.beginPath();
      ctx.arc(CX, CY, outerR, 0, Math.PI * 2);
      ctx.arc(CX, CY, innerR, 0, Math.PI * 2, true);
      ctx.fillStyle = T.paper;
      ctx.fill('evenodd');
      ctx.strokeStyle = T.outline;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.arc(CX, CY, outerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(CX, CY, innerR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawPendant();

    ctx.globalAlpha = chartOpacity;

    ctx.beginPath();
    ctx.arc(CX, CY, OUTER_R, 0, Math.PI * 2);
    ctx.arc(CX, CY, ASPECT_R, 0, Math.PI * 2, true);
    ctx.fillStyle = T.paper;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(CX, CY, ASPECT_R, 0, Math.PI * 2);
    ctx.strokeStyle = T.ringInner;
    ctx.lineWidth = 0.8;
    ctx.stroke();

    drawZodiacRing(ascDeg);

    const degMap = {};
    for (const p of planets) degMap[p.key] = p.deg;
    drawAspectLines(state.horoscope, degMap, ascDeg);
    if (aspectAnimDone) updateFocusOverlay();
    drawPlanets(planets, ascDeg);

    ctx.globalAlpha = 1;
  }

  function getAscendantDeg(h) {
    try { return h.Ascendant.ChartPosition.Ecliptic.DecimalDegrees; }
    catch { try { return h.Houses[0].ChartPosition.StartPosition.Ecliptic.DecimalDegrees; }
    catch { return 0; } }
  }

  function getMidheavenDeg(h) {
    try { return h.Midheaven.ChartPosition.Ecliptic.DecimalDegrees; }
    catch { return null; }
  }

  // ── Zodiac Ring ────────────────────────────────────────────

  // Signs holding a planet the reading is about.
  function focusedSigns(): Set<number> {
    const out = new Set<number>();
    if (!focus || hoveredAspect || !displayState) return out;
    for (const p of displayState.planets) {
      if (focus.planets.has(p.key)) out.add(Math.floor(normDeg(p.deg) / 30));
    }
    return out;
  }

  function drawZodiacRing(ascDeg) {
    const lit = focusedSigns();
    // A gold band behind each focused sign's slice of the ring.
    for (const i of lit) {
      const a0 = eclToAngle(i * 30, ascDeg), a1 = eclToAngle(i * 30 + 30, ascDeg);
      const prev = ctx.globalAlpha;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(CX, CY, OUTER_R + 34, a0, a1, a1 < a0);
      ctx.arc(CX, CY, ASPECT_R, a1, a0, a1 >= a0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(110, 102, 92, 0.09)'; // a soft grey band
      ctx.fill();
      ctx.globalAlpha = prev;
    }

    ctx.beginPath();
    ctx.arc(CX, CY, OUTER_R, 0, Math.PI * 2);
    ctx.strokeStyle = T.ring;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const sign = SIGNS[i];
      const startEcl = i * 30;

      const p1 = eclToXY(startEcl, OUTER_R, ascDeg);
      const p2 = eclToXY(startEcl, ASPECT_R, ascDeg);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.strokeStyle = T.ring;
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Draw sign name curved along the arc
      const labelR = OUTER_R + 18;
      const label = sign.name.toUpperCase();
      const signLit = lit.has(i);
      const prevA = ctx.globalAlpha;
      if (signLit) ctx.globalAlpha = 1;
      ctx.font = signLit ? '600 15px Graphik Web, system-ui, sans-serif' : '13px Graphik Web, system-ui, sans-serif';
      ctx.fillStyle = signLit ? T.angleText : T.label;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // Measure total angular width of the label
      const charWidths: number[] = [];
      let totalWidth = 0;
      for (let c = 0; c < label.length; c++) {
        const w = ctx.measureText(label[c]).width;
        charWidths.push(w);
        totalWidth += w;
      }
      const totalAngle = totalWidth / labelR;
      const midAngle = eclToAngle(startEcl + 15, ascDeg);

      // Detect bottom half: canvas angles 0..π (right → bottom → left)
      const normMid = ((midAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const inBottomHalf = normMid > 0.05 && normMid < Math.PI - 0.05;

      if (inBottomHalf) {
        // Bottom: start from left (higher angle at bottom = left), go clockwise
        let angle = midAngle + totalAngle / 2;
        for (let c = 0; c < label.length; c++) {
          const charAngle = charWidths[c] / labelR;
          angle -= charAngle / 2;
          ctx.save();
          ctx.translate(CX + labelR * Math.cos(angle), CY + labelR * Math.sin(angle));
          ctx.rotate(angle - Math.PI / 2);
          ctx.fillText(label[c], 0, 0);
          ctx.restore();
          angle -= charAngle / 2;
        }
      } else {
        // Top: start from left (lower angle at top = left), go counter-clockwise
        let angle = midAngle - totalAngle / 2;
        for (let c = 0; c < label.length; c++) {
          const charAngle = charWidths[c] / labelR;
          angle += charAngle / 2;
          ctx.save();
          ctx.translate(CX + labelR * Math.cos(angle), CY + labelR * Math.sin(angle));
          ctx.rotate(angle + Math.PI / 2);
          ctx.fillText(label[c], 0, 0);
          ctx.restore();
          angle += charAngle / 2;
        }
      }
      ctx.globalAlpha = prevA;
    }
  }

  // ── Houses ─────────────────────────────────────────────────

  function getHouseCusps(h) {
    const cusps = [];
    try {
      for (let i = 0; i < h.Houses.length; i++) {
        const house = h.Houses[i];
        let deg;
        if (house.ChartPosition && house.ChartPosition.StartPosition) {
          deg = house.ChartPosition.StartPosition.Ecliptic.DecimalDegrees;
        } else if (house.ChartPosition && house.ChartPosition.Ecliptic) {
          deg = house.ChartPosition.Ecliptic.DecimalDegrees;
        }
        cusps.push({ id: house.id || (i + 1), deg: normDeg(deg) });
      }
    } catch (err) { console.error('Error reading house cusps:', err); }
    return cusps;
  }

  // ── Planets ────────────────────────────────────────────────

  function getBodyPositions(h) {
    const positions = [];
    const addBody = (body, key) => {
      if (!body || !body.ChartPosition) return;
      const ecl = body.ChartPosition.Ecliptic;
      if (!ecl) return;
      positions.push({
        key,
        deg: normDeg(ecl.DecimalDegrees),
        sign: body.Sign ? body.Sign.key : null,
        signLabel: body.Sign ? body.Sign.label : '',
        house: body.House ? (body.House.id || '') : '',
        retrograde: !!body.isRetrograde,
        arcDeg: ecl.ArcDegrees || null,
        formatted30: ecl.ArcDegreesFormatted30 || '',
      });
    };
    for (const key of PLANET_KEYS) {
      const body = h.CelestialBodies[key] || (h.CelestialPoints && h.CelestialPoints[key]);
      addBody(body, key);
    }
    return positions;
  }

  function spreadPositions(positions, minGap) {
    const items = positions.map(p => ({ ...p, displayDeg: p.deg, fixed: false }));
    for (let i = 0; i < 12; i++) {
      items.push({ deg: normDeg(i * 30), displayDeg: normDeg(i * 30), fixed: true, key: '_sign_' + i });
    }

    const n = items.length;
    items.sort((a, b) => a.deg - b.deg);

    let maxGap = -1, breakAfter = n - 1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const gap = normDeg(items[j].deg - items[i].deg);
      if (gap > maxGap) { maxGap = gap; breakAfter = i; }
    }
    const order = [];
    for (let i = 0; i < n; i++) order.push((breakAfter + 1 + i) % n);

    const baseDeg = items[order[0]].deg;
    const truePos = order.map(idx => {
      let d = items[idx].deg - baseDeg;
      if (d < 0) d += 360;
      return d;
    });
    const isFixed = order.map(idx => items[idx].fixed);

    function layoutGroup(g) {
      if (g.count === 1) return [g.truePositions[0]];
      if (!g.fixedFlags.some(f => f)) {
        const mean = g.truePositions.reduce((a, b) => a + b) / g.count;
        const start = mean - (g.count - 1) * minGap / 2;
        return g.truePositions.map((_, i) => start + i * minGap);
      }
      const d = g.truePositions.slice();
      for (let i = 1; i < g.count; i++) {
        if (!g.fixedFlags[i]) {
          d[i] = Math.max(d[i], d[i - 1] + minGap);
        }
      }
      for (let i = g.count - 2; i >= 0; i--) {
        if (!g.fixedFlags[i]) {
          d[i] = Math.min(d[i], d[i + 1] - minGap);
          if (i > 0) d[i] = Math.max(d[i], d[i - 1] + minGap);
        }
      }
      return d;
    }

    let groups = truePos.map((p, i) => ({
      count: 1, truePositions: [p], fixedFlags: [isFixed[i]],
    }));

    let changed = true;
    while (changed) {
      changed = false;
      const merged = [groups[0]];
      for (let i = 1; i < groups.length; i++) {
        const prev = merged[merged.length - 1];
        const curr = groups[i];
        const prevLayout = layoutGroup(prev);
        const currLayout = layoutGroup(curr);
        if (currLayout[0] - prevLayout[prevLayout.length - 1] < minGap) {
          prev.truePositions = prev.truePositions.concat(curr.truePositions);
          prev.fixedFlags = prev.fixedFlags.concat(curr.fixedFlags);
          prev.count += curr.count;
          changed = true;
        } else {
          merged.push(curr);
        }
      }
      groups = merged;
    }

    let itemIdx = 0;
    for (const g of groups) {
      const layout = layoutGroup(g);
      for (let i = 0; i < g.count; i++) {
        items[order[itemIdx]].displayDeg = normDeg(layout[i] + baseDeg);
        itemIdx++;
      }
    }

    return items.filter(p => !p.fixed);
  }

  function drawPlanets(bodyPositions, ascDeg) {
    const spread = spreadPositions(bodyPositions, 5);

    for (const p of spread) {
      const renderDeg = lerpAngle(p.deg, p.displayDeg, spreadT);

      const tick1 = eclToXY(p.deg, ASPECT_R + 4, ascDeg);
      const tick2 = eclToXY(p.deg, ASPECT_R - 4, ascDeg);
      ctx.beginPath();
      ctx.moveTo(tick1.x, tick1.y);
      ctx.lineTo(tick2.x, tick2.y);
      ctx.strokeStyle = T.tick;
      ctx.lineWidth = 1;
      ctx.stroke();

      const offset = Math.abs(normDeg(renderDeg - p.deg));
      if (offset > 1) {
        const from = eclToXY(p.deg, ASPECT_R + 4, ascDeg);
        const to = eclToXY(renderDeg, PLANET_R, ascDeg);
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        // Fainter than the tick, for this line only: put the alpha back so
        // the glyph and the next planets' ticks aren't drawn faint too.
        const prevA = ctx.globalAlpha;
        ctx.strokeStyle = T.tick; ctx.globalAlpha = Math.min(prevA, 0.5 * spreadT + 0.001);
        ctx.lineWidth = 0.5;
        ctx.stroke();
        ctx.globalAlpha = prevA;
      }

      const glyphP = eclToXY(renderDeg, PLANET_R, ascDeg);
      const isHighlighted = hoveredAspect
        ? (p.key === hoveredAspect.point1Key || p.key === hoveredAspect.point2Key)
        : !!focus?.planets.has(p.key);
      const reading = isHighlighted && !hoveredAspect;
      // Planets the reading is about grow and get a soft halo.
      const baseSize = p.key === 'sun' ? 28 : 22;
      const fontSize = reading ? Math.round(baseSize * 1.55) : baseSize;
      const weight = isHighlighted ? 600 : 400;
      if (reading) {
        const prev = ctx.globalAlpha;
        ctx.globalAlpha = 1;
        const halo = ctx.createRadialGradient(glyphP.x, glyphP.y, 0, glyphP.x, glyphP.y, fontSize * 0.95);
        halo.addColorStop(0, 'rgba(255, 250, 238, 0.95)');
        halo.addColorStop(0.6, 'rgba(240, 214, 150, 0.45)');
        halo.addColorStop(1, 'rgba(240, 214, 150, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(glyphP.x, glyphP.y, fontSize * 0.95, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = prev;
      }
      if (reading) {
        // A short gold tick where the planet meets the ring, so the eye can
        // run from the glyph to the bar it anchors.
        const a = eclToXY(p.deg, ASPECT_R - 12, ascDeg);
        const b = eclToXY(p.deg, ASPECT_R + 8, ascDeg);
        const prev = ctx.globalAlpha;
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#a07a26';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        const dot = eclToXY(p.deg, ASPECT_R, ascDeg);
        ctx.fillStyle = '#a07a26';
        ctx.beginPath(); ctx.arc(dot.x, dot.y, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = prev;
      }
      ctx.font = weight + ' ' + fontSize + 'px Graphik Web, system-ui, sans-serif';
      ctx.fillStyle = reading ? '#8a6416' : isHighlighted ? T.glyphHi : T.glyph;
      const prevAlpha = ctx.globalAlpha;
      if (isHighlighted) ctx.globalAlpha = 1.0;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(PLANET_GLYPHS[p.key] || p.key[0].toUpperCase(), glyphP.x, glyphP.y);
      if (isHighlighted) ctx.globalAlpha = prevAlpha;
    }
  }

  function formatDeg(p) {
    if (p.formatted30 && p.formatted30 !== "NaN° NaN' NaN''") return p.formatted30.split("'")[0] + "'";
    if (p.arcDeg) return p.arcDeg.degrees + '°' + p.arcDeg.minutes + "'";
    const inSign = p.deg % 30;
    return Math.floor(inSign) + '°';
  }

  // ── Aspects ────────────────────────────────────────────────

  function drawAspectLines(h, degMap, ascDeg) {
    drawnAspects = [];
    if (aspectAnimLines.length === 0 && !aspectAnimDone) return;

    const elapsed = aspectAnimStart ? performance.now() - aspectAnimStart : Infinity;

    if (aspectAnimDone) {
      let aspects = [];
      try {
        if (h && h.Aspects && h.Aspects.all) aspects = h.Aspects.all;
        else if (Array.isArray(h?.Aspects)) aspects = h.Aspects;
      } catch { return; }

      for (const asp of aspects) {
        const key = asp.aspectKey || asp.key || '';
        const style = ASPECT_STYLES[key];
        if (!style) continue;
        const d1 = degMap[asp.point1Key];
        const d2 = degMap[asp.point2Key];
        if (d1 === undefined || d2 === undefined) continue;

        const p1 = eclToXY(d1, PENDANT_R, ascDeg);
        const p2 = eclToXY(d2, PENDANT_R, ascDeg);

        const isHovered = hoveredAspect &&
          hoveredAspect.point1Key === asp.point1Key &&
          hoveredAspect.point2Key === asp.point2Key;
        // While reading, the lines not being read step back. (The line being
        // read is shown by the pendant animation, not drawn heavier here.)
        const dimmed = !isHovered && (focus?.pairs.size ?? 0) > 0 && !isFocusedPair(asp.point1Key, asp.point2Key);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = T.aspect;
        const strong = !!focus?.lines;
        ctx.lineWidth = isHovered ? style.width + 2.5 : strong ? style.width + 0.9 : style.width;
        ctx.setLineDash(style.dash);
        ctx.globalAlpha = isHovered ? 0.95 : strong ? 0.85 : style.opacity * chartOpacity * (dimmed ? 0.35 : 1);
        ctx.stroke();
        ctx.globalAlpha = chartOpacity;
        ctx.setLineDash([]);

        drawnAspects.push({
          x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
          point1Key: asp.point1Key, point2Key: asp.point2Key,
          aspectKey: key,
        });
      }
    } else {
      for (const line of aspectAnimLines) {
        const lineElapsed = elapsed - line.delay;
        if (lineElapsed <= 0) continue;
        const progress = Math.min(lineElapsed / line.duration, 1);
        const eased = easeOutQuartic(progress);

        const p1 = eclToXY(line.d1, PENDANT_R, ascDeg);
        const p2 = eclToXY(line.d2, PENDANT_R, ascDeg);

        const ex = p1.x + (p2.x - p1.x) * eased;
        const ey = p1.y + (p2.y - p1.y) * eased;

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(ex, ey);
        ctx.strokeStyle = T.aspect;
        ctx.lineWidth = line.style.width;
        ctx.setLineDash(line.style.dash);
        ctx.globalAlpha = line.style.opacity * chartOpacity;
        ctx.stroke();
        ctx.globalAlpha = chartOpacity;
        ctx.setLineDash([]);

        if (progress >= 1) {
          drawnAspects.push({
            x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y,
            point1Key: line.point1Key, point2Key: line.point2Key,
            aspectKey: line.aspectKey,
          });
        }
      }
    }

    // Tooltip is now rendered as a DOM element above both canvases
  }

  // ── Angles (AC, MC) ───────────────────────────────────────

  function drawAngles(ascDeg, mcDeg) {
    const acP = eclToXY(ascDeg, OUTER_R + 5, ascDeg);
    const acI = eclToXY(ascDeg, ZODIAC_INNER_R - 2, ascDeg);
    ctx.beginPath(); ctx.moveTo(acP.x, acP.y); ctx.lineTo(acI.x, acI.y);
    ctx.strokeStyle = T.angle; ctx.lineWidth = 1.5; ctx.stroke();
    const acL = eclToXY(ascDeg, OUTER_R + 18, ascDeg);
    ctx.font = 'bold 11px Graphik Web, system-ui, sans-serif';
    ctx.fillStyle = T.angleText; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('AC', acL.x, acL.y);

    const dcDeg = normDeg(ascDeg + 180);
    const dcP = eclToXY(dcDeg, OUTER_R + 5, ascDeg);
    const dcI = eclToXY(dcDeg, ZODIAC_INNER_R - 2, ascDeg);
    ctx.beginPath(); ctx.moveTo(dcP.x, dcP.y); ctx.lineTo(dcI.x, dcI.y);
    ctx.strokeStyle = T.angle; ctx.lineWidth = 1.5; ctx.stroke();
    const dcL = eclToXY(dcDeg, OUTER_R + 18, ascDeg);
    ctx.fillStyle = T.angleText;
    ctx.fillText('DC', dcL.x, dcL.y);

    if (mcDeg != null) {
      const mcP = eclToXY(mcDeg, OUTER_R + 5, ascDeg);
      const mcI = eclToXY(mcDeg, ZODIAC_INNER_R - 2, ascDeg);
      ctx.beginPath(); ctx.moveTo(mcP.x, mcP.y); ctx.lineTo(mcI.x, mcI.y);
      ctx.strokeStyle = T.angle2; ctx.lineWidth = 1.5; ctx.stroke();
      const mcL = eclToXY(mcDeg, OUTER_R + 18, ascDeg);
      ctx.font = 'bold 11px Graphik Web, system-ui, sans-serif';
      ctx.fillStyle = T.angle;
      ctx.fillText('MC', mcL.x, mcL.y);

      const icDeg = normDeg(mcDeg + 180);
      const icP = eclToXY(icDeg, OUTER_R + 5, ascDeg);
      const icI = eclToXY(icDeg, ZODIAC_INNER_R - 2, ascDeg);
      ctx.beginPath(); ctx.moveTo(icP.x, icP.y); ctx.lineTo(icI.x, icI.y);
      ctx.strokeStyle = T.angle2; ctx.lineWidth = 1.5; ctx.stroke();
      const icL = eclToXY(icDeg, OUTER_R + 18, ascDeg);
      ctx.fillText('IC', icL.x, icL.y);
    }
  }

  // ── Results Table ──────────────────────────────────────────

  function formatDegFull(p) {
    if (p.formatted30 && p.formatted30 !== "NaN° NaN' NaN''") return p.formatted30;
    if (p.arcDeg) return p.arcDeg.degrees + '° ' + p.arcDeg.minutes + "' " + (p.arcDeg.seconds || 0) + "''";
    const inSign = p.deg % 30;
    const d = Math.floor(inSign);
    const mi = Math.floor((inSign - d) * 60);
    return d + '° ' + mi + "'";
  }

  // ── MakerJS Pendant Build ──────────────────────────────────

  let pendantModelData = null;
  let pendantAlpha = 0;
  let pendantFadeId = null;
  let pendantFadeStart = null;
  const PENDANT_FADE_DURATION = 500;

  let pendantChords = null;
  let pendantExpansion = 0;
  const EXPANSION_STEP = 0.3;
  const EXPANSION_DURATION = 1000;   // how long the 2D outline takes to thicken
  // It thickens fast and then settles, like the gold's flow-in: most of the width in the first third, the last sliver over the rest.
  const GROW_CURVE = [0.25, 0.8, 0.39, 0.99];
  // The gold sets off this long into the thickening instead of waiting for it to end. 0: the two start together.
  const POUR_AT_MS = 0;
  let expansionAnimId = null;
  let expansionAnimStart = null;

  function buildPendantFromChart(horoscope, ascDeg, expansion) {
    const chords = chordsFromHoroscope(horoscope, ascDeg, enabledAspects);
    if (chords.length === 0) return null;
    const r = 100;
    const model = buildPendantModel(chords, expansion, r, borderThickness, P.minArea, P.minAngle, filletRadius);
    return { model, r, chords };
  }

  function renderPendantOnCanvas() {
    if (!displayState?.horoscope) return;
    try {
      const result = buildPendantFromChart(displayState.horoscope, displayState.ascDeg, lineThickness);
      if (!result) { pendantModelData = null; return; }
      pendantChords = result.chords;
      pendantExpansion = 0;
      pendantAlpha = 1;

      // The finished pendant's 3D build normally started with the chart's
      // lines (prebuildGrowIn); if the chart has moved since, start it now.
      if (prepared3d?.key !== growInKey(pendantChords) && pouredKey !== growInKey(pendantChords)) prepare3D(pendantChords);

      if (outlineStyle === 'current') startExpansionAnim();
      else startGrowIn(result.model);
    } catch (err) {
      console.error('Pendant build error:', err);
      pendantModelData = null;
    }
  }

  function startExpansionAnim() {
    if (expansionAnimId) cancelAnimationFrame(expansionAnimId);
    expansionAnimStart = null;
    expansionAnimId = requestAnimationFrame(expansionStep);
  }

  function expansionStep(timestamp) {
    if (!pendantChords || !displayState) return;
    if (!expansionAnimStart) expansionAnimStart = timestamp;
    const elapsed = timestamp - expansionAnimStart;
    const t = Math.min(elapsed / EXPANSION_DURATION, 1);
    const eased = easeOutQuartic(t);

    const rawExp = EXPANSION_STEP + eased * (lineThickness - EXPANSION_STEP);
    const quantized = Math.min(Math.round(rawExp / EXPANSION_STEP) * EXPANSION_STEP, lineThickness);

    if (quantized !== pendantExpansion) {
      pendantExpansion = quantized;
      try {
        const r = 100;
        const model = buildPendantModel(pendantChords, pendantExpansion, r, borderThickness, P.minArea, P.minAngle, filletRadius);
        pendantModelData = { model, r, chords: pendantChords, expansion: pendantExpansion };
        drawChartState(displayState);
      } catch {}
    }

    if (t < 1) {
      expansionAnimId = requestAnimationFrame(expansionStep);
    } else {
      expansionAnimId = null;
      start3DTransition();
    }
  }

  // ── Grow-in frames with the real outline smoothing ─────────
  // The MakerJS expansion animation above only knows today's outline. For
  // Liquid and Pebble each step is built by the same code as the final
  // pendant (in a worker), so the metal pools at the junctions as it grows.

  function outlineParams(chords, draft) {
    return {
      style: outlineStyle,
      chords,
      circleRadius: 100,
      borderThickness,
      expansion: lineThickness,
      minArea: P.minArea,
      minAngle: P.minAngle,
      filletRadius,
      liquidity,
      draft,
    };
  }

  // Liquid scales each bar (width and how far it pools) by chord.w; Pebble
  // only has one width, so its frames grow the expansion instead.
  function grownParams(chords, scale) {
    if (outlineStyle === 'liquid') return outlineParams(chords.map(c => ({ ...c, w: scale })), true);
    return { ...outlineParams(chords, true), expansion: Math.max(0.3, lineThickness * scale) };
  }

  // A second worker just for frame lists, so animations never displace the
  // mesh builds queued on the main one.
  let framesWorker = null;
  let framesBroken = false;
  let framesSeq = 0;
  let framesJob = null;

  function getFramesWorker() {
    if (framesWorker || framesBroken || typeof Worker === 'undefined') return framesWorker;
    try {
      framesWorker = new Worker(new URL('./pendant.worker.ts', import.meta.url), { type: 'module' });
      framesWorker.onmessage = (e) => {
        const d = e.data;
        if (!framesJob || d.id !== framesJob.id) return;
        if (d.loops) framesJob.onFrame(d.index, d.loops);
        else if (d.error) console.warn('[pendant frames]', d.error);
      };
      framesWorker.onerror = () => {
        framesBroken = true;
        try { framesWorker.terminate(); } catch {}
        framesWorker = null;
        if (framesJob) runFramesOnMain(framesJob);
      };
    } catch {
      framesBroken = true;
      framesWorker = null;
    }
    return framesWorker;
  }

  function runFramesOnMain(job) {
    let i = 0;
    const step = () => {
      if (framesJob !== job || i >= job.paramsList.length) return;
      try { job.onFrame(i, perf.work('outline', () => buildOutlineLoops(job.paramsList[i]))); } catch (err) { console.warn(err); }
      i++;
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  }

  // Frames arrive one by one through onFrame(index, loops); a newer request
  // replaces this one.
  function requestOutlineFrames(paramsList, onFrame) {
    const job = { id: ++framesSeq, paramsList, onFrame };
    framesJob = job;
    const w = getFramesWorker();
    if (w) w.postMessage({ kind: 'frames', id: job.id, paramsList, slow: perf.slow });
    else runFramesOnMain(job);
    return job;
  }

  function cancelOutlineFrames() {
    framesJob = null;
    framesWorker?.postMessage({ kind: 'cancel' });
  }

  // Each frame is held at least this long; a slow build just holds longer.
  const GROW_STEPS = [0.08, 0.16, 0.25, 0.35, 0.46, 0.58, 0.7, 0.82, 0.92, 1];
  // The grow-in runs at twice the frame rate over half the time.
  const GROW_IN_COUNT = options.growSteps || 20;
  const GROW_IN_STEPS = Array.from({ length: GROW_IN_COUNT }, (_, i) => (i + 1) / GROW_IN_COUNT);

  let growInId = null;

  // The grow-in's frames are built ahead, while the chart's lines are still
  // drawing in, so that the outline thickens on the clock instead of at
  // whatever pace this device builds them.
  let growInAhead = null;   // { key, frames, job }

  function growInKey(chords) {
    return paramsVersion + '|' + JSON.stringify(chords.map(c => [c.a1, c.a2, c.p1, c.p2]));
  }

  function buildGrowInFrames(chords) {
    const baked = options.growFrames?.();
    if (baked?.length) return { key: growInKey(chords), frames: baked, job: null, steps: baked.map((_, i) => (i + 1) / baked.length) };
    const frames = [];
    const job = requestOutlineFrames(GROW_IN_STEPS.map(sc => grownParams(chords, sc)), (i, loops) => { frames[i] = loops; });
    return { key: growInKey(chords), frames, job, steps: GROW_IN_STEPS };
  }

  function prebuildGrowIn(state) {
    growInAhead = null;
    if (outlineStyle === 'current' || !state?.horoscope) return;
    try {
      const chords = chordsFromHoroscope(state.horoscope, state.ascDeg, enabledAspects);
      if (!chords.length) return;
      growInAhead = buildGrowInFrames(chords);
      // The finished pendant too: its mesh and distance map take longer than the frames.
      prepare3D(chords);
    } catch {}
  }

  let grownFrames = null;    // the frames of the outline now thickening, or last to
  let finalLoops = null;     // the finished pendant's own outline, if its 3D build landed while the 2D one was still thickening

  function stopGrowIn() {
    finalLoops = null;
    if (growInId) { cancelAnimationFrame(growInId); growInId = null; cancelOutlineFrames(); perf.end('outline'); }
  }

  function startGrowIn(finalModel) {
    const chords = pendantChords;
    const ahead3d = pouredKey === growInKey(chords);   // the gold set off before this outline did (pourAhead)
    const loops = ahead3d ? finalLoops : null;
    stopGrowIn();
    finalLoops = loops;
    // The frames started ahead, unless the chart or its settings have moved since.
    const ahead = growInAhead && growInAhead.key === growInKey(chords) && (!growInAhead.job || growInAhead.job === framesJob) ? growInAhead : buildGrowInFrames(chords);
    growInAhead = null;
    const frames = grownFrames = ahead.frames, steps = ahead.steps;
    const last = steps.length - 1;
    let shown = -1;
    let start = 0;
    let poured = ahead3d;
    perf.begin('outline', EXPANSION_DURATION);
    const tick = (now) => {
      if (pendantChords !== chords) { growInId = null; perf.end('outline'); return; }
      if (!start && frames[0]) start = now;
      if (start) {
        // The frame the clock has reached, or the newest one built so far.
        let want = Math.min(last, Math.floor(cubicBezier(GROW_CURVE, (now - start) / EXPANSION_DURATION) * steps.length));
        while (want > shown && !frames[want]) want--;
        if (want > shown) {
          if (shown < 0) outlineShownAt = now;
          shown = want;
          pendantExpansion = lineThickness * steps[shown];
          pendantModelData = { model: finalModel, r: 100, chords, expansion: pendantExpansion, loops: frames[shown] };
          if (displayState) drawChartState(displayState);
        }
        if (!poured && now - start >= POUR_AT_MS) { poured = true; perf.begin('wait'); start3DTransition(); }
      }
      if (shown < last) {
        growInId = requestAnimationFrame(tick);
      } else {
        growInId = null;
        perf.end('outline');
        if (finalLoops) { applyPreviewLoops(finalLoops); finalLoops = null; }
        canvas.dispatchEvent(new CustomEvent('outline-grown'));
        if (!poured) { perf.begin('wait'); start3DTransition(); }
      }
    };
    growInId = requestAnimationFrame(tick);
  }

  // ── Reading: one line draws in, then thickens ──────────────
  // The 3D pendant fades out to the 2D outline without that bar, a thin line
  // draws between the two planets, the bar grows in frame by frame (Liquid
  // smoothing at every step), and the 3D pendant fades back.

  let growth = null;
  let growthId = null;
  const GROWTH_FADE_MS = 350;
  const GROWTH_DRAW_MS = 650;
  const GROWTH_HOLD_MS = 130;
  const GROWTH_REST_MS = 250;
  const GROWTH_PULSE_MS = 1800; // one full fade in and out of the line

  function stopGrowth(restore3D = true) {
    if (growthId) { cancelAnimationFrame(growthId); growthId = null; }
    if (!growth) return;
    growth = null;
    cancelOutlineFrames();
    if (displayState) drawChartState(displayState);
    if (restore3D) apply3DFade(0.5);
  }

  function startGrowth(p1, p2) {
    stopGrowth(false);
    const chords = pendantModelData?.chords;
    const idx = chords ? chords.findIndex(c => (c.p1 === p1 && c.p2 === p2) || (c.p1 === p2 && c.p2 === p1)) : -1;
    if (idx < 0 || !shown3d || !_3dModelReady || outlineStyle === 'current') { apply3DFade(0.5); return; }

    const steps = [0, ...GROW_STEPS];
    const frames = [];
    const g = {
      key: pairKey(p1, p2), chord: chords[idx], phase: 'wait', start: 0, lastSwitch: 0, shown: 0,
      loops: null, lineT: 0, lineAlpha: 1, hide3d: false, lastDraw: 0,
    };
    growth = g;
    const paramsList = steps.map(sc =>
      outlineStyle === 'liquid'
        ? outlineParams(chords.map((c, i) => (i === idx ? { ...c, w: sc } : c)), true)
        // Pebble: only one width, so leave the bar out, then put it back.
        : outlineParams(sc === 0 ? chords.filter((_, i) => i !== idx) : chords, true));
    requestOutlineFrames(paramsList, (i, loops) => { frames[i] = loops; });

    const tick = (now) => {
      if (growth !== g) return;
      if (g.phase === 'wait') {
        if (frames[0]) {
          g.phase = 'fade'; g.start = now; g.loops = frames[0]; g.hide3d = true;
          apply3DFade(GROWTH_FADE_MS / 1000);
        }
      } else if (g.phase === 'fade') {
        if (now - g.start >= GROWTH_FADE_MS) { g.phase = 'draw'; g.start = now; }
      } else if (g.phase === 'draw') {
        g.lineT = Math.min(1, (now - g.start) / GROWTH_DRAW_MS);
        if (g.lineT >= 1) { g.phase = 'grow'; g.lastSwitch = now; }
      } else if (g.phase === 'grow') {
        const last = steps.length - 1;
        if (g.shown < last && frames[g.shown + 1] && now - g.lastSwitch >= GROWTH_HOLD_MS) {
          g.shown++;
          g.lastSwitch = now;
          g.loops = frames[g.shown];
          g.lineAlpha = 1 - g.shown / last;
        }
        if (g.shown >= last && now - g.lastSwitch >= GROWTH_REST_MS) { g.phase = 'pulse'; g.start = now; }
      } else if (g.phase === 'pulse') {
        // Stay on the grown outline with the 3D dimmed, and keep the line
        // breathing in and out until the reader moves on (stopGrowth).
        const t = (now - g.start) / GROWTH_PULSE_MS;
        g.lineAlpha = 0.85 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2));
        // A slow breath: 30fps is enough and halves the redraws.
        if (now - g.lastDraw < 32) { growthId = requestAnimationFrame(tick); return; }
      }
      g.lastDraw = now;
      if (displayState) drawChartState(displayState);
      growthId = requestAnimationFrame(tick);
    };
    growthId = requestAnimationFrame(tick);
  }

  function startPendantFade() {
    if (pendantFadeId) cancelAnimationFrame(pendantFadeId);
    pendantAlpha = 0;
    pendantFadeStart = null;
    pendantFadeId = requestAnimationFrame(pendantFadeStep);
  }

  function pendantFadeStep(timestamp) {
    if (!pendantFadeStart) pendantFadeStart = timestamp;
    const elapsed = timestamp - pendantFadeStart;
    pendantAlpha = Math.min(elapsed / PENDANT_FADE_DURATION, 1);
    if (displayState) drawChartState(displayState);
    if (pendantAlpha < 1) {
      pendantFadeId = requestAnimationFrame(pendantFadeStep);
    } else {
      pendantFadeId = null;
    }
  }

  let _dotAnimTime = 0;
  let _dotAnimId = null;
  let _dotLastDraw = 0;
  let _3dModelReady = false;
  // The 3D pendant has finished flowing in. Until then the 2D outline stays
  // drawn underneath it, so the metal arrives over the drawing.
  let flowedIn = false;
  let flowedInAt = 0;
  let outlineMode: 'auto' | 'on' | 'off' = 'auto';
  const OUTLINE_FADE_MS = 250;

  function _startDotAnim() {
    if (_dotAnimId) return;
    function tick() {
      const now = performance.now();
      _dotAnimTime = now / 1000;
      // The growth animation already redraws every frame; the dots' shimmer
      // is slow, so 30fps is plenty on its own.
      if (!growthId && now - _dotLastDraw >= 32 &&
          displayState && pendantModelData && pendantAlpha > 0) {
        _dotLastDraw = now;
        drawChartState(displayState);
      }
      _dotAnimId = requestAnimationFrame(tick);
    }
    _dotAnimId = requestAnimationFrame(tick);
  }

  function _stopDotAnim() {
    if (_dotAnimId) { cancelAnimationFrame(_dotAnimId); _dotAnimId = null; }
  }

  function modelCutouts(model, r) {
    const fillChains = m.model.findChains(model);
    const circleArea = Math.PI * r * r;
    const cutouts = [];
    for (const ch of fillChains) {
      if (!ch.endless) continue;
      try {
        const pts = m.chain.toKeyPoints(ch, 1);
        if (pts.length < 3) continue;
        const area = polygonArea(pts);
        if (area >= circleArea * 0.95) continue;
        cutouts.push(pts);
      } catch {}
    }
    return cutouts;
  }

  function drawPendant() {
    if (!pendantModelData || pendantAlpha <= 0) { _stopDotAnim(); return; }
    // Lines view: just the chart, no pendant fill or loading dots.
    if (focus?.lines && !growth) { _stopDotAnim(); return; }
    if (outlineMode === 'off' && !growth) { _stopDotAnim(); return; }
    const { model, r } = pendantModelData;
    // Scale is fixed by FIT_R so the r=100 circle always lines up with the
    // chart; a wider rim just draws larger.
    const outerR = r + borderThickness;

    const drawR = ASPECT_R - 10;
    const scale = drawR / FIT_R * viewScale();

    ctx.save();
    ctx.beginPath();
    ctx.arc(CX, CY, ASPECT_R - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.globalAlpha = pendantAlpha;
    ctx.translate(CX, CY);
    ctx.scale(scale, scale);

    // Organic outlines (Liquid, Pebble) only exist once the 3D build has
    // run; until then the 2D view shows today's outline growing in.
    const cutouts = growth?.loops || pendantModelData.loops || modelCutouts(model, r);

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    for (const pts of cutouts) {
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      ctx.closePath();
    }
    ctx.clip('evenodd');

    // Once the 3D model is fully in, the dot grid and outline give way to a
    // solid background (unless orbited off top-down, where the backdrop no
    // longer lines up). They cross-fade over a moment rather than switching.
    const solid = outlineMode !== 'on' && _3dModelReady && flowedIn && !growth?.loops ? Math.min(1, (performance.now() - flowedInAt) / OUTLINE_FADE_MS) : 0;
    if (solid > 0) {
      ctx.globalAlpha = pendantAlpha * solid;
      ctx.fillStyle = T.paper;
      if (!orbited) ctx.fillRect(-outerR, -outerR, outerR * 2, outerR * 2);
      if (solid >= 1) {
        ctx.restore();
        ctx.restore();
        _stopDotAnim();
        return;
      }
    }
    const detail = pendantAlpha * (1 - solid) * fadeIn(outlineShownAt);

    const dotSpacing = 6.0 / scale;
    const dotSize = 1.4 / scale;
    const t = _dotAnimTime;
    const waveSpeed = 4.0;
    const waveFreq = 0.04;
    const waveWidth = 0.5;

    // The wave runs along x + y, so every dot on one diagonal of the grid
    // has the same brightness: each diagonal is one fill instead of a fill
    // per dot (thousands of them, through the clip above).
    const cells = Math.floor((2 * outerR) / dotSpacing);
    ctx.fillStyle = T.dot;
    for (let k = 0; k <= 2 * cells; k++) {
      const wave = Math.sin((k * dotSpacing - 2 * outerR) * waveFreq - t * waveSpeed);
      const smooth = (wave + 1) / 2; // remap -1..1 to 0..1
      ctx.globalAlpha = detail * (0.15 + 0.85 * Math.pow(smooth, waveWidth));
      ctx.beginPath();
      for (let i = Math.max(0, k - cells); i <= Math.min(cells, k); i++) {
        const gx = -outerR + i * dotSpacing, gy = -outerR + (k - i) * dotSpacing;
        if (gx * gx + gy * gy > outerR * outerR) continue;
        ctx.rect(gx - dotSize / 2, gy - dotSize / 2, dotSize, dotSize);
      }
      ctx.fill();
    }
    ctx.restore();

    ctx.globalAlpha = detail;
    ctx.strokeStyle = T.outline;
    ctx.lineWidth = 1.0 / scale;
    ctx.beginPath();
    ctx.arc(0, 0, outerR, 0, Math.PI * 2);
    ctx.stroke();
    for (const pts of cutouts) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
      ctx.closePath();
      ctx.stroke();
    }

    // The line being read, drawn across before its bar thickens in.
    if (growth && growth.lineT > 0) {
      const c = growth.chord;
      const px = Math.cos(c.a1) * r, py = Math.sin(c.a1) * r;
      const qx = Math.cos(c.a2) * r, qy = Math.sin(c.a2) * r;
      const e = easeOutQuartic(growth.lineT);
      ctx.globalAlpha = pendantAlpha * growth.lineAlpha;
      ctx.strokeStyle = '#2c2a26';
      ctx.lineWidth = 1.5 / scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + (qx - px) * e, py + (qy - py) * e);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    _startDotAnim();
  }

  // ── 3D Transition ──────────────────────────────────────────

  const chart3dCanvas = canvas3d;
  let pendantViewer = null;
  let viewerPromise = null;
  let resizeObserver: ResizeObserver | null = null;

  // ── Outline style + liquidity (preview branch) ───────────────────
  // Every 3D build is a plain-JS mesh straight from the 2D outline, with
  // rolling-ball edge rounding (modules/fast-pendant-mesh.js); no
  // OpenCascade anywhere. The build runs in a Web Worker so dragging the
  // liquidity slider never blocks the page.

  let outlineStyle = urlOverrides && OUTLINE_STYLE_IDS.includes(urlParams.get('outline')) ? urlParams.get('outline') : P.outlineStyle;
  let liquidity = (() => {
    const v = urlOverrides ? parseFloat(urlParams.get('liq')) : NaN;
    return Number.isFinite(v) ? Math.min(LIQUIDITY.max, Math.max(LIQUIDITY.min, v)) : P.liquidity;
  })();

  const previewOpts = () => meshOptionsFor(P);

  function previewParams(draft = false) {
    return { ...outlineParams(pendantModelData.chords, draft), circleRadius: pendantModelData.r };
  }

  // Latest-wins scheduler: at most one build in flight. A request made while
  // one runs replaces any earlier waiting request (that one resolves null).
  let worker = null;
  let workerBroken = false;
  let jobSeq = 0;
  let runningJob = null;
  let queuedJob = null;

  function getWorker() {
    if (worker || workerBroken || typeof Worker === 'undefined') return worker;
    try {
      worker = new Worker(new URL('./pendant.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (e) => {
        const job = runningJob;
        if (!job || e.data.id !== job.id) return;
        finishJob(job, e.data.error ? null : e.data);
        if (e.data.error) console.warn('[pendant worker]', e.data.error);
      };
      worker.onerror = (e) => {
        console.warn('[pendant worker] failed, building on the main thread', e?.message || e);
        workerBroken = true;
        try { worker.terminate(); } catch {}
        worker = null;
        const job = runningJob;
        if (job) runOnMainThread(job);
      };
    } catch (err) {
      workerBroken = true;
      worker = null;
    }
    return worker;
  }

  function runOnMainThread(job) {
    setTimeout(() => {
      if (runningJob !== job) return;
      try {
        const t0 = performance.now();
        const res = buildPreview(job.params, job.meshOpts);
        finishJob(job, { ...res, ms: performance.now() - t0 });
      } catch (err) {
        console.error('Pendant build error:', err);
        finishJob(job, null);
      }
    }, 0);
  }

  function startJob(job) {
    runningJob = job;
    const w = getWorker();
    if (w) w.postMessage({ id: job.id, params: job.params, meshOpts: job.meshOpts });
    else runOnMainThread(job);
  }

  function finishJob(job, result) {
    if (runningJob === job) runningJob = null;
    if (urlParams.get('perf') === '1' && result) {
      console.log(`[preview] ${job.params.style}${job.params.draft ? ' (draft)' : ''} ${result.ms.toFixed(0)} ms, ${result.mesh.triangles.length / 3} tris`);
    }
    job.resolve(result);
    if (queuedJob) { const next = queuedJob; queuedJob = null; startJob(next); }
  }

  function requestPreview(params) {
    return new Promise((resolve) => {
      const job = { id: ++jobSeq, params, meshOpts: previewOpts(), resolve };
      if (runningJob) {
        if (queuedJob) queuedJob.resolve(null);
        queuedJob = job;
      } else {
        startJob(job);
      }
    });
  }

  // Which pendant a result belongs to, so a late result for an old chart or
  // old settings is dropped.
  let previewGen = 0;

  function applyPreviewLoops(loops) {
    if (!pendantModelData) return;
    pendantModelData.loops = loops;
  }

  // Reshape the pendant already on screen to the current settings, in place.
  let lastBuildWasDraft = false;
  function refreshLivePendant(draft) {
    if (!pendantModelData || !pendantViewer || !_3dModelReady) return;
    const gen = previewGen;
    lastBuildWasDraft = draft;
    requestPreview(previewParams(draft)).then((res) => {
      if (!res || gen !== previewGen || !pendantViewer || !_3dModelReady) return;
      pendantViewer.traced.setMesh(res.mesh, tracedInfo(res.mesh));
      applyPreviewLoops(res.loops);
      if (displayState) drawChartState(displayState);
    });
  }

  // Bumped on every geometry change, so a 3D build that started before the
  // change knows to redo itself when it lands.
  let paramsVersion = 0;
  let lastViewScale = 1;

  const GEOMETRY_KEYS = ['outlineStyle', 'liquidity', 'lineThickness', 'filletRadius', 'minArea', 'minAngle',
    'borderThickness', 'rimRoundness', 'thickness', 'edgeFillet', 'diameterMm',
    'bailEnabled', 'bailInnerMm', 'bailBand', 'bailGapMm', 'bailBlend'];

  function setParams(next, { draft = false } = {}) {
    const prev = P;
    P = { ...P, ...next, aspects: [...(next.aspects || P.aspects)] };
    // Sizes are set in mm; re-derive the model units when they or the diameter move.
    if (['diameterMm', 'thicknessMm', 'barWidthMm', 'rimWidthMm', 'edgeRoundMm'].some((k) => k in next)) P = withDerived(P);
    const changed = (k) => {
      const a = prev[k], b = P[k];
      if (Array.isArray(a)) return a.length !== b.length || a.some((v) => !b.includes(v));
      return a !== b;
    };

    if (changed('roughness') && pendantViewer) { pendantViewer.traced.setRoughness(P.roughness); pendantViewer.renderOnce(); }
    if (changed('hdriRx') || changed('hdriRy')) applyHdri();
    // A bail change can change how much the view has to zoom out.
    const scaleBefore = lastViewScale;
    lastViewScale = viewScale();
    if (Math.abs(lastViewScale - scaleBefore) > 1e-4 && pendantViewer && _3dModelReady) {
      update3DCamera(); // back to top-down at the new zoom
      emitCamera();
      if (displayState) drawChartState(displayState);
    }

    filletRadius = P.filletRadius;
    borderThickness = P.borderThickness;
    lineThickness = P.lineThickness;
    outlineStyle = P.outlineStyle;
    liquidity = P.liquidity;

    if (changed('aspects')) {
      enabledAspects = new Set(P.aspects);
      onAspectsChanged(); // rebuilds from scratch with the new settings
      return;
    }
    const geometryChanged = GEOMETRY_KEYS.some(changed);
    if (geometryChanged) {
      paramsVersion++;
      if (changed('outlineStyle') && pendantModelData) pendantModelData.loops = null;
      if (changed('outlineStyle') || changed('liquidity')) syncURL();
      refreshLivePendant(draft);
    } else if (!draft && lastBuildWasDraft) {
      refreshLivePendant(false);
    }
  }

  // The current design, for the bag. The React side asks with
  // `design-snapshot` and gets the answer through `detail.respond`.
  function snapshotThumbnail() {
    const src = (pendantViewer && _3dModelReady) ? chart3dCanvas : canvas;
    try {
      if (src === chart3dCanvas) pendantViewer.renderOnce();
      const size = 320;
      const out = document.createElement('canvas');
      out.width = size; out.height = size;
      const octx = out.getContext('2d');
      octx.fillStyle = '#f5f0e6';
      octx.fillRect(0, 0, size, size);
      // Crop to the pendant (outer radius + border) around the canvas centre.
      const half = src.width / 2;
      // Circle (r=100) is drawn at ASPECT_R-10; border adds 8%, plus a margin.
      const reach = Math.max(1.16, (pendantExtent(previewOpts(), borderThickness) + 6) / FIT_R);
      const r = src.width * ((ASPECT_R - 10) * viewScale() * reach / SIZE);
      octx.drawImage(src, half - r, half - r, 2 * r, 2 * r, 0, 0, size, size);
      return out.toDataURL('image/jpeg', 0.82);
    } catch {
      return null;
    }
  }

  function onDesignSnapshot(e) {
    const respond = e.detail?.respond;
    if (typeof respond !== 'function') return;
    if (!pendantModelData?.chords?.length) { respond(null); return; }
    const val = (id) => (document.getElementById(id) as HTMLSelectElement | HTMLInputElement)?.value || '';
    respond({
      design: {
        spec: {
          birth: {
            year: val('birth-year'), month: val('birth-month'), day: val('birth-day'),
            hour: val('birth-hour'), minute: val('birth-minute'),
            lat: selectedLat, lon: selectedLon, location: val('location'),
          },
          aspects: [...enabledAspects].sort(),
          outlineStyle,
          liquidity,
          borderThickness,
          lineThickness,
          filletRadius,
          thickness: P.thickness,
          edgeFillet: P.edgeFillet,
          rimRoundness: P.rimRoundness,
          diameterMm: P.diameterMm,
          bailEnabled: P.bailEnabled,
          bailInnerMm: P.bailInnerMm,
          bailBand: P.bailBand,
          bailGapMm: P.bailGapMm,
          bailBlend: P.bailBlend,
        },
        geometry: {
          chords: pendantModelData.chords.map((c) => ({ a1: c.a1, a2: c.a2 })),
          circleRadius: pendantModelData.r,
          minArea: P.minArea,
          minAngle: P.minAngle,
        },
      },
      thumbnail: snapshotThumbnail(),
    });
  }
  canvas.addEventListener('design-snapshot', onDesignSnapshot);

  // The chart is changing: the pendant's inside drains away and its rim
  // stays, until the new pendant flows in (start3DTransition).
  function drainPendant() {
    if (!pendantViewer) return;
    previewGen++;
    flowedIn = false;
    const traced = pendantViewer.traced;
    traced.drain();
    if (perf.on && traced.anim?.phase === 'exit') perf.begin('drain', traced.anim.play.exitMs, () => traced.anim?.phase !== 'exit');
  }

  // What the traced gold needs to know about a mesh besides its triangles.
  function tracedInfo(mesh) {
    const opts = previewOpts();
    return {
      thickness: opts.thickness, edgeRound: mesh.filletR, rimRound: mesh.outerFilletR, rimDrop: opts.outerFilletZ, rimWidth: borderThickness,
      extent: pendantExtent(opts, borderThickness), rimR: 100,
    };
  }

  // Below 1 when a bail reaches past the canvas: the pendant (2D and 3D
  // together) is drawn smaller so all of it fits.
  function viewScale() {
    const fullHalf = (SIZE / 2) / (ASPECT_R - 10) * FIT_R; // model units visible at scale 1
    const reach = pendantExtent(previewOpts(), borderThickness) + 4;
    return Math.min(1, fullHalf / reach);
  }

  function compute3DHalf() {
    const outerR = FIT_R;
    const drawR = ASPECT_R - 10;
    const canvasHalf = SIZE / 2;
    return (canvasHalf / drawR) * outerR / viewScale();
  }

  function update3DCamera() {
    if (!pendantViewer || !pendantModelData) return;
    orbited = false;
    const outerR = FIT_R;
    pendantViewer.fitToRegionExact(compute3DHalf(), outerR);
    pendantViewer.pendantGroup.scale.setScalar(scale3d);
  }

  function ensureViewer() {
    if (!viewerPromise) viewerPromise = createViewer();
    return viewerPromise;
  }

  async function createViewer() {
    const { PendantViewer } = await import('@/modules/three-pendant-viewer');
    const viewer = new PendantViewer(chart3dCanvas, {
      enableControls: false,
      enableEdges: false,
      enableGroundPlane: false,
      enableHDRI: true,
      // 2048x1024 downscale of softbox.hdr: 4.2 MB instead of 14.4 MB
      hdriPath: '/softbox-2k.hdr',
      traced: true,
      pixelLoad: perf.slow,
      background: null,
      roughness: P.roughness,
    });
    viewer.scene.background = null;
    // Pages can tune the gold (e.g. a warmer, less saturated alloy on dark
    // backgrounds) with --pendant-gold on the chart wrapper.
    const gold = getComputedStyle(canvas.parentElement || canvas).getPropertyValue('--pendant-gold').trim();
    if (gold) { try { viewer.traced.setGold(gold); } catch {} }
    const rough = parseFloat(getComputedStyle(canvas.parentElement || canvas).getPropertyValue('--pendant-roughness'));
    if (Number.isFinite(rough)) viewer.traced.setRoughness(rough);

    // The renderer pinned the canvas to its size at creation, so it stopped
    // following the 2D chart when the page resized. Let CSS size it and
    // resize the drawing buffer to match.
    chart3dCanvas.style.width = '';
    chart3dCanvas.style.height = '';
    const fit3D = () => {
      const w = chart3dCanvas.clientWidth, h = chart3dCanvas.clientHeight;
      if (!w || !h) return;
      viewer.renderer.setSize(w, h, false);
      viewer.camera.aspect = w / h;
      viewer.camera.updateProjectionMatrix();
      // It only renders on demand, and a resize clears the canvas.
      viewer.renderOnce();
    };
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(fit3D);
      resizeObserver.observe(chart3dCanvas);
    }

    viewer.traced.setEnvRotation(P.hdriRx, P.hdriRy);

    if (viewer.hdriReady) await viewer.hdriReady;
    viewer.start();
    pendantViewer = viewer;
    // ?capture: expose the viewer so a script can pose the pendant for
    // product stills (tools/capture). No effect otherwise.
    if (urlParams.has('capture')) {
      (window as any).__pendantViewer = viewer;
      (window as any).__THREE = await import('three');
    }
    if (options.orbit) await setupOrbit(viewer);
  }

  // ── Orbit (lab) ────────────────────────────────────────────

  let orbitControls = null;
  let orbited = false;

  function emitCamera() {
    if (!pendantViewer) return;
    const p = pendantViewer.camera.position;
    const len = Math.hypot(p.x, p.y, p.z) || 1;
    window.dispatchEvent(new CustomEvent('pendant-camera', {
      detail: { dir: [p.x / len, p.y / len, p.z / len], orbited },
    }));
  }

  async function setupOrbit(viewer) {
    const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
    const controls = new OrbitControls(viewer.camera, chart3dCanvas);
    controls.enablePan = false;
    controls.enableDamping = false; // renders on demand, no loop needed
    controls.rotateSpeed = 0.6;
    controls.minDistance = 900;
    controls.maxDistance = 4000;
    controls.addEventListener('change', () => {
      if (!orbited) { orbited = true; if (displayState) drawChartState(displayState); }
      viewer.renderOnce();
      emitCamera();
    });
    chart3dCanvas.addEventListener('dblclick', resetView);
    orbitControls = controls;
  }

  function resetView() {
    if (!pendantViewer) return;
    if (pendantModelData) update3DCamera();
    else pendantViewer.fitToRegionExact(compute3DHalf(), FIT_R);
    orbitControls?.update(); // fires 'change', which marks the view orbited
    orbited = false;
    pendantViewer.renderOnce();
    if (displayState) drawChartState(displayState);
    emitCamera();
  }

  // The finished pendant's mesh and distance map, started while the 2D
  // lines are still drawing in. `key` says which pendant and settings it
  // was built for.
  let prepared3d = null;
  let prepared3dFor = null;   // the key of the last pendant prepared: the chart now being presented
  function prepare3D(chords) {
    const key = prepared3dFor = growInKey(chords);
    const ready = ensureViewer()
      .then(() => (prepared3d?.key === key ? requestPreview({ ...outlineParams(chords, false), circleRadius: 100 }) : null))
      .then((res) => res && { res, sdf: pendantViewer.traced.prepare(res.mesh, tracedInfo(res.mesh)) })
      .catch(() => null);
    prepared3d = { key, ready };
  }

  // The gold may set off a little before its outline starts to thicken
  // (options.pourLead), but only with a pendant already built: nothing is
  // on the 2D canvas yet to build one from.
  let pouredKey = null;      // the pendant (growInKey) whose gold has set off ahead of its outline
  function pourAhead() {
    const key = prepared3d?.key;
    if (!key || pouredKey === key) return;
    pouredKey = key;
    start3DTransition(key);
  }

  // `aheadKey`: called before the outline exists, for the pendant prepared under that key.
  async function start3DTransition(aheadKey = null) {
    if (!aheadKey && !pendantModelData?.model) return;
    _3dModelReady = false;
    const gen = ++previewGen;
    // The outline may still be thickening, replacing pendantModelData each frame: the key says whether it is still this pendant.
    const key = aheadKey || growInKey(pendantChords);
    const still = () => (pendantModelData ? growInKey(pendantChords) === key : prepared3dFor === key);
    const version = paramsVersion;
    try {
      await ensureViewer();
      lastBuildWasDraft = false;
      const early = prepared3d && prepared3d.key === key ? await prepared3d.ready : null;
      if (prepared3d?.key === key) prepared3d = null;
      if (aheadKey && !early) {
        // Nothing was ready after all: leave it to the outline, which may already be thickening.
        pouredKey = null;
        if (pendantModelData?.model && still()) start3DTransition();
        return;
      }
      const res = early?.res || await requestPreview(previewParams(false));
      if (!res || gen !== previewGen || !still()) { if (aheadKey) pouredKey = null; return; }

      if (!shown3d) {
        update3DCamera();
        shown3d = true;
        apply3DFade(0.8);
      }
      // Flows in from the rim (the first time, the rim arrives with it).
      flowedIn = false;
      const traced = pendantViewer.traced;
      if (perf.on) {
        traced.onArriving = () => { perf.end('wait'); perf.begin('flow in', 1400); };
      }
      pendantViewer.traced.onArrived = () => {
        if (perf.on) {
          perf.end('flow in');
          perf.note('3D canvas', `${chart3dCanvas.width}px, ${pendantViewer.motionScale < 1 ? `${Math.round(pendantViewer.motionScale * 100)}% while moving` : 'full while moving'}`);
          perf.note('2D canvas', `${canvas.width}px`);
          perf.note('distance map', `${traced.sdfMs.toFixed(0)} ms`);
          perf.report();
        }
        flowedIn = true;
        flowedInAt = performance.now();
        if (displayState) drawChartState(displayState);   // the dot loop keeps redrawing until the outline has faded
      };
      pendantViewer.traced.reveal(res.mesh, tracedInfo(res.mesh), undefined, early?.sdf);
      if (growInId || !pendantModelData) finalLoops = res.loops; else applyPreviewLoops(res.loops);   // not over an outline that is still thickening, or yet to start
      _3dModelReady = true;
      if (displayState) drawChartState(displayState);
      // Settings moved while this was building.
      if (version !== paramsVersion) refreshLivePendant(false);
    } catch (err) {
      console.error('3D transition error:', err);
    }
  }

  // ── Boot ───────────────────────────────────────────────────

  lastViewScale = viewScale();

  if (options.birth) placeBirth(options.birth);
  generateChart();

  // ── Cleanup ────────────────────────────────────────────────


  return { destroy, setParams, setFocus, setBirth, viewer: () => ensureViewer().then(() => pendantViewer), chartHalf: compute3DHalf, lastGrowFrames: () => grownFrames,
    setOutline: (mode) => { outlineMode = mode; if (displayState) drawChartState(displayState); } };

  function placeBirth(b) {
    const set = (id, v) => { (document.getElementById(id) as HTMLSelectElement).value = String(v); };
    set('birth-year', b.year); set('birth-month', b.month);
    updateDayMax();
    set('birth-day', b.day); set('birth-hour', b.hour); set('birth-minute', b.minute);
    selectedLat = b.lat; selectedLon = b.lon;
  }

  function setBirth(b) {
    placeBirth(b);
    generateChart();
    syncURL();
  }

  function destroy() {
    if (animFrameId) cancelAnimationFrame(animFrameId);
    if (spreadAnimId) cancelAnimationFrame(spreadAnimId);
    if (aspectAnimId) cancelAnimationFrame(aspectAnimId);
    if (pendantFadeId) cancelAnimationFrame(pendantFadeId);
    if (expansionAnimId) cancelAnimationFrame(expansionAnimId);
    if (_dotAnimId) cancelAnimationFrame(_dotAnimId);

    canvas.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mouseleave', onMouseLeave);
    canvas.removeEventListener('aspect-hover', onAspectHover);
    tooltip.remove();
    hoverSvg.remove();
    hoverSvgFg.remove();
    stopGrowth(false);
    stopGrowIn();
    resizeObserver?.disconnect();
    canvasResize?.disconnect();
    canvas.parentElement?.style.removeProperty('transform');
    locationInput.removeEventListener('input', onLocationInput);
    locationInput.removeEventListener('blur', onLocationBlur);

    for (const [el, event, handler] of listeners) {
      el.removeEventListener(event, handler);
    }

    canvas.removeEventListener('design-snapshot', onDesignSnapshot);
    themeObserver.disconnect();
    chart3dCanvas.removeEventListener('dblclick', resetView);
    orbitControls?.dispose();
    if (worker) { try { worker.terminate(); } catch {} worker = null; }

    if (pendantViewer) {
      try { pendantViewer.dispose?.(); } catch {}
    }
  }
}
