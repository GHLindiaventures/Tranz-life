"""Makes the web copies of the process video ("From the roots ... of science" on the home page) from the master,
src/assets/process/process-video.mp4 (1280x720, 49.5 s).

    pip install imageio-ffmpeg
    python scripts/make-process-video.py [output folder [file name ...]]     (default: all, in src/assets/process)

process-upright*.mp4    a tall version (720x1560) for the page on screens held upright. Filling such a screen with a 16:9 video would
                        zoom far into it, so the picture (5:6, cut out scene by scene so the subject stays in the middle: FOCUS)
                        keeps its size, and above and below it goes on as its own mirror image, melting into a blur.
process-phone-hevc.mp4  the whole picture for the full screen view on phones (packed harder: nobody sees the difference there).
process-wide*.mp4       for tablets and computers.
*-hevc.mp4              HEVC, for browsers that can play it (every iPhone, most others); the plain name is H.264, for the rest
                        (phones too).
"""
import os
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'src', 'assets', 'process')
MASTER = os.path.join(ASSETS, 'process-video.mp4')
OUT = sys.argv[1] if len(sys.argv) > 1 else ASSETS

CLEAN = 'hqdn3d=1.5:1.5:4:4'
WIDE = f'[0:v]{CLEAN},cas=0.3'

# (scene ends at this second, x of its subject in the 1280 px wide master)
FOCUS = [(5.53, 675), (7.46, 650), (9.4, 790), (10.83, 670), (20.0, 640), (21.99, 655), (23.96, 580), (25.99, 650),
         (27.96, 640), (29.96, 790), (32.23, 660), (35.96, 640), (36.63, 620), (37.96, 640), (39.23, 670), (40.8, 692),
         (42.56, 665), (44.23, 655), (46.9, 655), (999, 636)]
CROP = 600                       # 720 x 5/6
W, H, PICTURE = 720, 1560, 864   # the tall frame, and the height of the sharp picture in it
TOP = 254                        # where the picture starts: a little above the middle, the step text goes under it
BOTTOM = H - TOP - PICTURE
MELT = 150                       # px over which the picture melts into the blur


def crop_x():
    expr = str(FOCUS[-1][1] - CROP // 2)
    for end, x in reversed(FOCUS[:-1]):
        expr = f'if(lt(t,{end}),{x - CROP // 2},{expr})'
    return expr


def write_mask(path):
    """White where the sharp picture shows, black where the blur does (a plain PGM image)."""
    rows = bytearray()
    for y in range(H):
        k = max(0, min(1, (y - TOP) / MELT, (TOP + PICTURE - y) / MELT))
        rows += bytes([round(255 * k * k * (3 - 2 * k))]) * W
    with open(path, 'wb') as f:
        f.write(b'P5\n%d %d\n255\n' % (W, H) + rows)


UPRIGHT = (f"[0:v]crop={CROP}:720:x='{crop_x()}':y=0,{CLEAN},scale={W}:{PICTURE}:flags=lanczos,cas=0.35,format=gbrp,split=3[a][b][c];"
           f'[b]crop={W}:{TOP}:0:0,vflip[up];[c]crop={W}:{BOTTOM}:0:{PICTURE - BOTTOM},vflip[down];[up][a][down]vstack=3,split[sharp][q];'
           f'[q]scale=180:390,gblur=sigma=9,scale={W}:{H}:flags=bicubic[blur];[1:v]format=gbrp[mask];[blur][sharp][mask]maskedmerge')
X264 = ['-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow']
X265 = ['-c:v', 'libx265', '-preset', 'medium', '-tag:v', 'hvc1', '-x265-params', 'log-level=error']
JOBS = [('process-upright-hevc.mp4', UPRIGHT, X265 + ['-crf', '28']), ('process-upright.mp4', UPRIGHT, X264 + ['-crf', '27']),
        ('process-phone-hevc.mp4', WIDE, X265 + ['-crf', '31']), ('process-wide-hevc.mp4', WIDE, X265 + ['-crf', '28']),
        ('process-wide.mp4', WIDE, X264 + ['-crf', '27.5'])]


def make(job):
    name, filters, codec = job
    path = os.path.join(OUT, name)
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-y', '-i', MASTER, '-loop', '1', '-r', '30', '-i', MASK,
                    '-filter_complex', filters + ',format=yuv420p[out]', '-map', '[out]', '-t', '49.533', *codec, '-g', '90',
                    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
                    '-movflags', '+faststart', path], check=True)
    return f'{name}: {os.path.getsize(path) / 1e6:.2f} MB'


MASK = os.path.join(tempfile.mkdtemp(), 'mask.pgm')
write_mask(MASK)
wanted = sys.argv[2:]   # names of single files, to make only those
with ThreadPoolExecutor(2) as pool:
    for line in pool.map(make, [job for job in JOBS if not wanted or job[0] in wanted]):
        print(line, flush=True)
