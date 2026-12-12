# Open the film's working copy (see film_scene.py) in Blender, looking through
# its camera with the scene's own light, ready to play. While it is open it
# watches the file: when film_scene.py bakes a new one, it loads it and goes
# back to the frame it was on. Anything changed in Blender since the last load
# is first saved as a copy beside it (kept-<date>-<time>.blend).
#
#   /Applications/Blender.app/Contents/MacOS/Blender -P tools/blender/film_view.py -- tools/blender/film/previs/film.blend
import bpy, sys, os, time

path = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
loaded = 0.0        # the file's modified time when it was last loaded

def through_the_camera():
    for window in bpy.context.window_manager.windows:
        for area in window.screen.areas:
            if area.type != 'VIEW_3D':
                continue
            space = area.spaces.active
            space.region_3d.view_perspective = 'CAMERA'
            # Material Preview is the real-time renderer; lit by the scene's own sun and room rather than the viewport's stand-in.
            space.shading.type = 'MATERIAL'
            space.shading.use_scene_lights = space.shading.use_scene_world = True
            space.overlay.show_floor = space.overlay.show_axis_x = space.overlay.show_axis_y = False
    return None

def watch():
    global loaded
    try:
        changed = os.path.getmtime(path)
    except OSError:
        return 1.0
    # A second's grace, so a file still being written is left alone.
    if changed == loaded or time.time() - changed < 1.0:
        return 1.0
    if loaded and bpy.data.is_dirty:
        # Something was changed here since it was loaded. Keep that as a copy beside the film, then take the new one.
        kept = os.path.join(os.path.dirname(path), 'kept-' + time.strftime('%Y-%m-%d-%H%M%S') + '.blend')
        bpy.ops.wm.save_as_mainfile(filepath=kept, copy=True)
        print('film.blend has been rebuilt; what was open, with its changes, is kept as', kept)
    frame = bpy.context.scene.frame_current if loaded else None
    loaded = changed
    bpy.ops.wm.open_mainfile(filepath=path, load_ui=False)     # keep Blender's own window layout
    if frame is not None:
        bpy.context.scene.frame_set(min(frame, bpy.context.scene.frame_end))
    return 1.0

# Loading a file drops ordinary timers, so these are persistent.
bpy.app.timers.register(watch, first_interval=0.2, persistent=True)
bpy.app.timers.register(through_the_camera, first_interval=2.0, persistent=True)
