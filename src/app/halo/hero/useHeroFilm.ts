'use client';
import { useEffect, useRef, useState } from 'react';
import { PENDANT_DEFAULTS } from '@/config/pendant-params';
import type { ChartEngine } from '@/app/chart/chart-engine';
import { HERO_SKIES, type HeroDirector, type Sky } from './hero-director';

// Phones and tablets: a smaller chart drawing and fewer pixels to shade (see
// HeroDirector), since the film keeps the canvas moving the whole time.
const LIGHT = '(max-width: 860px), (pointer: coarse)';
const LIGHT_CHART_PX = 1000;   // the 2D chart's size on those, down from 1400; it is sent to the GPU every frame

// Runs the chart engine on a hidden 2D canvas and a visible 3D one, and hands
// both to the director that films them. Returns the refs to mount them on,
// the sky now showing, and whether the first frame has been drawn.
export function useHeroFilm() {
  const chart = useRef<HTMLCanvasElement>(null), stage = useRef<HTMLCanvasElement>(null);
  const [sky, setSky] = useState<Sky>(HERO_SKIES[0]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false, engine: ChartEngine | null = null, director: HeroDirector | null = null;
    (async () => {
      const query = new URLSearchParams(window.location.search), dev = process.env.NODE_ENV !== 'production';
      // Dev only. /?bake=1: instead of playing, save the 2D chart's animation as frames for the Blender film.
      // /?bake=1&sky=2000,5,13,17,10,37.7749,-122.4194&set=lawrence bakes another birth's chart (year, month, day,
      // hour, minute, latitude, longitude) into tools/blender/film/<set>, leaving the hero's own frames alone.
      // &from=<another sky>&sweep=2600 opens on that sky and sweeps the planets in over that many ms (see the
      // engine's `sweep`), with &wheel=0 for how many extra turns the wheel makes and &turns=moon:3,sun:2 for each
      // planet's extra circuits; &eager=0 holds the lines back until the planets have arrived and spread.
      if (dev && query.has('bake')) {
        const given = (query.get('sky') || '').split(',').map(Number);
        const birth: Sky = given.length === 7 && given.every(Number.isFinite)
          ? { label: '', year: given[0], month: given[1], day: given[2], hour: given[3], minute: given[4], lat: given[5], lon: given[6] }
          : HERO_SKIES[0];
        const start = (query.get('from') || '').split(',').map(Number);
        const sweep = start.length === 7 && start.every(Number.isFinite)
          ? { from: { year: start[0], month: start[1], day: start[2], hour: start[3], minute: start[4], lat: start[5], lon: start[6] }, ms: Number(query.get('sweep')) || 2600, wheel: Number(query.get('wheel') ?? 1), turns: Object.fromEntries((query.get('turns') || 'moon:2,sun:1,mercury:1,venus:1').split(',').map((pair) => pair.split(':')).map(([planet, n]) => [planet, Number(n)])) }
          : undefined;
        const { installBakeClock, bakeChart } = await import('./bake-chart');
        const clock = installBakeClock();
        const { initChartEngine } = await import('@/app/chart/chart-engine');
        if (gone) return;
        // As the hero opens: straight on the first sky, its lines beginning at once (before anything can listen for them).
        let began = false;
        chart.current.addEventListener('aspects-updated', () => { began = true; }, { once: true });
        engine = initChartEngine(chart.current, stage.current, { params: PENDANT_DEFAULTS, urlOverrides: false, syncUrl: false, canvasPx: 2800, growSteps: 48, birth, eagerLines: query.get('eager') !== '0', sweep });
        const status = { frames: 0, done: false };
        (window as any).__bake = status;
        bakeChart(engine, chart.current, clock, began, status, query.get('set') || '');
        return;
      }
      // Dev only. /?grid=1: instead of playing, photograph the eleven other pendants of the last shot's grid.
      if (dev && query.has('grid')) {
        const [{ initChartEngine }, { bakeGrid }] = await Promise.all([import('@/app/chart/chart-engine'), import('./hero-grid')]);
        if (gone) return;
        engine = initChartEngine(chart.current, stage.current, { params: PENDANT_DEFAULTS, urlOverrides: false, syncUrl: false });
        const viewer = await engine.viewer();
        const status = { done: 0, finished: false };
        (window as any).__gridBake = status;
        setReady(true);
        bakeGrid(engine, viewer, chart.current, stage.current, status);
        return;
      }
      // Dev only. /?outlines=1: instead of playing, save each sky's thickening outline as frames (see hero-outlines.ts).
      if (dev && query.has('outlines')) {
        const [{ initChartEngine }, { bakeOutlines, OUTLINE_STEPS }] = await Promise.all([import('@/app/chart/chart-engine'), import('./hero-outlines')]);
        if (gone) return;
        engine = initChartEngine(chart.current, stage.current, { params: PENDANT_DEFAULTS, urlOverrides: false, syncUrl: false, growSteps: OUTLINE_STEPS });
        const status = { done: 0, finished: false, bytes: [] };
        (window as any).__outlineBake = status;
        setReady(true);
        bakeOutlines(engine, chart.current, status);
        return;
      }
      const light = window.matchMedia(LIGHT).matches;
      const [{ initChartEngine }, { HeroDirector }, { OutlineStore }] = await Promise.all([import('@/app/chart/chart-engine'), import('./hero-director'), import('./hero-outlines')]);
      const outlines = new OutlineStore();
      await outlines.load(0);
      outlines.use(0);
      if (gone) return;
      // The first chart's lines start as the engine does, before the 3D viewer and the director are up.
      let lines = false;
      chart.current.addEventListener('aspects-updated', () => { lines = true; }, { once: true });
      engine = initChartEngine(chart.current, stage.current, { params: PENDANT_DEFAULTS, urlOverrides: false, syncUrl: false, canvasPx: light ? LIGHT_CHART_PX : undefined, growFrames: outlines.current,
        // Straight to the first sky, the lines begin with the planets still settling, and the gold sets off just before the lines finish: it is on screen as soon as it can be.
        birth: HERO_SKIES[0], eagerLines: true, pourLead: 250 });
      const viewer = await engine.viewer();
      if (gone) return;
      director = new HeroDirector(engine, viewer, chart.current, stage.current, light);
      director.onChange = (i) => outlines.use(i);
      if (lines) director.linesBegan();
      director.onSky = setSky;
      director.onReady = () => setReady(true);
    })();
    return () => { gone = true; director?.dispose(); engine?.destroy(); };
  }, []);

  return { chart, stage, sky, ready };
}
