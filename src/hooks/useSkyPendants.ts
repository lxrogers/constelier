'use client';

// Drives the homepage's small sky charts: each is a flat drawing that, while
// it is pointed at, has its silver pendant flow in from the rim (the
// configurator's own arrival, drawn by the traced metal shader) and then
// turns to the side as the drawing fades away. Leaving plays the same thing backwards, faster.
//
// Kept light, since the charts are small and there are several:
// - nothing loads until the section is near the screen;
// - one worker builds every mesh, one after another;
// - one small offscreen WebGL canvas draws every card's metal and the frame
//   is copied to the card, instead of a GPU context per card;
// - each pendant's distance map is a quarter the configurator's size;
// - a frame is drawn only while a card is on its way in or out.

import { useEffect, useRef, useState, type RefObject } from 'react';
import { PENDANT_DEFAULTS } from '@/config/pendant-params';
import type { BirthData, Chord } from '@/lib/natal-chords';

export interface SkyChart { ascDeg: number; planets: { key: string; deg: number }[]; chords: Chord[] }

export const SKY_HALF = 160;        // model units from a card's centre to its edge (the pendant's inner circle is 100)
const VIEW_PX = 320;                // CSS px of the shared render; at most twice that in device px
const SDF_PX = 512;                 // the configurator's distance map is 1024
const CAMERA_DIST = 2000;           // as PendantViewer.fitToRegionExact
const IN_MS = 2000, OUT_MS = 650;   // chart to pendant, and back
const FLOW = 0.68;                  // the share of the way in spent flowing
const TURN_AT = 0.28;               // the turn sets off here, while the metal is still flowing in, and has the rest
const TILT = 26;                    // degrees, right edge towards the viewer
const SILVER = '#cdd0d4';           // the dark theme's --pendant-metal
const PLAY = { kind: 'flow', keepRim: true };

// The flat drawing turns in CSS with the same eye distance as the 3D camera, so the two stay in register.
const PERSPECTIVE = `perspective(calc(100cqw * ${CAMERA_DIST / (2 * SKY_HALF)}))`;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Card { p: number; target: number; dirty: boolean; geo: any; sdf: any }

export function useSkyPendants(births: BirthData[], active: number | null, armed: boolean) {
  const [charts, setCharts] = useState<(SkyChart | null)[]>(() => births.map(() => null));
  const tilts = useRef<(HTMLElement | null)[]>([]);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);

  const cards = useRef<Card[]>(births.map(() => ({ p: 0, target: 0, dirty: false, geo: null, sdf: null })));
  const viewer = useRef<any>(null);
  const raf = useRef(0);
  const last = useRef(0);
  const still = useRef(false);

  // Draw card i's metal `at` of the way through its arrival, seen from `tilt` degrees round.
  function render(i: number, at: number, tilt: number) {
    const v = viewer.current, out = canvases.current[i], c = cards.current[i];
    if (!v || !out || !c.geo) return;
    const traced = v.traced;
    // Every card shares the one traced pendant: hand it this card's shape.
    traced.mesh.geometry = c.geo;
    traced.uniforms.uSdf.value = c.sdf;
    if (at < 1) traced.pose('arrive', PLAY, at);
    else { traced.anim = { phase: 'posed' }; traced.settle(); }
    const a = tilt * Math.PI / 180;
    v.camera.position.set(CAMERA_DIST * Math.sin(a), CAMERA_DIST * Math.cos(a), 0);
    v.camera.up.set(0, 0, -1);
    v.camera.lookAt(0, 0, 0);
    v.renderOnce();
    const src: HTMLCanvasElement = v.renderer.domElement;
    if (out.width !== src.width) { out.width = src.width; out.height = src.height; }
    const ctx = out.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
  }

  function apply(i: number) {
    const c = cards.current[i], p = c.p;
    const tiltEl = tilts.current[i], canvas = canvases.current[i];
    // The turn sets off while the metal is still flowing in, and the flat chart fades away under it.
    const turn = easeInOut(clamp01((p - TURN_AT) / (1 - TURN_AT)));
    const tilt = still.current ? 0 : TILT * turn;
    if (tiltEl) {
      tiltEl.style.transform = tilt ? `${PERSPECTIVE} rotateY(${-tilt}deg)` : '';
      tiltEl.style.opacity = c.geo ? String(1 - turn) : '';
    }
    // The rim is there from the first frame of the flow, so it fades up rather than appearing at once.
    if (canvas) canvas.style.opacity = String(c.geo ? clamp01(p / 0.07) : 0);
    if (p > 0) render(i, clamp01(p / FLOW), tilt);
  }

  function kick() {
    if (raf.current) return;
    last.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(64, now - last.current);
      last.current = now;
      let busy = false;
      cards.current.forEach((c, i) => {
        if (c.p === c.target && !c.dirty) return;
        // A card whose pendant is still being built waits at the start for it.
        if (c.target > c.p && c.geo) c.p = Math.min(c.target, c.p + dt / IN_MS);
        else if (c.target < c.p) c.p = Math.max(c.target, c.p - dt / OUT_MS);
        c.dirty = false;
        apply(i);
        if (c.p !== c.target && (c.geo || c.target < c.p)) busy = true;
      });
      raf.current = busy ? requestAnimationFrame(tick) : 0;
    };
    raf.current = requestAnimationFrame(tick);
  }

  useEffect(() => {
    cards.current.forEach((c, i) => { c.target = i === active ? 1 : 0; });
    kick();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  // Once the section is near: work the charts out, then build each one's mesh and distance map.
  useEffect(() => {
    if (!armed) return;
    let dead = false;
    let worker: Worker | null = null;
    still.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const P = PENDANT_DEFAULTS;

    const build = (msg: { id: string }) => new Promise<any>((done) => {
      const w = worker;
      if (!w) return done(null);
      const onMsg = (e: MessageEvent) => {
        if (e.data.id !== msg.id) return;
        w.removeEventListener('message', onMsg);
        done(e.data);
      };
      w.addEventListener('message', onMsg);
      w.postMessage(msg);
    });

    (async () => {
      const [{ chordsForBirth }, { figureForBirth }, { meshOptionsFor, pendantExtent }] = await Promise.all([
        import('@/lib/natal-chords'), import('@/lib/natal-figure'), import('@/modules/pendant-build'),
      ]);
      if (dead) return;
      const found = births.map((b) => {
        try { const f = figureForBirth(b, P.aspects); return { ascDeg: f.ascDeg, planets: f.planets, chords: chordsForBirth(b, P.aspects) }; } catch { return null; }
      });
      setCharts(found);

      const ready = (async () => {
        const { PendantViewer } = await import('@/modules/three-pendant-viewer');
        if (dead) return null;
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = VIEW_PX;
        const v: any = new PendantViewer(canvas, {
          enableControls: false, enableEdges: false, enableGroundPlane: false, traced: true,
          enableHDRI: true, hdriPath: '/softbox-2k.hdr', background: null, roughness: P.roughness, maxPixelRatio: 2,
        });
        v.scene.background = null;
        v.traced.setGold(SILVER);
        // On the dark page the shadow darkens the page; on cream it keeps its usual warm tone.
        v.traced.setShade(document.documentElement.dataset.theme === 'dark' ? '#000000' : null);
        v.traced.setEnvRotation(P.hdriRx, P.hdriRy);
        v.fitToRegionExact(SKY_HALF, 100 + P.borderThickness);
        if (v.hdriReady) await v.hdriReady.catch(() => {});
        if (dead) { v.dispose(); return null; }
        viewer.current = v;
        return v;
      })();

      worker = new Worker(new URL('../app/chart/pendant.worker.ts', import.meta.url), { type: 'module' });
      const meshOpts = meshOptionsFor(P);
      for (let i = 0; i < births.length && !dead; i++) {
        const chords = found[i]?.chords;
        if (!chords?.length) continue;
        const built = await build({
          id: `sky:${i}`, meshOpts,
          params: {
            style: P.outlineStyle, chords, circleRadius: 100, borderThickness: P.borderThickness, expansion: P.lineThickness,
            minArea: P.minArea, minAngle: P.minAngle, filletRadius: P.filletRadius, liquidity: P.liquidity, draft: false,
          },
        } as { id: string });
        const v = await ready;
        if (dead || !v || !built?.mesh) continue;
        const mesh = built.mesh;
        const info = {
          thickness: meshOpts.thickness, edgeRound: mesh.filletR, rimRound: mesh.outerFilletR, rimDrop: meshOpts.outerFilletZ,
          rimWidth: P.borderThickness, extent: pendantExtent(meshOpts, P.borderThickness), rimR: 100,
        };
        const sdf = await v.traced.buildSdf(mesh, info, () => !dead, SDF_PX);
        if (dead || !sdf) continue;
        // Let the traced pendant take the shape in (it sets the sizes it draws by), then keep what it made for this card.
        v.traced.applyGeometry(mesh, info);
        v.traced.applySdf(sdf);
        const c = cards.current[i];
        c.geo = v.traced.mesh.geometry;
        c.sdf = v.traced.uniforms.uSdf.value;
        c.dirty = true;
        kick();
      }
    })();

    return () => {
      dead = true;
      if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; }
      worker?.terminate();
      cards.current.forEach((c) => { c.geo?.dispose(); c.sdf?.dispose(); c.geo = c.sdf = null; });
      viewer.current?.dispose();
      viewer.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [armed]);

  return { charts, tilts, canvases } as {
    charts: (SkyChart | null)[];
    tilts: RefObject<(HTMLElement | null)[]>;
    canvases: RefObject<(HTMLCanvasElement | null)[]>;
  };
}
