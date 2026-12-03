"""Landing anchor fix (work/r9_anchor.py): many accepted specs land the flight at one point and pin the following
contact at another (vault: flight lands at mat@570, contact pinned at mat@530), so the feet jump 10-80 px at
touchdown (the 'feet not under the body / sliding at landing' seen on mfx_handspring_fwd).
Two candidate fixes per mismatched touchdown: (a) the contact moves to the flight's land point, (b) the flight lands
where the contact is pinned. The first one that removes the jump without adding validator problems or momentum
warnings is kept; otherwise the spec is left as it was and reported.
Usage: python3 work/gen/r9/anchorfix.py key [key ...]"""
import sys, os, math, copy, io, contextlib
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save, built
import run_spec
from engine2 import momentum_warnings


def score(s):
    sc, tl, fl = built(s); F = tl.frames; j = 0
    for i in range(1, len(F)):
        c0, c1 = F[i-1][2].get('contact'), F[i][2].get('contact')
        if c0 and c1 and c0[0] == c1[0] and math.dist(F[i-1][0].joints(F[i-1][1])[c0[0]], F[i][0].joints(F[i][1])[c1[0]]) > 6:
            j += 1
    with contextlib.redirect_stdout(io.StringIO()):
        return j, len(run_spec.validate_spec(s, sc, tl)), len(momentum_warnings(tl))


def fix(key):
    s0 = load(key); j0, p0, m0 = score(s0)
    if not j0: return 'no jump'
    sc = built(s0)[0]
    idx = [i for i, ph in enumerate(s0['timeline'][:-1]) if 'flight' in ph and 'contact' in s0['timeline'][i + 1]
           and ph['flight']['land']['joint'] == s0['timeline'][i + 1]['contact']['joint']
           and math.dist(sc.at(ph['flight']['land']['at']), sc.at(s0['timeline'][i + 1]['contact']['at'])) > 3]
    if not idx: return f'jump not at a flight landing (problems {p0})'
    for mode in ('contact', 'flight'):
        s = copy.deepcopy(s0)
        for i in idx:
            a, c = s['timeline'][i]['flight']['land'], s['timeline'][i + 1]['contact']
            if mode == 'contact': c['at'] = a['at']
            else: a['at'] = c['at']
        j, p, m = score(s)
        if j < j0 and p <= p0 and m <= m0:
            save(s); return f'fixed ({mode} moved) jumps {j0}->{j} problems {p0}->{p} momentum {m0}->{m}'
    return f'NOT fixed: both options add problems (was jumps {j0} problems {p0} momentum {m0})'


if __name__ == '__main__':
    for k in sys.argv[1:]: print(k, fix(k), flush=True)
