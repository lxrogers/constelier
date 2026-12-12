import { DataTexture, Mesh, MeshLambertMaterial, PlaneGeometry, RepeatWrapping, SRGBColorSpace, LinearFilter, LinearMipmapLinearFilter } from 'three';

export function createRingSurface() {
  const size = 256, pixels = new Uint8Array(size * size * 4);
  let seed = 17;
  for (let i = 0; i < pixels.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const grain = Math.round((seed / 0x100000000 - 0.5) * 14);
    pixels.set([218 + grain, 207 + grain, 190 + grain, 255], i);
  }
  const texture = new DataTexture(pixels, size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(55, 55);
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  const floor = new Mesh(new PlaneGeometry(4000, 4000), new MeshLambertMaterial({ map: texture }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.visible = false;
  return floor;
}

// Find the resting tilt where the back of the shank and the raised setting
// both touch the table. Model y points toward the setting, z points down.
export function restingPose(vertices: ArrayLike<number>) {
  let low = -0.5, high = 0, angle = 0, floor = 0;
  for (let step = 0; step < 18; step++) {
    angle = (low + high) / 2;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    let front = Infinity, back = Infinity;
    for (let i = 1; i < vertices.length; i += 3) {
      const height = -vertices[i + 1] * cos - vertices[i] * sin;
      if (vertices[i] > 0) front = Math.min(front, height);
      else back = Math.min(back, height);
    }
    floor = Math.min(front, back);
    if (front < back) high = angle;
    else low = angle;
  }
  return { angle, floor };
}
