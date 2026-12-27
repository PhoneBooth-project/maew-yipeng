"""check.py: the rules of the brief in numbers. Prints one line per rule and ends with an error if one is broken.

    uv run --quiet --no-project --with numpy --with pillow python check.py
"""
import json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent; PX, PY = 512, 410; bad = []
NAMES = '''shutter_grey shutter_green shutter_half_open folding_steel_gate folding_teak_doors shutter_two_small garage_gate plain_door_and_window
noodle_shop coffee_glass coffee_teak grocery fruit_stall bakery bar_restaurant_open convenience_glass
massage laundry_machines motorbike_rental tour_desk pharmacy tailor_clothes barber bookshop_gifts
guesthouse_lobby hotel_glass_lobby house_porch garden_wall_with_gate teak_house_ground office_glass clinic blank_wall_meters
windows_three_ac windows_grille balcony_steel_rail balcony_plants vent_blocks_window louvre_glass teak_shutters closed_wall_ac
hotel_balcony hotel_window glass_big french_windows brick_arch office_band balcony_concrete laundry_line
teak_boards_window teak_boards teak_balcony school_corridor school_windows temple_wall_window temple_wall temple_door
plaster_blank plaster_stained plaster_pipe_ac brick_bare block_wall corrugated_wall small_window painted_two_tone'''.split()
PARTS = '''AWNING_STRIPE AWNING_PLAIN AWNING_ROLL CANOPY CANOPY_TILES BALCONY_STEEL BALCONY_CONCRETE BALCONY_TEAK AC_UNIT SIGN_FLAT SIGN_BLADE LANTERN_LANNA
WATER_TANK_STEEL WATER_TANK_BLUE DISH ROOF_HUT PLANT_BIG PLANT_ROW BENCH_TABLE'''.split()


def rule(ok, text):
    print(('ok    ' if ok else 'WRONG ')+text); ok or bad.append(text); return ok


def kb(f): return (HERE/f).stat().st_size/1000


# ---------------------------------------------------------------- names
cells = json.loads((HERE/'cells.json').read_text()); names = [c['name'] for c in cells]
rule(names == NAMES, f'64 names in the order of the brief ({len(names)})')
rule(all(set(c) >= {'name', 'floor', 'depth'} and c['floor'] in ('ground', 'upper', 'any') and 0 <= c['depth'] <= 2 for c in cells), 'every cell has floor and depth; deepest %.2f m (%s)' % max((c['depth'], c['name']) for c in cells))
rule(all(c['floor'] == 'ground' for c in cells[:32]) and all(c['floor'] == 'upper' for c in cells[32:48]), 'rows 0 to 3 are ground floors, rows 4 and 5 upper floors')

# ---------------------------------------------------------------- sizes
for f, size, limit in (('colour.webp', (4096, 3280), 2000), ('colour-half.webp', (2048, 1640), 600), ('light.webp', (4096, 3280), 700), ('light-half.webp', (2048, 1640), 250), ('mask.webp', (4096, 3280), 400), ('mask-half.webp', (2048, 1640), 150), ('depth-half.webp', (2048, 1640), 300)):
    im = Image.open(HERE/f); rule(im.size == size and kb(f) < limit, f'{f} {im.size[0]} x {im.size[1]}, {kb(f):.0f} kB of {limit}')
C = np.asarray(Image.open(HERE/'colour.webp').convert('RGBA')).astype('f4'); L = np.asarray(Image.open(HERE/'light.webp').convert('RGB')).astype('f4')
at = lambda A, i: A[(i//8)*PY:(i//8+1)*PY, (i % 8)*PX:(i % 8+1)*PX]

# ---------------------------------------------------------------- the borders: what stands beside or above must join
plaster = [i for i, n in enumerate(NAMES) if at(C, i)[60:340, 2:10, 3].mean() > 200]                                 # cells with a plaster pilaster
worst = (0, '')
for group in ([i for i in plaster if cells[i]['floor'] == 'ground'], [i for i in plaster if cells[i]['floor'] != 'ground']):          # ground floors stand beside ground floors
    ref = np.median([at(C, i)[70:330, 1:7, :3].mean((0, 1)) for i in group], 0); worst = max([worst]+[(max(abs(at(C, i)[70:330, s, :3].mean((0, 1))-ref).max() for s in (slice(1, 7), slice(-7, -1))), NAMES[i]) for i in group])
rule(worst[0] < 5, f'{len(plaster)} plaster cells: pilasters alike within {worst[0]:.1f} of 255 ({worst[1]})')
top = [at(C, i)[2:20, 60:450, :3].mean((0, 1)) for i in plaster]; m = np.median(top, 0); worst = max((abs(t-m).max(), NAMES[i]) for t, i in zip(top, plaster)); rule(worst[0] < 8, f'floor band alike within {worst[0]:.1f} of 255 ({worst[1]})')


def line(i, rows):
    """row where the brightness changes most at the pilaster-free part next to the left border: the edge of the floor band, or of the step"""
    a = at(C, i)[rows, 14:40, :3].mean((1, 2)); return rows.start+int(np.argmax(abs(np.diff(a))))


band = round((3.2-3.02)/3.2*PY); step = PY-round(.10/3.2*PY); hits = []
for i, c in enumerate(cells):
    a = at(C, i)[:, 60:450, :3].mean((1, 2)); d = abs(np.diff(a)); hits.append(d[band-3:band+3].max() > max(4, .5*d[band-9:band+9].max()))
rule(all(hits), f'lower edge of the floor band at {band} px in {sum(hits)} of 64 cells'+('' if all(hits) else ': not found in '+', '.join(n for n, h in zip(NAMES, hits) if not h)))
hits = [abs(int(np.argmax(abs(np.diff(at(C, i)[step-8:step+8, 1:11, :3].mean((1, 2))))))+step-8-step) <= 3 for i in range(32)]; rule(all(hits), f'step of the ground floors at {step} px in {sum(hits)} of 32 cells'+('' if all(hits) else ': not found in '+', '.join(n for n, h in zip(NAMES, hits) if not h)))
jump = max((abs(at(C, i)[:, :3, :3].mean(1)-at(C, i)[:, -3:, :3].mean(1))[30:PY-20].max(), NAMES[i]) for i in range(64)); rule(jump[0] < 45, f'left and right edge of one cell alike within {jump[0]:.0f} of 255 ({jump[1]})')

# ---------------------------------------------------------------- the light stays inside
edge = max((max(at(L, i)[:, :2].max(), at(L, i)[:, -2:].max(), at(L, i)[:2].max(), 0 if cells[i]['floor'] == 'ground' else at(L, i)[-2:].max()), NAMES[i]) for i in range(64)); rule(edge[0] <= 10, f'light at the borders at most {edge[0]:.0f} of 255 ({edge[1]})')
lit = {n: float((at(L, i).max(-1) > 90).mean()) for i, n in enumerate(NAMES)}; none = [n for n in NAMES[32:48]+['teak_boards_window', 'teak_balcony', 'school_corridor', 'school_windows', 'temple_wall_window', 'small_window'] if lit[n] < .012]; rule(not none, 'every upper cell with a window has a light'+(': missing '+', '.join(none) if none else ''))
dark = [n for n in ('plaster_blank', 'plaster_stained', 'plaster_pipe_ac', 'brick_bare', 'block_wall', 'corrugated_wall', 'painted_two_tone', 'teak_boards', 'shutter_grey', 'shutter_green') if at(L, NAMES.index(n)).max() > 12]; rule(not dark, 'walls without a window stay dark'+(': '+', '.join(dark) if dark else ''))
mask = {n: float((at(C, i)[..., 3] > 128).mean()) for i, n in enumerate(NAMES)}; rule(mask['plaster_blank'] > .98 and mask['brick_bare'] < .12 and mask['corrugated_wall'] < .1, f"tint mask: plaster_blank {mask['plaster_blank']:.2f}, brick_bare {mask['brick_bare']:.2f}, corrugated_wall {mask['corrugated_wall']:.2f}")
M = np.asarray(Image.open(HERE/'mask.webp').convert('L')).astype('f4'); rule(abs(M-C[..., 3]).mean() < 4, f'mask.webp is the alpha of colour.webp (mean difference {abs(M-C[..., 3]).mean():.1f})')

# ---------------------------------------------------------------- the parts
b = (HERE/'parts.glb').read_bytes(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+n]); tri = {m['name']: sum(j['accessors'][p['indices']]['count'] for p in m['primitives'])//3 for m in j['meshes']}
rule(sorted(tri) == sorted(PARTS), f'{len(tri)} parts with the names of the brief'); rule(max(tri.values()) <= 260, 'at most 260 triangles each: most in %s %d' % max(((v, k) for k, v in tri.items()))[::-1]); rule(len(b) < 350000, f'parts.glb {len(b)/1000:.0f} kB of 350')
rule({m['name'] for m in j['materials']} == {'PART', 'PART_GLOW'} and all('COLOR_0' in p['attributes'] for m in j['meshes'] for p in m['primitives']), 'materials PART and PART_GLOW, vertex colours everywhere')
uv = {m['name'] for m in j['meshes'] for p in m['primitives'] if 'TEXCOORD_0' in p['attributes']}; rule(uv == {'SIGN_FLAT', 'SIGN_BLADE'}, f'uv on {sorted(uv)}')
print(f'{len(bad)} rules broken' if bad else 'all rules kept'); sys.exit(bool(bad))
