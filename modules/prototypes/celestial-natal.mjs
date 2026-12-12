import { SphereGeometry } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { offsetToAngle } from './big3-ring.js';

const radius = 9.46, halfSetting = 4.2 / radius, tau = 2 * Math.PI;

function meshData(g) {
  return { vertices: g.attributes.position.array, normals: g.attributes.normal.array, triangles: g.index.array };
}

export async function loadNatalSettings() {
  const loader = new GLTFLoader();
  const [sun, moon] = await Promise.all(['sun', 'moon'].map(async name => {
    const file = await loader.loadAsync('/models/celestial/natal/' + name + '.glb');
    let data;
    file.scene.traverse(part => {
      if (!part.isMesh) return;
      data = meshData(part.geometry);
      part.material.dispose();
      part.geometry.dispose();
    });
    return data;
  }));
  // Both settings end on the same circular section. Use the actual perimeter
  // samples so the moving spans meet the shoulders vertex for vertex.
  const profile = [];
  for (let i = 0; i < sun.vertices.length; i += 3) {
    const [x,y,z] = sun.vertices.subarray(i,i+3);
    if (Math.abs(Math.atan2(y,x) - halfSetting) < 1e-6)
      profile.push(Math.atan2(z, Math.hypot(x,y)-radius));
  }
  profile.sort((a,b) => a-b);
  const asc = meshData(new SphereGeometry(.76, 32, 20).translate(radius, 0, 0));
  return { sun, moon, asc, profile };
}

export function natalBand(sunOffset, moonOffset, profile) {
  const cuts = [];
  for (const offset of [sunOffset, moonOffset]) {
    const centre = ((offsetToAngle(offset) % tau) + tau) % tau;
    for (const turn of [-tau, 0, tau]) {
      const lo = Math.max(0, centre + turn - halfSetting), hi = Math.min(tau, centre + turn + halfSetting);
      if (hi > lo) cuts.push([lo, hi]);
    }
  }
  const points = [], normals = [], indices = [];
  function arc(start, end) {
    if (end <= start) return;
    const rows = Math.ceil((end-start)*30), sides = profile.length;
    const base = points.length/3;
    for (let i = 0; i <= rows; i++) {
      const angle = start + (end-start)*i/rows, c = Math.cos(angle), s = Math.sin(angle);
      for (let j = 0; j < sides; j++) {
        const n = Math.cos(profile[j]), z = Math.sin(profile[j]);
        points.push((radius+.54*n)*c, (radius+.54*n)*s, .54*z);
        normals.push(n*c,n*s,z);
        if (i === rows) continue;
        const a = base+i*sides+j, b = base+i*sides+(j+1)%sides;
        indices.push(a,a+sides,b,b,a+sides,b+sides);
      }
    }
  }
  let start = 0;
  for (const [lo,hi] of cuts.sort((a,b)=>a[0]-b[0])) {
    arc(start,lo);
    start = Math.max(start,hi);
  }
  arc(start,tau);
  return { vertices: new Float32Array(points), normals: new Float32Array(normals), triangles: new Uint32Array(indices) };
}
