"""Bake upright settings and their adjoining shoulders. Requires numpy, scipy, scikit-image, trimesh."""
from pathlib import Path
import numpy as np
import trimesh
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, map_coordinates

OUT = Path(__file__).resolve().parents[2] / "public/models/celestial/natal"
R, WIRE, END = 9.46, 0.54, 4.20
STEP = .065

def blend(a, b, fillet):
    return np.minimum(a, b) - np.maximum(fillet - abs(a - b), 0)**2 / (4 * fillet)

def build(kind):
    # Unwrap the shank into arc length, radial displacement and height.
    # Identical terminal slices on both settings give the moving band matching seams.
    axes = [np.linspace(-END, END, 137), np.arange(-30, 31)*STEP, np.arange(-65, 66)*STEP]
    s, radial, height = np.meshgrid(*axes, indexing='ij', sparse=True)
    tangent = (R + radial)*np.sin(s/R)
    depth = (R + radial)*np.cos(s/R) - R
    sun = kind == 'sun'
    # Ease the circular shank onto the tangent plane as it reaches the ornament.
    reach = 1.5 if sun else 2.38
    taper = np.clip((END - abs(s))/(END - reach), 0, 1)
    taper = taper**3 * (10 - 15*taper + 6*taper**2)
    centre = taper * R * (1/np.cos(s/R) - 1)
    shoulder = np.hypot(radial - centre, height / (1 + .08*taper)) - (WIRE - .12*taper)
    shoulder = np.maximum(shoulder, reach - abs(tangent))
    if sun:
        distance = np.hypot(tangent, height)
        bezel = np.hypot(distance - 1.52, depth) - .31
        branches = shoulder
        for i in range(12):
            if i in (0, 6):
                continue
            a = i*np.pi/6
            along = tangent*np.cos(a) + height*np.sin(a)
            side = height*np.cos(a) - tangent*np.sin(a)
            h = np.clip(along, 1.60, 3.44)
            ray = np.sqrt((along-h)**2 + side**2 + depth**2) - (.33 - .05*(h-1.60)/1.84)
            branches = np.minimum(branches, ray)
        # Keep the entire inner lip circular. The rays and shoulders flow
        # into the outer half of the bezel instead of swelling into its bore.
        joined = blend(bezel, branches, .34)
        weight = np.clip((distance - 1.52)/.34, 0, 1)
        field = bezel + weight**3*(10 - 15*weight + 6*weight**2)*(joined-bezel)
    else:
        # A continuous polar spine gives the polished crescent one highlight
        # along its belly and a true ellipsoidal cap at each end.
        start, end = 2.46 + .38/3.04, 2.46 + 2*np.pi - 1.78 - .38/3.04
        mid = (start + end)/2
        angle = mid + (np.arctan2(height-1.15, tangent) - mid + np.pi) % (2*np.pi) - np.pi
        a = np.clip(angle, start, end)
        belly = np.sin(np.pi*(a-start)/(end-start))**2
        r = 3.04 - .68*belly
        w, d = .38 + .58*belly, .38 + .22*belly
        dx, dz = tangent-r*np.cos(a), height-(1.15+r*np.sin(a))
        motif = (np.sqrt((dx*dx+dz*dz)/(w*w)+(depth/d)**2)-1)*d
        field = blend(motif, shoulder, .38)
    spacing = np.array([a[1]-a[0] for a in axes])
    # Filter at a fixed physical scale. Preserve the exact wire section
    # along the terminal collars that mate with the moving spans.
    filtered = gaussian_filter(field, .08/spacing, mode='nearest')
    collar = np.clip((END-abs(s))/.55, 0, 1)
    field += collar**2*(3-2*collar)*(filtered-field)
    verts, faces, _, _ = marching_cubes(field.astype('f4'), 0, spacing=spacing, allow_degenerate=False)
    grid = (verts/spacing).T
    ds, dn, dz = [map_coordinates(g, grid, order=1, mode='nearest')
                  for g in np.gradient(field, *spacing, edge_order=2)]
    s,n,z = (verts + [a[0] for a in axes]).T
    # Pin boundary sections to the exact circular wire.
    edge = np.abs(np.abs(s)-END) < 1e-4
    factor = WIRE/np.maximum(np.hypot(n[edge],z[edge]),1e-9)
    n[edge] *= factor
    z[edge] *= factor
    a = s/R
    xyz = np.column_stack(((R+n)*np.cos(a),(R+n)*np.sin(a),-z))
    mesh = trimesh.Trimesh(xyz, faces, process=False)
    # The indexing order of the mesher need not match the model frame.
    ix = np.argmax(xyz[:,2])
    if mesh.vertex_normals[ix,2] < 0:
        mesh.invert()
    # Transform the implicit gradient through the cylindrical coordinate
    # mapping. Triangle sizes from marching cubes must not steer reflections.
    ds *= R/(R+n)
    normals = np.column_stack((dn*np.cos(a)-ds*np.sin(a), dn*np.sin(a)+ds*np.cos(a), -dz))
    normals /= np.linalg.norm(normals, axis=1, keepdims=True)
    normals[edge] = np.column_stack((n[edge]*np.cos(a[edge]),n[edge]*np.sin(a[edge]),-z[edge])) / WIRE
    mesh.vertex_normals = normals
    mesh.export(OUT / (kind+'.glb'))
    print(kind, len(faces), 'triangles;', edge.sum(), 'seam vertices')

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for kind in ('sun','moon'):
        build(kind)
