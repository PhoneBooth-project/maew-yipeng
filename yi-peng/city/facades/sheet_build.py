"""sheet_build.py: models the facade cells and the box of parts and renders the raw pictures; sheet.py puts them together.

    slot="blender -b"
    $slot --factory-startup --python build.py -- sheet                     all 64 cells, day and night (raw pictures into scratch/raw)
    $slot --factory-startup --python build.py -- sheet rows=0,1            two rows; four such runs (0,1 2,3 4,5 6,7) leave the slot free in between, 1 to 2.5 minutes each
    $slot --factory-startup --python build.py -- sheet only=bakery,barber  a few of them again
    $slot --factory-startup --python build.py -- sheet rough               quick look
    $slot --factory-startup --python build.py -- dry                       only build, no pictures: finds faults in 5 seconds
    $slot --factory-startup --python build.py -- parts                     parts.glb
then sheet.py (puts the sheet together) and check.py (the rules).
"""
import json, os, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE))
import bpy, numpy as np
import OpenImageIO as oiio
import bits, cells
from bits import W, H

ARGS = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else ['sheet']
OPT = dict(a.split('=', 1) for a in ARGS if '=' in a); RAW = HERE/'scratch/raw'


def empty():
    for b in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for x in list(b): b.remove(x)


def read(f):
    """channels of a multilayer picture as one array and their names"""
    i = oiio.ImageInput.open(str(f)); s = i.spec(); a = np.asarray(i.read_image(oiio.HALF)).reshape(s.height, s.width, s.nchannels); n = list(s.channelnames); i.close(); return a, n


PITCH, SIDE, ROW, PX, PY = 5., .5, 8, 512, 410               # cells stand in a line, one metre of plain wall between them; eight in one picture


def sheet():
    rough = 'rough' in ARGS; only = OPT['only'].split(',') if 'only' in OPT else [n for r in OPT['rows'].split(',') for n in cells.ROWS[int(r)][1].split()] if 'rows' in OPT else None; ss = int(OPT.get('ss', 1 if rough else 2)); smp = int(OPT.get('samples', 48 if rough else 80)); t0 = time.time()
    empty(); s = bpy.context.scene; coll = bpy.data.collections.new('Cells'); s.collection.children.link(coll); RAW.mkdir(parents=True, exist_ok=True); cam = bits.stage(coll); todo = []; info = {}
    for i, (n, f) in enumerate(cells.NAMES):
        if only and n not in only: continue
        c = bits.Cell(n, i, 'ground' if f == 'ground' else 'any'); getattr(cells, n)(c); k = len(todo); c.build(coll, k*PITCH); todo.append((n, sum(len(q) for q in c.N))); info[n] = dict(deep=round(c.deep, 2), front=round(c.front, 2), faces=todo[-1][1], supersample=ss, samples=smp)
    for o in bpy.data.objects:
        if o.type == 'LIGHT': o.visible_camera = False
    # black boards between the cells, only at night: no lamp reaches its neighbour
    me = bpy.data.meshes.new('Boards'); V = [(k*PITCH-SIDE, y, z) for k in range(len(todo)+1) for y, z in ((-6, -1), (-.02, -1), (-.02, 7), (-6, 7))]; me.from_pydata(V, [], [(4*k, 4*k+1, 4*k+2, 4*k+3) for k in range(len(todo)+1)]); me.materials.append(bits.material('black')); boards = bpy.data.objects.new('Boards', me); coll.objects.link(boards)
    print('FACADES built', len(todo), 'cells', sum(t[1] for t in todo), 'faces', round(time.time()-t0, 1), 's', flush=True)
    r = s.render; s.cycles.use_denoising = OPT.get('denoise', 'gpu') != 'off'; s.cycles.denoising_use_gpu = OPT.get('denoise', 'gpu') == 'gpu'; s.cycles.denoising_prefilter = 'FAST'; r.resolution_percentage = 100; r.resolution_y = PY*ss; r.pixel_aspect_x, r.pixel_aspect_y = (W/H)/(PX/PY), 1.; s.cycles.samples = smp; r.image_settings.file_format = 'OPEN_EXR_MULTILAYER'; r.image_settings.color_depth = '16'; r.image_settings.exr_codec = 'NONE'
    for night in (False, True):
        bits.set_hour(night); bits.sky(not night); boards.hide_render = not night; t1 = time.time()
        for j in range(0, len(todo), ROW):
            part = todo[j:j+ROW]; w = len(part)*PITCH; r.resolution_x = round(w*128)*ss; cam.data.ortho_scale = w; cam.location = (j*PITCH-SIDE+w/2, -20, H/2); f = RAW/f'row-{os.getpid()}.exr'; r.filepath = str(f); bpy.ops.render.render(write_still=True); a, names = read(f)
            for k, (n, _) in enumerate(part):
                x = round((k*PITCH+SIDE)*128)*ss; q = a[:, x:x+PX*ss]
                def ch(*e): v = np.stack([q[:, :, next(i for i, c in enumerate(names) if c.endswith(t))] for t in e], -1).astype('f4'); return v.reshape(PY, ss, PX, ss, -1).mean((1, 3)).astype('f2')
                if night: np.savez(RAW/f'{n}.night.npz', rgb=ch('Combined.R', 'Combined.G', 'Combined.B'))
                else: np.savez(RAW/f'{n}.day.npz', rgb=ch('Combined.R', 'Combined.G', 'Combined.B'), alb=ch('DiffCol.R', 'DiffCol.G', 'DiffCol.B'), mask=ch('mask.X')[..., 0], ao=ch('AO.R')[..., 0], depth=ch('depth.X')[..., 0])
        print('FACADES', 'night' if night else 'day', len(todo), 'cells', round(time.time()-t1, 1), 's', flush=True)
    f.replace(RAW/'row-last.exr'); d = RAW/'info.json'; old = json.loads(d.read_text()) if d.exists() else {}; old.update(info); d.write_text(json.dumps(old, indent=1)); print('FACADES done', round(time.time()-t0, 1), 's', flush=True)


def dry():
    import traceback; t0 = time.time(); empty(); coll = bpy.data.collections.new('Dry'); bpy.context.scene.collection.children.link(coll); bad = 0
    for i, (n, f) in enumerate(cells.NAMES):
        try: c = bits.Cell(n, i, 'ground' if f == 'ground' else 'any'); getattr(cells, n)(c); c.build(coll, i*PITCH); print('%5.1f %-22s %6d faces  back %.2f  front %.2f' % (time.time()-t0, n, sum(len(q) for q in c.N), c.deep, c.front), flush=True)
        except Exception as e: bad += 1; print('FAIL', n, repr(e)); print('\n'.join(traceback.format_exc().splitlines()[-7:]))
    print('dry run,', bad, 'faults')
    if bad: raise RuntimeError(f'{bad} facade cells failed the dry build')


if 'dry' in ARGS: dry()
if 'sheet' in ARGS: sheet()
if 'parts' in ARGS: import parts; parts.main(OPT)
