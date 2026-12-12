import { TorusGeometry, LatheGeometry, Vector2, BufferGeometry, Float32BufferAttribute } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tau = 2 * Math.PI;
const loop = (radius, wire, arc = tau, segments = 144) => new TorusGeometry(radius, wire, 20, segments, arc);

// Sweep elliptical sections along a polar arc. Independent width and depth
// give the belly a domed face and let the horns narrow in both directions.
function arcBody(start, span, section, subdivisions = 128) {
  const points = [], indices = [], sides = 32;
  for (let i = 0; i <= subdivisions; i++) {
    const t = i / subdivisions, angle = start + span * t;
    const [radius, width, depth] = section(t);
    for (let j = 0; j < sides; j++) {
      const phase = tau * j / sides, r = radius + width * Math.cos(phase);
      points.push(r * Math.cos(angle), r * Math.sin(angle), depth * Math.sin(phase));
      if (i < subdivisions) {
        const a = i * sides + j, b = i * sides + (j + 1) % sides;
        indices.push(a, a + sides, b, b, a + sides, b + sides);
      }
    }
  }
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function ray(angle, root, tip, width) {
  // Rounded spindle with its wider root buried in the circular gallery.
  const points = [], indices = [], sides = 16, rows = 24;
  for (let i = 0; i <= rows; i++) {
    const t = i / rows, r = root + (tip - root) * t;
    const w = width * (1 - 0.77 * t) * Math.sqrt(Math.min(1, (1 - t) * 16));
    for (let j = 0; j < sides; j++) {
      const a = tau * j / sides;
      points.push(r, w * Math.cos(a), w * Math.sin(a));
      if (i < rows) {
        const p = i * sides + j, q = i * sides + (j + 1) % sides;
        indices.push(p, q, p + sides, q, q + sides, p + sides);
      }
    }
  }
  const mesh = new BufferGeometry();
  mesh.setAttribute('position', new Float32BufferAttribute(points, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  return mesh.rotateZ(angle);
}

// All dimensions here are millimetres. The print sizes share a US 7 bore.
export const printSizes = {
  light: { band: 1.4, face: 1.3 },
  medium: { band: 1.6, face: 1.5 },
  heavy: { band: 1.8, face: 1.7 },
};

export function celestialFace(kind) {
  const sun = kind === 'sun';
  const face = sun ? [loop(1.52, 0.31)] : [arcBody(2.46, tau - 1.78, t => {
    // Round each horn over its final 0.38 mm of arc length.
    const endRadius = 0.38;
    const travel = Math.min(t, 1 - t) * 3.04 * (tau - 1.78);
    const cap = Math.sqrt(1 - Math.max(0, 1 - travel / endRadius) ** 2);
    const belly = Math.sin(Math.PI * t) ** 2;
    return [3.04 - 0.68 * belly, (endRadius + 0.58 * belly) * cap,
      (endRadius + 0.22 * belly) * cap];
  }, 320)];
  if (sun) {
    // A gentle shoulder narrows to a hemispherical end on each spoke.
    const endRadius = 0.30, capStart = 3.42;
    const profile = [new Vector2(0.37, 1.52)];
    for (let j = 0; j <= 12; j++) {
      const angle = j * Math.PI / 24;
      profile.push(new Vector2(endRadius * Math.cos(angle), capStart + endRadius * Math.sin(angle)));
    }
    for (let i = 0; i < 12; i++) face.push(new LatheGeometry(profile, 32).rotateZ(i * tau / 12));
  }
  return face;
}

export function ringParts(kind, sideways = false, size = undefined) {
  const sun = kind === 'sun', wire = size ? size.band / 2 : 0.43;
  const radius = size ? 17.32 / 2 + wire : 9, gap = sun ? 0.155 : sideways ? 0 : 0.24;
  const band = loop(radius, wire, tau - 2 * gap).rotateZ(-Math.PI / 2 + gap);
  const face = celestialFace(kind);
  for (const part of face) {
    if (size) {
      // Thicken the relief across the finger without filling the open motif.
      const originalDepth = sun ? 0.74 : 1.2;
      part.scale(1, 1, size.face / originalDepth);
    }
    if (sideways) part.rotateZ(-Math.PI / 2);
    part.rotateX(Math.PI / 2).translate(0, -radius - (sideways ? 0.35 : 0), sun || sideways ? 0 : 1.15);
  }
  return [band, ...face];
}

function pendant() {
  const parts = [arcBody(0, tau, t => {
    const swell = Math.max(0, Math.cos(tau * t + 0.14));
    return [6.8 + 0.45 * swell, 0.24 + 1.32 * swell ** 1.35, 0.28 + 0.37 * swell];
  })];
  for (let i = 0; i < 16; i++) {
    const a = (106 + i * 11.4) * Math.PI / 180;
    parts.push(ray(a, 6.74, 9.1 + 0.42 * (i % 2), 0.20));
  }
  parts.push(loop(0.64, 0.22).rotateX(0.8).translate(0, 7.25, 0));
  parts.push(loop(1, 0.25).scale(0.77, 1.42, 1).rotateY(1.02).translate(0, 8.86, 0.12));
  // Opposing oval links interlock through the bail and up both shoulders.
  for (const sign of [-1, 1]) for (let i = 0; i < 19; i++) {
    const rise = i * 0.63, x = sign * (0.34 + rise * 0.40);
    parts.push(loop(0.44, 0.105, tau, 32).scale(0.62, 1.18, 1)
      .rotateY(i % 2 ? 1.10 : -0.22).rotateZ(-sign * 0.38)
      .translate(x, 9.81 + rise, 0.25));
  }
  return parts;
}

export function celestialMesh(kind, sideways = false, size = undefined) {
  const parts = kind === 'pendant' ? pendant() : ringParts(kind, sideways, size);
  for (const part of parts) part.deleteAttribute('uv');
  const mesh = mergeGeometries(parts);
  parts.forEach(g => g.dispose());
  mesh.computeBoundingBox();
  const bounds = mesh.boundingBox;
  const scale = 9, thickness = (bounds.max.z - bounds.min.z) * scale;
  const top = bounds.max.z * scale;
  mesh.scale(scale, -scale, -scale).translate(0, 0, top);
  return { vertices: mesh.attributes.position.array, normals: mesh.attributes.normal.array,
    triangles: mesh.index.array, thickness };
}
