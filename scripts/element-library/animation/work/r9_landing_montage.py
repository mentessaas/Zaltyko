"""Touchdown montage: for each spec, 5 frames around its last flight landing (L-3, L, L+3, L+8, last), engine SVGs,
one labelled row per spec, N rows per PNG. Run from scripts/element-library/animation:
    python3 work/r9_landing_montage.py OUT_PREFIX [--rows 8] [--spread] specs...
--spread: 7 frames evenly over the whole element instead."""
import json, io, contextlib, sys, os, subprocess, tempfile
sys.path.insert(0, os.getcwd())
import run_spec
args = sys.argv[1:]; out = args.pop(0); rows = 8; spread = '--spread' in args
args = [a for a in args if a != '--spread']
if '--rows' in args: i = args.index('--rows'); rows = int(args[i + 1]); del args[i:i + 2]
with tempfile.TemporaryDirectory() as d:
    rowpngs = []
    for n, path in enumerate(args):
        s = json.load(open(path))
        with contextlib.redirect_stdout(io.StringIO()):
            sc, tl, fl = run_spec.build(s)
        F = tl.frames
        land = [i for i in range(1, len(F)) if F[i][2].get('contact') and not F[i-1][2].get('contact')]
        L = land[-1] if land else len(F) // 2
        picks = [max(0, L - 3), L, min(len(F) - 1, L + 3), min(len(F) - 1, L + 8), len(F) - 1]
        if spread: picks = sorted({round(i * (len(F) - 1) / 6) for i in range(7)})
        pngs = []
        for k in picks:
            svg = run_spec.frame_svg(sc, tl, k, trails=False, uid='a')
            i = svg.rfind('</svg>')
            svg = svg[:i] + f'<text x="6" y="30" font-size="26" font-family="Helvetica" fill="red">{k}</text>' + svg[i:]
            open(f'{d}/f.svg', 'w').write(svg)
            subprocess.run(['rsvg-convert', '-h', '170', '-b', 'white', f'{d}/f.svg', '-o', f'{d}/{n}_{k}.png'], check=True)
            pngs.append(f'{d}/{n}_{k}.png')
        lab = f'{d}/{n}_lab.png'
        k = s['elementKey']
        open(f'{d}/lab.svg', 'w').write('<svg xmlns="http://www.w3.org/2000/svg" width="330" height="170"><rect width="330" height="170" fill="white"/>'
            + ''.join(f'<text x="5" y="{22 + 20 * i}" font-size="14" font-family="Helvetica">{k[i * 40:(i + 1) * 40]}</text>' for i in range(3)) + '</svg>')
        subprocess.run(['rsvg-convert', f'{d}/lab.svg', '-o', lab], check=True)
        row = f'{d}/row{n:03d}.png'
        subprocess.run(['magick', lab, *pngs, '-bordercolor', 'gray', '-border', '1', '+append', row], check=True)
        rowpngs.append(row)
    for p in range(0, len(rowpngs), rows):
        dest = f'{out}-{p // rows + 1:02d}.png'
        subprocess.run(['magick', *rowpngs[p:p + rows], '-append', dest], check=True)
        print(dest)
