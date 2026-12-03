"""Contact sheet with more frames than run_spec's 10. Run from scripts/element-library/animation:
    python3 work/r8_sheet.py [--n 20] [--out DIR] specs/<edition>/<key>.json ...
Renders the engine's own frame SVGs (the same drawing the app uses) for n evenly spaced frames,
labels each with its frame index and tiles them 5 per row into DIR/<key>.png."""
import json, io, contextlib, sys, os, subprocess, tempfile
sys.path.insert(0, os.getcwd())
import run_spec

args = sys.argv[1:]
n, out, zoom = 20, 'work/sheets', 0
if '--zoom' in args: i = args.index('--zoom'); zoom = int(args[i + 1]); del args[i:i + 2]
if '--frames' in args: i = args.index('--frames'); a0, a1 = map(int, args[i + 1].split(':')); del args[i:i + 2]
else: a0 = a1 = None
if '--n' in args: i = args.index('--n'); n = int(args[i + 1]); del args[i:i + 2]
if '--out' in args: i = args.index('--out'); out = args[i + 1]; del args[i:i + 2]
os.makedirs(out, exist_ok=True)
for path in args:
    s = json.load(open(path))
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, fl = run_spec.build(s)
    F = len(tl.frames)
    lo, hi = (a0, min(a1, F - 1)) if a0 is not None else (0, F - 1)
    picks = sorted({lo + round(k * (hi - lo) / (n - 1)) for k in range(n)})
    with tempfile.TemporaryDirectory() as d:
        pngs = []
        for k in picks:
            svg = run_spec.frame_svg(sc, tl, k, trails=False, uid='a')
            if zoom:
                import re
                m = re.search(r'viewBox="0 0 (\S+) (\S+)"', svg); H = float(m.group(2))
                cx = tl.frames[k][1][0]; x0 = max(0, min(float(m.group(1)) - zoom, cx - zoom / 2))
                svg = svg.replace(m.group(0), f'viewBox="{x0:.0f} 0 {zoom} {H:.0f}"', 1)
                svg = re.sub(r'width="\S+" height="\S+"', f'width="{zoom}" height="{H:.0f}"', svg, count=1)
            tag = f'{k}' + (' C' if tl.frames[k][2].get('contact') else ' F')
            i = svg.rfind('</svg>')
            svg = svg[:i] + f'<text x="{(x0 + 6) if zoom else 6:.0f}" y="30" font-size="26" font-family="Helvetica" fill="red">{tag}</text>' + svg[i:]
            open(f'{d}/f.svg', 'w').write(svg)
            subprocess.run(['rsvg-convert', '-w', '300', '-b', 'white', f'{d}/f.svg', '-o', f'{d}/f{k:03d}.png'], check=True)
            pngs.append(f'{d}/f{k:03d}.png')
        dest = os.path.join(out, s['elementKey'] + '.png')
        rows = []
        for r in range(0, len(pngs), 5):
            row = f'{d}/row{r:03d}.png'; rows.append(row)
            subprocess.run(['magick', *pngs[r:r + 5], '-bordercolor', 'gray', '-border', '1', '-gravity', 'North', '-background', 'white', '+append', row], check=True)
        subprocess.run(['magick', *rows, '-background', 'white', '-gravity', 'West', '-append', dest], check=True)
    print(dest)
