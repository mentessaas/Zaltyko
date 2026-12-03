"""Landing anchor check: every flight's land point must be the 'at' of the contact that follows it (same joint),
otherwise the feet jump at touchdown. Also reports a pinned joint jumping > 6 px between consecutive contact frames.
Run from scripts/element-library/animation: python3 work/r9_anchor.py [specs...]  (default: every accepted spec)"""
import json, sys, os, io, contextlib, math
sys.path.insert(0, os.getcwd())
import run_spec
args = sys.argv[1:]
if not args:
    acc = json.load(open('accepted.json')); args = [f'specs/{e}/{k}.json' for e, ks in acc.items() for k in ks]
bad = 0
for p in args:
    s = json.load(open(p)); tl = s['timeline']; errs = []
    for i, ph in enumerate(tl[:-1]):
        if 'flight' in ph and 'contact' in tl[i + 1]:
            a, c = ph['flight']['land'], tl[i + 1]['contact']
            if a['at'] != c['at'] or a['joint'] != c['joint']: errs.append(f"flight {i}: land {a['joint']}@{a['at']} vs contact {c['joint']}@{c['at']}")
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl2, fl = run_spec.build(s)
    F = tl2.frames
    for i in range(1, len(F)):
        c0, c1 = F[i-1][2].get('contact'), F[i][2].get('contact')
        if c0 and c1 and c0[0] == c1[0]:
            j0 = F[i-1][0].joints(F[i-1][1])[c0[0]]; j1 = F[i][0].joints(F[i][1])[c1[0]]
            d = math.dist(j0, j1)
            if d > 6: errs.append(f'frame {i}: pinned {c1[0]} jumps {d:.0f}px'); break
    if errs: bad += 1; print('FAIL', s['elementKey'], '; '.join(errs))
print(bad, 'of', len(args), 'with anchor problems')
