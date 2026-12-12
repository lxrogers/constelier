# The hero film (film.py) as one Blender file to play back and rework by hand.
#
# film.py builds each frame as it renders it: the chart on the paper, the
# flowing metal and the camera are all worked out from the frame's time. This
# bakes all of that onto the timeline instead, so the film plays in the
# viewport and the camera can be moved with ordinary keyframes.
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/film_scene.py -- --cut lawrence
#   /Applications/Blender.app/Contents/MacOS/Blender -P tools/blender/film_view.py -- tools/blender/film/previs/film.blend
#
#   --cut      which cut of the film (tools/blender/cuts/<name>.py; default lawrence). "hero" is the homepage's own.
#   --out      the .blend to write (default tools/blender/film/previs/film.blend)
#   --grid     resolution of the flowing metal (default 224; film.py renders at 768)
#   --every    bake the flowing metal every Nth frame and hold it in between (default 1)
#   --flat     merge the flowing metal's faces that lie within this many degrees of flat (default 0: keep every triangle; 1 makes a smaller file but roughens the edges)
#   --chart    width in pixels of the chart frames on the paper (default 1024; the film uses 2800)
#   --preview  also render the working copy to this MP4 with the real-time renderer (a rough look, in seconds a frame less than Cycles)
#   --preview-from   start that preview this many seconds in
#
# The film itself is not changed here: its pendant, format, metal, timings and
# camera all come from the cut's file, which the Modal render reads too. This
# is a lighter copy of it for watching a change straight away; nothing in it
# is meant to be edited by hand, and the next bake replaces it.
#
# What is on the timeline (24 frames a second, markers at the cuts):
#   Camera          a location key on every frame. It always looks at
#   Camera target   an empty keyed the same way; focus follows it.
#   Flow            one mesh per frame of the metal arriving, each shown for its frame.
#   Pendant, n00..  the finished pieces, shown from their shots on.
#   and whatever the cut itself moves (its lights, the room's brightness, the pendant turning).
# The card that the metal's flat face mirrors follows the camera by itself.
#
# Needs scipy and scikit-image for Blender's Python, in tools/blender/.pylibs:
#   /Applications/Blender.app/Contents/Resources/5.3/python/bin/python3.13 -m pip install --target tools/blender/.pylibs scipy scikit-image
#   (then delete the numpy it brings along; Blender has its own)
import bpy, sys, os, math, argparse, shutil, time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.environ.setdefault('FILM_PYLIBS', os.path.join(HERE, '.pylibs'))
# film.py reads its cut as it is imported, so it is picked out of the arguments first.
CUT = sys.argv[sys.argv.index('--cut') + 1] if '--cut' in sys.argv else 'lawrence'
os.environ['FILM_CUT'] = '' if CUT == 'hero' else CUT
if '--cut' in sys.argv:        # and taken back out, so film.py does not read it a second way
    i = sys.argv.index('--cut')
    del sys.argv[i:i + 2]
import film as F
import render as R
from render import MM
from mathutils import Vector

FPS = F.FPS

def first_frame(t):
    """The first frame at or after time t."""
    return int(math.ceil(t * FPS - 1e-6))

def show_between(obj, start, end):
    """Key an object visible on frames start..end-1 only (viewport and render)."""
    for frame, hidden in ((0, start > 0), (start, False), (end, True)):
        if frame > bpy.context.scene.frame_end:
            continue
        obj.hide_viewport = obj.hide_render = hidden
        obj.keyframe_insert('hide_viewport', frame=frame)
        obj.keyframe_insert('hide_render', frame=frame)

def lighten(obj, flat_deg):
    """Merge a mesh's flat stretches into single faces: the marched metal is cut
    into far more triangles than the viewport needs, most of them on its flat
    faces and straight walls. Its rounded edges are left as they are."""
    if flat_deg <= 0:
        return
    merge = obj.modifiers.new('Merge flats', 'DECIMATE')
    merge.decimate_type, merge.angle_limit = 'DISSOLVE', math.radians(flat_deg)
    # Normals weighted by face area, so a big flat face stays flat right up to its rounded edge.
    weigh = obj.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    weigh.keep_sharp, weigh.weight = False, 100
    dg = bpy.context.evaluated_depsgraph_get()
    old = obj.data
    obj.data = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    obj.modifiers.clear()
    bpy.data.meshes.remove(old)

def reflection_probe(stage):
    """The real-time viewport only mirrors what is on screen, and the card the
    metal's face reflects never is. A probe at the pendant captures the card
    and the room for it. (Cycles ignores it.)"""
    probe = R.link(bpy.data.objects.new('Reflections', bpy.data.lightprobes.new('Reflections', 'SPHERE')))
    probe.location = (0, 0, stage.half_mm * MM + 0.0005)
    probe.data.influence_type, probe.data.influence_distance = 'ELIPSOID', 0.06
    probe.data.clip_start, probe.data.clip_end = 0.0002, 20
    probe.hide_select = True
    return probe

def chart_sequence(folder, C, frames, width):
    """One small image per film frame of the chart as it stands then (c0001.png is
    frame 0), so the paper can play it as an ordinary image sequence."""
    from PIL import Image
    os.makedirs(folder, exist_ok=True)
    made = {}
    for f in range(frames):
        at = (F.chart_time(f / FPS, C['marks']) - C['times'][0]) / C['stepMs']
        i = int(min(len(C['times']) - 1, max(0, round(at))))
        dst = os.path.join(folder, 'c%04d.png' % (f + 1))
        if os.path.exists(dst):
            os.remove(dst)
        if i in made:
            os.link(made[i], dst)               # the same moment of the chart: one file, two names
        else:
            Image.open(os.path.join(F.FILM, 'chart', 'f%04d.png' % i)).resize((width, width), Image.LANCZOS).save(dst)
            made[i] = dst
    return os.path.join(folder, 'c0001.png')

def card_rig(stage, cam, dist_mm=300, strength=1.5):
    """The card the gold's flat face mirrors back to the camera, kept where the
    camera's reflection looks as the camera moves (film.py rebuilds it for each
    frame; here drivers do it)."""
    P, unit = stage.P, stage.unit
    h, D = stage.half_mm * MM, dist_mm * MM
    face = P['extent'] * 2 * unit
    card = R.mirror_card(cam, (0, 0, stage.half_mm), (0, 0, 1), dist_mm, (460, 460), strength, color=(1.0, 0.97, 0.92),
                         lo=0.5, roll=math.radians(150), span=1.4, face=face)
    aim = R.link(bpy.data.objects.new('Card aim', None))
    aim.location = (0, 0, h)
    aim.empty_display_size = 0.001
    holder = R.link(bpy.data.objects.new('Card holder', None))
    holder.empty_display_size = 0.001
    track = holder.constraints.new('TRACK_TO')
    track.target, track.track_axis, track.up_axis = aim, 'TRACK_NEGATIVE_Z', 'UP_Y'
    card.parent = holder
    card.location = (0, 0, 0)
    card.rotation_euler = (0, 0, math.radians(150))
    aim.hide_viewport = holder.hide_viewport = True
    aim.hide_select = holder.hide_select = card.hide_select = True

    def camera_vars(driver):
        for name, axis in (('cx', 'LOC_X'), ('cy', 'LOC_Y'), ('cz', 'LOC_Z')):
            v = driver.variables.new()
            v.name, v.type = name, 'TRANSFORMS'
            v.targets[0].id, v.targets[0].transform_type, v.targets[0].transform_space = cam, axis, 'WORLD_SPACE'
    # The camera mirrored in the face looks through the face's centre; the card sits that way, D beyond it.
    away = 'sqrt(cx*cx+cy*cy+(cz-%r)*(cz-%r))' % (h, h)
    for i, expr in enumerate(('-%r*cx/%s' % (D, away), '-%r*cy/%s' % (D, away), '%r+%r*(cz-%r)/%s' % (h, D, h, away))):
        d = holder.driver_add('location', i).driver
        camera_vars(d)
        d.expression = expr
    # Its gradient is drawn in units of the patch the face mirrors, which grows as the camera comes closer.
    mapping = next(n for n in card.material_slots[0].material.node_tree.nodes if n.type == 'MAPPING')
    for i in range(3):
        d = mapping.inputs['Scale'].driver_add('default_value', i).driver
        v = d.variables.new()
        v.name, v.type = 'd', 'LOC_DIFF'
        v.targets[0].id, v.targets[1].id = cam, aim
        d.expression = 'd/(%r*(%r+d))' % (face * MM, D)
    return card

def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join(HERE, 'film', 'previs', 'film.blend'))
    ap.add_argument('--grid', type=int, default=224)
    ap.add_argument('--every', type=int, default=1)
    ap.add_argument('--flat', type=float, default=0.0)
    ap.add_argument('--chart', type=int, default=1024)
    ap.add_argument('--preview', default='', help='also render the working copy to this MP4 with the real-time renderer')
    ap.add_argument('--preview-from', type=float, default=0.0, help='start that preview this many seconds in')
    a = ap.parse_args(argv)
    began = time.time()
    folder = os.path.dirname(os.path.abspath(a.out))
    os.makedirs(folder, exist_ok=True)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    R.setup_render(100, 64)
    sc = bpy.context.scene
    sc.cycles.caustics_reflective = False
    sc.render.resolution_x, sc.render.resolution_y = (1080, 1920) if F.cut('PORTRAIT', False) else (1920, 1080)
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 0, F.FRAMES - 1
    sc.sync_mode = 'FRAME_DROP'              # keep to real time when the viewport cannot
    stage = F.Stage(argparse.Namespace(exposure=0.0, grid=a.grid))
    P, C, unit = stage.P, stage.C, stage.unit
    stage.gold.name = F.cut('METAL', 'gold').capitalize()
    cut1, cut2, cut3 = (first_frame(t) for t in (F.CUT_1, F.CUT_2, F.CUT_3))
    flow0 = first_frame(F.FLOW_AT)
    edit = bpy.context.preferences.edit

    # The chart on the paper: an image sequence, one image per frame.
    ta, tb = stage.paper['frames']
    ta.image = bpy.data.images.load(chart_sequence(os.path.join(folder, 'chart'), C, F.FRAMES, a.chart))
    ta.image.source = 'SEQUENCE'
    ta.image_user.frame_start, ta.image_user.frame_offset, ta.image_user.frame_duration = 0, 0, F.FRAMES
    ta.image_user.use_auto_refresh = True
    for sock in stage.paper['mixes']:
        sock.default_value = 0.0             # film.py blends two chart frames; one is enough here
    print('CHART in %.1fs' % (time.time() - began), flush=True)

    # The finished pieces, and the other charts' ink, from their shots on.
    edit.keyframe_new_interpolation_type = 'CONSTANT'
    # Where the render dissolves from the flowing metal to the finished piece (T_MELD), this copy simply swaps them half-way.
    swap = first_frame(F.CUT_2 - F.T_MELD / 2)
    show_between(stage.pendant, swap, F.FRAMES)
    for o in stage.others:
        show_between(o, cut3, F.FRAMES)
    for frame, value in ((0, 0.0), (cut3, 1.0))[:2 if cut3 < F.FRAMES else 1]:
        stage.paper['grid'].default_value = value
        stage.paper['grid'].keyframe_insert('default_value', frame=frame)

    # The gold arriving: one mesh for each frame.
    flow = bpy.data.collections.new('Flow')
    sc.collection.children.link(flow)
    fields = F.outline_fields(P, a.grid)
    frames = list(range(flow0, swap, a.every))
    triangles = 0
    for n, f in enumerate(frames):
        state = F.flow_at(f / FPS)
        try:
            mesh = state and F.flow_mesh(P, fields, state)
        except ValueError:                   # the first drop is smaller than this grid can hold: no metal yet
            mesh = None
        if not mesh:
            continue
        verts, faces, normals = mesh
        o = F.metal_object('Flow.%04d' % f, verts * unit * MM, faces, normals, stage.gold)
        lighten(o, a.flat)
        sc.collection.objects.unlink(o)
        flow.objects.link(o)
        show_between(o, f, frames[n + 1] if n + 1 < len(frames) else swap)
        triangles += len(o.data.polygons)
        if n % 20 == 0:
            print('FLOW frame %d (%d of %d), %d triangles, %.0fs' % (f, n + 1, len(frames), len(o.data.polygons), time.time() - began), flush=True)

    # The camera: exactly the cut's, a key on every frame. It looks at an empty, which focus follows.
    cam = stage.camera
    target = R.link(bpy.data.objects.new('Camera target', None))
    target.empty_display_type, target.empty_display_size = 'SPHERE', 0.0006
    track = cam.constraints.new('TRACK_TO')
    track.target, track.track_axis, track.up_axis = target, 'TRACK_NEGATIVE_Z', 'UP_Y'
    cam.data.dof.focus_object = target
    edit.keyframe_new_interpolation_type = 'LINEAR'
    face = []                                # how bright the card the flat face mirrors is, frame by frame
    for f in range(F.FRAMES):
        c = F.camera(f / FPS, stage.pitch)
        el, az = math.radians(c['el']), math.radians(c['az'])
        at = Vector((c['tx'], c['ty'], 0)) * unit * MM
        cam.location = at + Vector((math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el))) * c['dist'] * unit * MM
        target.location = at
        cam.data.dof.aperture_fstop = c['fstop']
        cam.keyframe_insert('location', frame=f)
        target.keyframe_insert('location', frame=f)
        cam.data.keyframe_insert('dof.aperture_fstop', frame=f)
        # Whatever else the cut moves (its lights, the pendant turning...): the same, a key on every frame.
        if hasattr(F.CUT, 'animate'):
            F.CUT.animate(F, stage, f / FPS)
            for block, prop in stage.keyed:
                block.keyframe_insert(prop, frame=f)
        face.append(stage.card_strength)
    marks = [('Chart', 0), ('Lines', first_frame(F.LINES_AT)), ('Metal', flow0)]
    marks += [(name, first_frame(at)) for name, at in F.CUT.markers(F)] if hasattr(F.CUT, 'markers') else [('Close-up', cut1), ('Pan', cut2), ('Grid', cut3)]
    for name, frame in marks:
        if frame < F.FRAMES:
            sc.timeline_markers.new(name, frame=frame)

    sc.frame_set(0)
    card = card_rig(stage, cam, strength=face[0])
    glow = next(n for n in card.material_slots[0].material.node_tree.nodes if n.type == 'EMISSION').inputs['Strength']
    for f, strength in enumerate(face):
        glow.default_value = strength
        glow.keyframe_insert('default_value', frame=f)
    card.visible_camera = True          # the probe sees as a camera does; the card is far out of every shot's frame
    reflection_probe(stage)
    sc.frame_set(cut2 + 24)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a.out))
    print('SAVED %s: %d frames, cuts at %d, %d, %d; %d flow meshes, %d triangles; %.0fs' % (a.out, F.FRAMES, cut1, cut2, cut3, len(flow.objects), triangles, time.time() - began), flush=True)
    if a.preview:
        sc.render.engine = 'BLENDER_EEVEE'
        sc.eevee.taa_render_samples = 8
        sc.render.resolution_percentage = 45
        sc.frame_start = first_frame(a.preview_from)
        sc.render.image_settings.media_type = 'VIDEO'
        sc.render.image_settings.file_format = 'FFMPEG'
        sc.render.ffmpeg.format, sc.render.ffmpeg.codec, sc.render.ffmpeg.constant_rate_factor = 'MPEG4', 'H264', 'HIGH'
        sc.render.filepath = os.path.abspath(a.preview)
        bpy.ops.render.render(animation=True)
        print('PREVIEW %s in %.0fs' % (a.preview, time.time() - began), flush=True)

if __name__ == '__main__':
    main()
