"""Salto direction check. Run from scripts/element-library/animation:
    python3 work/check_salto.py specs/<edition>/<key>.json
For each flight with a salto (|rotation| >= 270) it reports whether the body rotates backward
(head goes toward the back) or forward (head goes toward the chest), judged from the drawn body:
in a tucked or piked frame the knees mark the chest side. It also reports the on-screen spin sign
of every flight. On vault every flight must spin the same way on screen (a gymnast cannot reverse
her rotation in the air)."""
import json, io, contextlib, sys, os, math
sys.path.insert(0, os.getcwd())
import run_spec
for path in sys.argv[1:]:
    s = json.load(open(path))
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, fl = run_spec.build(s)
    F = tl.frames; segs = []; cur = []
    for i, f in enumerate(F):
        if not f[2].get('contact'): cur.append(i)
        elif cur: segs.append(cur); cur = []
    if cur: segs.append(cur)
    res = []
    for seg in segs:
        spin = 0; prev = None; votes = 0
        for i in seg:
            p, pel, _ = F[i]; j = p.joints(pel)
            ax, ay = j['neck'][0] - j['pelvis'][0], j['neck'][1] - j['pelvis'][1]
            a = math.degrees(math.atan2(ay, ax))
            if prev is not None: spin += (a - prev + 180) % 360 - 180
            prev = a
            kx, ky = j['knn'][0] - j['pelvis'][0], j['knn'][1] - j['pelvis'][1]
            L = math.hypot(ax, ay) * math.hypot(kx, ky) or 1
            cross = (ax * ky - ay * kx) / L
            if abs(cross) > 0.3: votes += 1 if cross > 0 else -1
        kind = '-'
        if abs(spin) >= 200 and votes:
            # head rotates toward the side opposite the knees => backward salto
            kind = 'bwd' if (spin > 0) == (votes > 0) else 'fwd'
        res.append(f'{"+" if spin > 0 else "-"}{abs(round(spin))}:{kind}')
    signs = {r[0] for r in res if int(r[1:].split(':')[0]) > 90}
    flag = 'REVERSES' if s.get('scene') == 'vault' and len(signs) > 1 else ''
    print(os.path.basename(path)[:-5], ' '.join(res), flag)
