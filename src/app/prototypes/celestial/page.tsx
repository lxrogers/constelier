'use client';
import { useEffect, useRef, useState } from 'react';
import { VSMShadowMap } from 'three';
import { celestialMesh } from '@/modules/prototypes/celestial.mjs';
import { ContactShadow } from '@/modules/rings/contact-shadow';
import { createRingSurface, restingPose } from './ring-surface';
import defaults from '@/config/pendant-defaults.json';
import './studio.css';

const pieces = { moon: 'Crescent ring', sun: 'Sunburst ring', pendant: 'Eclipse pendant' };
type Piece = keyof typeof pieces;

export default function CelestialStudio() {
  const [piece, select] = useState<Piece>('moon');
  const [sideways, setSideways] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<any>(null);
  const shadow = useRef<ContactShadow | null>(null);
  const surface = useRef<ReturnType<typeof createRingSurface> | null>(null);
  const reset = useRef<() => void>(() => {});

  useEffect(() => {
    let active = true, frame = 0;
    let observer: ResizeObserver;
    const draw = () => {
      if (!frame && active) frame = requestAnimationFrame(() => { frame = 0; viewer.current?.renderOnce(); });
    };
    import('@/modules/three-pendant-viewer').then(async ({ PendantViewer }) => {
      if (!active) return;
      const v = viewer.current = new PendantViewer(host.current, {
        traced: true, hdriPath: '/softbox-2k.hdr', roughness: defaults.roughness,
        enableGroundPlane: false, enableEdges: false, background: 0xf3efe8,
      });
      // The configurator’s silhouette shadow assumes a flat extrusion. Capture
      // the actual relief for the raised ring settings and interlocking chain.
      v.traced.plane.visible = false;
      const contact = shadow.current = new ContactShadow();
      contact.plane.scale.setScalar(12);
      Object.assign(contact.camera, { left: -228, right: 228, top: 228, bottom: -228 });
      contact.camera.updateProjectionMatrix();
      v.scene.add(contact.plane);
      surface.current = createRingSurface();
      v.scene.add(surface.current);
      v.renderer.shadowMap.type = VSMShadowMap;
      v._sideLight2.castShadow = false;
      v._sideLight.shadow.radius = 8;
      v._sideLight.shadow.blurSamples = 12;
      v._sideLight.shadow.mapSize.set(1024, 1024);
      Object.assign(v._sideLight.shadow.camera, { left: -145, right: 145, bottom: -145, top: 145 });
      v._sideLight.shadow.camera.updateProjectionMatrix();
      v.traced.setEnvRotation(defaults.hdriRx, defaults.hdriRy);
      v.controls.enableDamping = false;
      v.controls.enablePan = false;
      v.controls.minDistance = 120;
      v.controls.maxDistance = 1300;
      v.controls.addEventListener('change', draw);
      observer = new ResizeObserver(() => {
        v.resize();
        v.camera.fov = 26 / Math.min(1, Math.max(0.55, v.camera.aspect));
        v.camera.updateProjectionMatrix();
        draw();
      });
      observer.observe(host.current!);
      try { await v.hdriReady; }
      finally { if (!active) v._hdrTexture?.dispose(); }
      if (active) setReady(true);
    }).catch(() => { if (active) setError('The 3D studio could not load. Reload to try again.'); });
    return () => {
      active = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      const v = viewer.current;
      if (v) {
        const floor = surface.current;
        floor?.geometry.dispose();
        floor?.material.map?.dispose();
        floor?.material.dispose();
        surface.current = null;
        v._sideLight.shadow.dispose();
        shadow.current?.dispose();
        shadow.current = null;
        v.controls.dispose();
        v._hdrTexture?.dispose();
        v.dispose();
        v.renderer.domElement.remove();
        viewer.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    const v = viewer.current, pendant = piece === 'pendant';
    const mesh = celestialMesh(piece, piece === 'moon' && sideways);
    const floor = surface.current!;
    const pose = pendant ? { angle: 0, floor: 0 } : restingPose(mesh.vertices);
    v.pendantGroup.rotation.x = Math.PI / 2 + pose.angle;
    floor.position.y = pose.floor - 0.03;
    floor.visible = !pendant;
    shadow.current!.plane.visible = pendant;
    v.renderer.shadowMap.enabled = !pendant;
    v.controls.maxPolarAngle = pendant ? Math.PI : Math.PI * 0.48;
    reset.current = () => {
      v.controls.target.set(0, -mesh.thickness / 2, pendant ? -23 : 6);
      if (pendant) v.camera.position.set(10, 510, 40);
      else v.camera.position.set(sideways || piece === 'sun' ? 10 : 88, 125, 418);
      v.controls.update();
      v.renderOnce();
    };
    reset.current();
    let active = true;
    v.traced.setMesh(mesh, { thickness: mesh.thickness, extent: pendant ? 204 : 95,
      edgeRound: 2, rimRound: 2, rimDrop: 2, rimR: 300, rimWidth: 3,
    }).then(applied => {
      if (!active || !applied) return;
      v.traced.mesh.castShadow = !pendant;
      if (!pendant) { v.renderOnce(); return; }
      const background = v.scene.background;
      v.scene.background = null;
      shadow.current?.update(v.renderer, v.scene, -mesh.thickness - 0.6);
      v.scene.background = background;
      v.renderOnce();
    }).catch(() => { if (active) setError('The model could not be rendered.'); });
    return () => { active = false; };
  }, [ready, piece, sideways]);

  return <main className="celestial-studio">
    <header><h1>Celestial studies</h1><nav aria-label="Jewelry model">
      {(Object.keys(pieces) as Piece[]).map(key => <button key={key} aria-pressed={piece === key} onClick={() => select(key)}>{pieces[key]}</button>)}
    <a href="/prototypes/celestial/natal">Natal ring</a></nav></header>
    <div className="celestial-stage" ref={host} aria-label={pieces[piece] + ' interactive 3D model'} />
    <footer><span role="status">{error || (ready ? 'Drag to orbit · Scroll or pinch to zoom' : 'Loading gold studio…')}</span>
      {piece === 'moon' && <button onClick={() => setSideways(!sideways)}>Moon orientation · {sideways ? 'Sideways' : 'Upright'}</button>}
      <button onClick={() => reset.current()}>Reset view</button>
    </footer>
  </main>;
}
