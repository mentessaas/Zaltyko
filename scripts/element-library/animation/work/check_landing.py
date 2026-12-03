"""Landing direction check. Run from scripts/element-library/animation:
    python3 work/check_landing.py <expected> specs/<edition>/<key>.json
<expected> is 'table'/'away' (vault: the gymnast must finish facing the table or with her back to it),
'bar'/'awaybar' (bars: facing the high bar or away from it), or 'any'.
What a viewer sees is decided by the drawn joints, not by 'facing': at the last frame the hands must be
in front of the shoulders on the side the gymnast faces, and in the landing the knees must bend toward
that same side. Prints OK or FAIL with the measured sides."""
import json, io, contextlib, sys, os
sys.path.insert(0, os.getcwd())
import run_spec
exp, path = sys.argv[1], sys.argv[2]
s = json.load(open(path))
with contextlib.redirect_stdout(io.StringIO()):
    sc, tl, fl = run_spec.build(s)
F = tl.frames; i = len(F) - 1
while i > 0 and F[i-1][2].get('contact'): i -= 1
best = 0
for p, pel, _ in F[i:]:
    j = p.joints(pel); off = j['knn'][0] - (j['hipn'][0] + j['ann'][0]) / 2
    if abs(off) > abs(best): best = off
p, pel, _ = F[-1]; j = p.joints(pel)
dx = j['han'][0] - j['shn'][0]
arms = 0 if abs(dx) < 10 else (1 if dx > 0 else -1)   # arms overhead: not decisive
knees = 0 if abs(best) < 3 else (1 if best > 0 else -1)
errs = []
if knees and arms and knees != arms: errs.append(f'arms point {arms:+d} but knees bend {knees:+d} (arms behind the body)')
if exp != 'any':
    ref = sc.at('table' if exp in ('table', 'away') else 'hb')[0]
    side = 1 if ref > pel[0] else -1
    toward = (knees or arms or side) == side
    want = exp in ('table', 'bar')
    if toward != want: errs.append(f'faces {"toward" if toward else "away from"} the {"table" if exp in ("table","away") else "bar"}, expected {exp}')
print(os.path.basename(path)[:-5], 'OK' if not errs else 'FAIL ' + '; '.join(errs))
sys.exit(1 if errs else 0)
