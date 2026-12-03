"""Facing check for flights. Run from scripts/element-library/animation:
    python3 work/check_facing.py specs/<edition>/<key>.json [...]
For every flight, the figure must end facing the other way when the flight has an odd number of
half turns (twist 180, 540, 900...) and the same way when it is even (0, 360, 720...). The facing
must change only inside the flight, never with a snap at the moment of a contact (hands on the
table, landing) unless the contact itself turns (a pivot on one foot). Prints one line per spec."""
import json, io, contextlib, sys, os
sys.path.insert(0, os.getcwd())
import run_spec
bad_total = 0
for path in sys.argv[1:]:
    s = json.load(open(path))
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, fl = run_spec.build(s)
    F = tl.frames; segs = []; cur = []
    for i, f in enumerate(F):
        if not f[2].get('contact'): cur.append(i)
        elif cur: segs.append(cur); cur = []
    if cur: segs.append(cur)
    tws = [ph['flight'].get('twist', 0) for ph in s['timeline'] if 'flight' in ph]
    errs = []
    for n, (seg, tw) in enumerate(zip(segs, tws)):
        a = F[seg[0] - 1][0].facing if seg[0] > 0 else F[seg[0]][0].facing
        b = F[seg[-1] + 1][0].facing if seg[-1] + 1 < len(F) else F[seg[-1]][0].facing
        odd = round(abs(tw) / 180) % 2 == 1
        if (a != b) != odd:
            errs.append(f'flight {n+1}: twist {tw} but facing {a}->{b}')
    snaps = [i for i in range(1, len(F)) if F[i-1][0].facing != F[i][0].facing and (F[i-1][2].get('contact') or F[i][2].get('contact'))]
    if snaps: errs.append(f'facing snaps at contact frames {snaps}')
    bad_total += bool(errs)
    print(os.path.basename(path)[:-5], 'OK' if not errs else 'FAIL ' + '; '.join(errs))
sys.exit(1 if bad_total else 0)
