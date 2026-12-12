# Join a folder of PNG frames (with transparency) into a ProRes 4444 QuickTime
# movie that keeps the transparency, for laying over footage in Final Cut.
#
#   /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P tools/blender/frames_to_mov.py -- <frames folder> <out.mov> [fps]
#
# The frames are f0000.png, f0001.png ... Blender is used only for its built-in
# video encoder; nothing is rendered.
import bpy, sys, os

folder, out = sys.argv[sys.argv.index('--') + 1:][:2]
fps = int(sys.argv[sys.argv.index('--') + 3]) if len(sys.argv) > sys.argv.index('--') + 3 else 24
frames = sorted(f for f in os.listdir(folder) if f.startswith('f') and f.endswith('.png'))
bpy.ops.wm.read_factory_settings(use_empty=True)
width, height = bpy.data.images.load(os.path.join(folder, frames[0])).size
sc = bpy.context.scene
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = width, height, 100
sc.render.fps = fps
sc.frame_start, sc.frame_end = 1, len(frames)
# The frames' own colours, untouched.
sc.view_settings.view_transform = 'Standard'
sc.view_settings.look = 'None'
sc.render.film_transparent = True
editor = sc.sequence_editor_create()
strip = editor.strips.new_image('frames', os.path.join(folder, frames[0]), 1, 1)
for f in frames[1:]:
    strip.elements.append(f)
strip.blend_type = 'ALPHA_OVER'
r = sc.render
r.image_settings.media_type = 'VIDEO'
r.image_settings.file_format = 'FFMPEG'
r.ffmpeg.format = 'QUICKTIME'
r.ffmpeg.codec = 'PRORES'
r.ffmpeg.ffmpeg_prores_profile = '4444'
r.image_settings.color_mode = 'RGBA'        # offered only once the codec is one that can carry transparency
r.filepath = os.path.abspath(out)
r.use_file_extension = False
bpy.ops.render.render(animation=True)
print('MOV', out, len(frames), 'frames', fps, 'fps')
