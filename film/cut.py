"""cut.py: the finished trailer from the game frames in scratch/f, the overlays of titles.typ and the score -> scratch/yi-peng-trailer.mp4

usage: python3 cut.py [--preview | --sound]        (--sound changes only the sound of the finished films, the picture stays as it is; writes also yi-peng-trailer-web.mp4, 720 lines, for the page; the score is scratch/score.wav, made for exactly these times: `python3 cut.py --cues` prints them)
"""
import json, subprocess, sys
from pathlib import Path
H = Path(__file__).resolve().parent; S = H/'scratch'; W = 1920; FPS, X = 24, .5          # X = length of a dissolve, s
#      shot         title page, in, length (s, from the start of the shot)     place for the score
EDIT = [('flight',     (1, .7, 4.6),  'title'), ('meet', (2, .7, 3.6), 'thaphae'), ('gate', None, 'thaphae'), ('streetwest', (4, .7, 3.2), 'street'),
        ('chedi',      (6, .7, 3.6),  'chediluang'), ('bridge', (5, .7, 3.2), 'ping'), ('ride', None, 'ride'), ('sea', (8, .8, 4.4), 'sea'), ('seanight', None, 'sea'),
        ('pond',       (7, .6, 3.0),  'chediluang'), ('street', None, 'street'), ('tunnel', (3, .6, 3.2), 'thaphae'), ('ending', (9, .5, 4.2), 'doisuthep')]
CARD = 5.0                                                                      # end card, laid over the last frame of the ending, darkened
n = {k: len(list((S/'f'/k).glob('*.jpg'))) for k, *_ in EDIT}
start, t = {}, 0.
for k, *_ in EDIT: start[k] = t; t += n[k]/FPS-X
total = t+X+CARD-X
if '--cues' in sys.argv:
    cues = [dict(at=round(start[k], 3), place=None if p == 'title' else 'ping' if p == 'ride' else p, riding=p == 'ride', hour=int(i > 7), found=min(i, 8), finale=False) for i, (k, _, p) in enumerate(EDIT[:-1])]
    up = start['ending']+1.2; go = up-6; now = [q for q in cues if q['at'] < go]; now.append(dict(now[-1], at=round(go, 3), place='doisuthep', hour=1, finale=True, finish=round(total-go, 3)))      # the finale of the score releases its lanterns 6 s after its cue
    print(json.dumps(dict(seconds=round(total, 3), release=round(up, 3), card=round(t, 3), cues=now), indent=1)); sys.exit()
LOUD, PEAK = -16., -2.                                                          # LUFS over the whole film; highest true peak, dB (AAC adds a little)


def heard(f):
    """how loud a file is: LUFS over its whole length and the true peak in dB"""
    e = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', str(f), '-map', '0:a', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr.split('Summary:')[1]
    return float(e.split('I:')[1].split('LUFS')[0]), float(e.split('Peak:')[1].split('dBFS')[0])


def master(src, dst):
    """the score with its fade, raised to LOUD; a limiter at four times the sampling rate holds the few peaks that would go over PEAK"""
    gain = 0.
    for _ in range(5):
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(src), '-af', f'apad,atrim=0:{total:.3f},afade=out:st={total-1.2:.3f}:d=1.2,volume={gain:.2f}dB,aresample=192000,alimiter=limit={10**(PEAK/20):.4f}:attack=4:release=140:level=false,aresample=48000', '-c:a', 'pcm_s24le', str(dst)], check=True)
        now, top = heard(dst); print(f'SOUND gain {gain:.2f} dB: {now:.1f} LUFS, peak {top:.1f} dB')
        if abs(now-LOUD) < .15: break
        gain += LOUD-now


raw, wav = S/'score.wav', S/'score-loud.wav'
if raw.exists(): master(raw, wav)
if '--sound' in sys.argv:
    for f in (S/'yi-peng-trailer.mp4', S/'yi-peng-trailer-web.mp4'):
        q = f.with_suffix('.new.mp4'); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(f), '-i', str(wav), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', str(q)], check=True); q.replace(f); print('SOUND', f.name, '%.1f LUFS, peak %.1f dB' % heard(f))
    sys.exit()
assert all(n.values()), n
subprocess.run(['typst', 'compile', str(H/'titles.typ'), str(S/'t{0p}.png'), '--ppi', str(72*W//1280)], check=True)
A, F = [], []
for k, *_ in EDIT: A += ['-framerate', str(FPS), '-i', str(S/'f'/k/'%04d.jpg')]
last = sorted((S/'f'/EDIT[-1][0]).glob('*.jpg'))[-1]; A += ['-framerate', str(FPS), '-loop', '1', '-t', str(CARD), '-i', str(last)]; c = len(EDIT)
for i in range(c): F.append(f'[{i}:v]settb=AVTB,fps={FPS},format=yuv444p,setsar=1[v{i}]')
F.append(f"[{c}:v]settb=AVTB,fps={FPS},gblur=sigma={9*W/1280},eq=brightness=-0.13:saturation=0.85,format=yuv444p,setsar=1[v{c}]")
prev = 'v0'
for i in range(1, c+1):
    at = start[EDIT[i][0]] if i < c else t; F.append(f'[{prev}][v{i}]xfade=transition=fade:duration={X}:offset={at:.4f}[x{i}]'); prev = f'x{i}'
j = c+1; over = [(m[0], start[k]+m[1], m[2]) for k, m, _ in EDIT if m]+[(10, t+.45, CARD-.45)]
for page, at, long in over:
    A += ['-framerate', str(FPS), '-loop', '1', '-t', f'{long:.3f}', '-i', str(S/f't{page:02d}.png')]; out = '' if page == 10 else f',fade=out:st={long-.5:.3f}:d=0.5:alpha=1'
    F.append(f'[{j}:v]format=rgba,split[a{j}][b{j}]')                              # a soft dark copy under the letters keeps them readable on bright skies
    F.append(f'[a{j}]gblur=sigma={8*W/1280},colorchannelmixer=rr=0:gg=0:bb=0:aa=1.7[s{j}]')
    F.append(f'[s{j}][b{j}]overlay=format=auto,fade=in:st=0:d=0.45:alpha=1{out},setpts=PTS+{at:.4f}/TB[o{j}]'); F.append(f"[{prev}][o{j}]overlay=eof_action=pass:format=auto[y{j}]"); prev = f'y{j}'; j += 1
F.append(f'[{prev}]fade=in:st=0:d=0.6,fade=out:st={total-.8:.3f}:d=0.8,format=yuv420p[v]'); M = ['-map', '[v]']
if wav.exists(): A += ['-i', str(wav)]; M += ['-map', f'{j}:a', '-c:a', 'aac', '-b:a', '256k']
small = '--preview' in sys.argv; dst = S/('yi-peng-preview.mp4' if small else 'yi-peng-trailer-web.mp4')
F[-1] = F[-1].replace('format=yuv420p[v]', 'scale=1280:-2:flags=lanczos,format=yuv420p[v]')      # filmed at 1920, sized for the page in the same pass
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *A, '-filter_complex', ';'.join(F), *M, '-t', f'{total:.3f}', '-r', str(FPS), '-c:v', 'libx264', '-crf', '26' if small else '22', '-preset', 'veryfast' if small else 'medium', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', str(dst)], check=True)
print('FILM', dst, round(total, 2), 's', round(dst.stat().st_size/1e6, 1), 'MB', 'with sound' if wav.exists() else 'silent')
