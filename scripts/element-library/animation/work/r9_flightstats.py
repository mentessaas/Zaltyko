"""Flight height and travel: standing pelvis height (first frame), max pelvis rise above it in each flight, and
horizontal travel from take-off to landing of the pinned joints. Usage: python3 work/r9_flightstats.py specs..."""
import json, io, contextlib, sys, os
sys.path.insert(0, os.getcwd())
import run_spec
from engine2 import com
PX = 85
for p in sys.argv[1:]:
    s = json.load(open(p))
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, fl = run_spec.build(s)
    F = tl.frames
    stand = F[0][1][1]
    segs, cur = [], []
    for i, f in enumerate(F):
        if not f[2].get('contact'): cur.append(i)
        elif cur: segs.append(cur); cur = []
    out = []
    for seg in segs:
        top = min(F[i][1][1] for i in seg)
        a = F[seg[0] - 1][2]['contact'][1][0]; b = F[seg[-1] + 1][2]['contact'][1][0] if seg[-1] + 1 < len(F) else None
        cy = [F[i][1][1] + com(F[i][0])[1] for i in [seg[0]-1] + seg]
        out.append(f'pelvis {((stand - top) / PX):+.2f} m above standing, COM rise {(cy[0] - min(cy)) / PX:.2f} m, '
                   f'{len(seg)} frames, contact x {a:.0f} -> {b:.0f} ({abs(b - a) / PX:.2f} m)')
    print(s['elementKey'], '|', ' || '.join(out))
