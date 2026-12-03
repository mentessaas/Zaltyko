"""Round 8 combined check. Run from scripts/element-library/animation:
    python3 work/r8_check.py [--landing key=table,...] specs/<edition>/<key>.json ...
One line per spec: geometry problems, momentum warnings, per-flight spin (and REVERSES when flights
spin both ways on screen, any scene), facing check, final lean when the element ends on the feet,
and the landing side when an expectation is given (default: vault=table unless listed)."""
import json, io, contextlib, sys, os, math, subprocess
sys.path.insert(0, os.getcwd())
import run_spec
from engine2 import momentum_warnings

FEET = {'ton', 'tof', 'ann', 'anf'}


def analyse(path, expect=None):
    s = json.load(open(path))
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, fl = run_spec.build(s)
        probs = run_spec.validate_spec(s, sc, tl)
        mom = momentum_warnings(tl)
    F = tl.frames
    segs, cur = [], []
    for i, f in enumerate(F):
        if not f[2].get('contact'): cur.append(i)
        elif cur: segs.append(cur); cur = []
    if cur: segs.append(cur)
    spins = []
    for seg in segs:
        spin, prev = 0, None
        for i in seg:
            p, pel, _ = F[i]; j = p.joints(pel)
            a = math.degrees(math.atan2(j['neck'][1] - j['pelvis'][1], j['neck'][0] - j['pelvis'][0]))
            if prev is not None: spin += (a - prev + 180) % 360 - 180
            prev = a
        spins.append(round(spin))
    signs = {1 if x > 0 else -1 for x in spins if abs(x) > 90}
    reverses = len(signs) > 1
    # facing
    tws = [ph['flight'].get('twist', 0) for ph in s['timeline'] if 'flight' in ph]
    ferr = []
    for n, (seg, tw) in enumerate(zip(segs, tws)):
        a = F[seg[0] - 1][0].facing if seg[0] > 0 else F[seg[0]][0].facing
        b = F[seg[-1] + 1][0].facing if seg[-1] + 1 < len(F) else F[seg[-1]][0].facing
        if (a != b) != (round(abs(tw) / 180) % 2 == 1): ferr.append(f'fl{n+1}')
    HANDS = {'han', 'haf'}
    def pivot(i):   # round-off style turn on the hands: the contact itself turns
        a, b = F[i-1][2].get('contact'), F[i][2].get('contact')
        return bool(a and b and a[0] in HANDS and b[0] in HANDS)
    snaps = [i for i in range(1, len(F)) if F[i-1][0].facing != F[i][0].facing
             and (F[i-1][2].get('contact') or F[i][2].get('contact')) and not pivot(i)]
    if snaps: ferr.append(f'snap{snaps[:3]}')
    # lean (only when ends on feet with trunk up)
    last_c = F[-1][2].get('contact')
    p, pel, _ = F[-1]; j = p.joints(pel)
    lean = None
    if last_c and last_c[0] in FEET and j['neck'][1] < j['pelvis'][1]:
        lean = math.degrees(math.atan2(j['neck'][0] - j['ann'][0], j['ann'][1] - j['neck'][1]))
    land = None
    if expect and expect != 'any':
        r = subprocess.run([sys.executable, 'work/check_landing.py', expect, path], capture_output=True, text=True)
        land = r.stdout.strip().split(' ', 1)[1]
    ok = (not probs and not mom and not reverses and not ferr and (lean is None or abs(lean) <= 10)
          and (land is None or land == 'OK'))
    return dict(key=s['elementKey'], ok=ok, probs=len(probs), mom=len(mom), spins=spins, reverses=reverses,
                facing='OK' if not ferr else ','.join(ferr), lean=None if lean is None else round(lean),
                land=land, firstProb=probs[:2], firstMom=mom[:2], frames=len(F))


if __name__ == '__main__':
    args = sys.argv[1:]; expect = {}
    if args and args[0] == '--landing':
        for kv in args[1].split(','):
            k, v = kv.split('='); expect[k] = v
        args = args[2:]
    for path in args:
        key = os.path.basename(path)[:-5]
        s = json.load(open(path))
        e = expect.get(key, 'table' if s.get('scene') == 'vault' else None)
        r = analyse(path, e)
        print(('OK  ' if r['ok'] else 'FAIL'), r['key'], f"prob={r['probs']} mom={r['mom']} spins={r['spins']}",
              'REVERSES' if r['reverses'] else '', f"facing={r['facing']} lean={r['lean']} land={r['land']}")
        for x in r['firstProb']: print('      P:', str(x)[:160])
        for x in r['firstMom']: print('      M:', str(x)[:160])
