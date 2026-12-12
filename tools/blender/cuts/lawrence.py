# A cut of the film (see "the cut being made" in film.py): Lawrence's pendant,
# in silver, as a vertical film. Everything that makes this cut differ from
# the homepage's film is here, and the Blender working copy (film_scene.py) and
# the Modal render (modal_film.py) both read it.
#
#   Blender -b --factory-startup -P tools/blender/film_scene.py -- --cut lawrence      (the copy to play back)
#   modal run tools/blender/modal_film.py --cut lawrence --width 480 --samples 32      (a quick render)
#
# Its 2D chart (tools/blender/film/lawrence/chart) is baked from the homepage in
# dev. The planets sweep in from another sky, one whose wheel sits about half a
# turn from Lawrence's so the houses swing round once and no more, while the
# planets make whole extra circuits; and the lines are held back until they
# have arrived:
#   /?bake=1&sky=2000,5,13,17,10,37.7749,-122.4194&set=lawrence&from=1999,10,26,17,0,37.7749,-122.4194&sweep=2600&wheel=0&turns=moon:3,sun:2,mercury:2,venus:2,mars:1,jupiter:1,saturn:1&eager=0
import bpy, math
from mathutils import Vector

PENDANT = 'lawrence'        # 13 May 2000, 17:10, San Francisco: tools/blender/film/lawrence
PORTRAIT = True
METAL = 'silver'

# ───────────────────────── the last part, as takes ─────────────────────────
# After the metal has arrived the paper fades away and the pendant floats in
# the dark, turning on the line through its bail under moving lights. That part
# is a run of takes, one after another, each TAKE_S long; the first carries
# straight on from the film's push-in, the rest cut in. (Tried and dropped: a
# macro on the rim, a spiral in, and a crawl across the face.)
#
# A take's camera is given at its start and end: distance, elevation and
# azimuth (degrees), the point looked at (x, y) and the f-number, all in the
# pendant's model units (its rim is 100 from its centre; 87 degrees is nearly
# straight down). `turn` is how far the pendant has turned on its bail axis at
# the start and end (degrees; 0 is flat to the camera's first view).
TAKE_S = 6.0
ZOOM_FROM, ZOOM_MID = 940, 490          # the 2D and the metal: one slow push-in, straight down, between these distances
TAKES = [
    dict(name='A · Push in, straight on',  cam=((490, 87, 270, 0, 0, 60), (200, 87, 270, 0, 0, 22)),          turn=(0, 38)),
    dict(name='B · Low and close',         cam=((300, 16, 235, 0, 0, 64), (250, 16, 305, 0, 0, 64)),          turn=(-55, 55)),
    dict(name='D · Far off in the dark',   cam=((1700, 55, 270, 0, 0, 60), (1150, 55, 270, 0, 0, 60)),        turn=(0, 360)),
]

TIMINGS = dict(
    T_HOLD=1.0,             # the still chart, before its planets set off
    T_SPEED=0.5,            # the 2D chart plays at half its pace: about ten seconds from the planets setting off to the outline thickened
    T_AFTER=0.4,            # the 2D drawing finishes completely; then, a beat later, the metal
    T_STAY=0.4,             # a breath on the finished piece
    T_MELD=0.4,             # during it, the picture dissolves from the flowing metal to the finished piece (there is no cut to hide a swap)
    T_PAN=TAKE_S * len(TAKES),
    T_GRID=0.0,             # no grid
)

# The last part's lights: tall panels standing in a ring round the pendant,
# well back, with nothing overhead. The flat face looks up into the dark and
# stays dark; the rounded edges look sideways into the panels and light up, so
# the rim and every bar are drawn in light. The ring turns, and has gaps and
# warmer and cooler panels in it, so that light runs along the edges; and when
# the pendant turns far enough for its face to catch a panel, the face flashes.
# RING: how far away (metres; the pendant is 0.019 across), how high its middle
# is (degrees above the pendant's plane), each panel's width and height
# (metres), and how fast the ring turns (degrees a second). PANELS: where each
# stands in the ring (degrees), its power (watts) and colour. BACK: the same,
# for a few panels behind the pendant's plane, which only its tilted edges see.
RING = dict(far=0.25, high=30, wide=0.11, tall=0.30, speed=24)
WARM, COOL, WHITE = (1.0, 0.92, 0.80), (0.84, 0.91, 1.0), (1.0, 0.98, 0.95)
PANELS = [(0, 0.10, WARM), (45, 0.05, WHITE), (90, 0.11, COOL), (160, 0.07, WHITE), (205, 0.12, WARM), (250, 0.04, COOL), (315, 0.09, WHITE)]
BACK = dict(far=0.25, high=-32, wide=0.12, tall=0.22, speed=-17)
BACK_PANELS = [(30, 0.08, COOL), (150, 0.06, WARM), (270, 0.08, WHITE)]
SUN_DIMMED, ROOM_DIMMED = 0.10, 0.05     # what the window's sun and the room fall to as those lights come up
FACE_DIMMED = 0.3                        # and the card the flat face mirrors, to this share of itself: a dark face, bright edges
SPACE = (0.018, 0.017, 0.016)            # what is behind the paper once it has faded: near black
FADE = (0.2, 1.8)                        # the paper fades away between these seconds of the last part


def take_at(F, t):
    """Which take time t falls in, and how far through it (0 to 1)."""
    since = max(0.0, t - F.CUT_2)
    i = min(len(TAKES) - 1, int(since / TAKE_S))
    return i, min(1.0, (since - i * TAKE_S) / TAKE_S)


def camera_at(F, t, pitch):
    """Distance, elevation and azimuth (degrees), the point looked at and an
    f-number. F is film.py, for the cut's times (F.CUT_2 ...) and helpers."""
    if t < F.CUT_2:
        # The 2D and the metal: no cuts, the same proportion closer every second, so the push-in looks steady.
        k = t / F.CUT_2
        return dict(dist=ZOOM_FROM * (ZOOM_MID / ZOOM_FROM) ** k, el=87, az=270, tx=0, ty=0, fstop=F.lerp(90, 60, k))
    i, u = take_at(F, t)
    a, b = TAKES[i]['cam']
    k = F.smooth(u) if i else u * (2 - u)      # the first take carries on at the push-in's pace and eases to rest; the others ease both ways
    dist, el, az, tx, ty, fstop = (F.lerp(x, y, k) for x, y in zip(a, b))
    return dict(dist=dist, el=el, az=az, tx=tx, ty=ty, fstop=fstop)


def markers(F):
    return [(take['name'], F.CUT_2 + i * TAKE_S) for i, take in enumerate(TAKES)]


def build(F, stage):
    """The last part's lights, dark until then; a way for the paper to fade; and what is behind it."""
    # The paper can turn clear.
    nt = stage.paper_mat.node_tree
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    clear, mix = nt.nodes.new('ShaderNodeBsdfTransparent'), nt.nodes.new('ShaderNodeMixShader')
    mix.inputs[0].default_value = 0.0
    nt.links.new(out.inputs['Surface'].links[0].from_socket, mix.inputs[1])
    nt.links.new(clear.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    stage.paper_fade = mix.inputs[0]
    # Behind it the camera sees a flat near-black; light and reflections still come from the room.
    nt = bpy.context.scene.world.node_tree
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_WORLD')
    void, path, mix = nt.nodes.new('ShaderNodeBackground'), nt.nodes.new('ShaderNodeLightPath'), nt.nodes.new('ShaderNodeMixShader')
    void.inputs['Color'].default_value = (*SPACE, 1)
    nt.links.new(path.outputs['Is Camera Ray'], mix.inputs[0])
    nt.links.new(out.inputs['Surface'].links[0].from_socket, mix.inputs[1])
    nt.links.new(void.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs['Surface'])
    stage.keyed.append((stage.paper_fade, 'default_value'))
    stage.lights = []
    for ring, panels in ((RING, PANELS), (BACK, BACK_PANELS)):
        for at, power, colour in panels:
            name = 'Panel %d' % (len(stage.lights) + 1)
            data = bpy.data.lights.new(name, 'AREA')
            data.shape, data.size, data.size_y, data.color, data.energy = 'RECTANGLE', ring['wide'], ring['tall'], colour, 0.0
            obj = bpy.data.objects.new(name, data)
            bpy.context.scene.collection.objects.link(obj)
            stage.lights.append((obj, ring, at, power))
            stage.keyed += [(obj, 'location'), (obj, 'rotation_euler'), (data, 'energy')]
    stage.keyed += [(stage.sun.data, 'energy'), (stage.room, 'default_value'), (stage.pendant, 'rotation_euler')]
    stage.sun_full, stage.room_full, stage.card_full = stage.sun.data.energy, stage.room.default_value, stage.card_strength


def animate(F, stage, t):
    u = t - F.CUT_2                         # seconds into the last part
    up = F.smooth(u / 1.2)                  # the window's light gives way to the moving ones over the first second or so
    stage.paper_fade.default_value = F.smooth((u - FADE[0]) / (FADE[1] - FADE[0]))
    stage.sun.data.energy = F.lerp(stage.sun_full, SUN_DIMMED, up)
    stage.room.default_value = F.lerp(stage.room_full, ROOM_DIMMED, up)
    stage.card_strength = F.lerp(stage.card_full, stage.card_full * FACE_DIMMED, up)
    centre = Vector((0, 0, 0))
    for obj, ring, at, power in stage.lights:
        az, high = math.radians(at + ring['speed'] * max(u, 0.0)), math.radians(ring['high'])
        obj.location = Vector((math.cos(high) * math.cos(az), math.cos(high) * math.sin(az), math.sin(high))) * ring['far']
        obj.rotation_euler = (centre - obj.location).to_track_quat('-Z', 'Y').to_euler()     # facing the pendant, its tall side upright
        obj.data.energy = power * up
    # The pendant turns on the line through its bail. In the first take it waits for the paper to go: it would cut through it.
    i, through = take_at(F, t)
    a, b = TAKES[i]['turn']
    k = F.smooth(through) if i else F.smooth((u - FADE[1] * 0.6) / (TAKE_S - FADE[1] * 0.6))
    stage.pendant.rotation_euler = (0, math.radians(F.lerp(a, b, k)) if u > 0 else 0.0, 0)
