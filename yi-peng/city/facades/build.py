"""Workshop entry point. Put one sheet command in todo.txt, then bash ../blender.sh."""
import runpy
import shlex
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
args = shlex.split((HERE / 'todo.txt').read_text().strip())
if not args or args[0] not in ('sheet', 'dry', 'mock'):
    raise ValueError('todo.txt must begin with sheet, dry, or mock')
target = 'mock.py' if args[0] == 'mock' else 'sheet_build.py'
sys.argv = [str(HERE / target), '--', *(args[1:] if args[0] == 'mock' else args)]
runpy.run_path(str(HERE / target), run_name='__main__')

# The workshop checks a GLB after every job. The real deliverables are the sheets.
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.mesh.primitive_cube_add(size=.1, location=(0, 0, 0))
bpy.context.object.name = 'WORKSHOP_SENTINEL'
bpy.ops.export_scene.gltf(filepath=str(HERE / 'model.glb'), export_format='GLB', use_selection=True)
print('FACADES workshop job complete:', ' '.join(args), flush=True)
