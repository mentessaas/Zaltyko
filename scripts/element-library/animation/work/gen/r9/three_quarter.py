"""Three-quarter turns (twist 270): the engine draws the facing with round(done / 180) and Python rounds 1.5 to 2, so
the last flight frame keeps the take-off facing. When the next contact is written with the other facing (a net
change: the parallel bars hop), that is a snap at touchdown; write the turn as 269 so the facing flips once, inside the
flight. When the next contact keeps the take-off facing (the vault ro270 round-offs onto the table), the facing flips
at 90 deg and flips back at 270 deg, which with a twist window ending at 1.0 happens on the touchdown frame itself
(snap at the hands); end the twist window at 0.8 so it flips back in the air.
Same picture, same 3/4 label (turns_label rounds to quarters).
Usage: python3 work/gen/r9/three_quarter.py key [key ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save

for key in sys.argv[1:]:
    s = load(key); n = 0; tl = s['timeline']
    for i, ph in enumerate(tl):
        f = ph.get('flight')
        if f and round(abs(f.get('twist', 0))) in (269, 270, 271):
            before = tl[i - 1]['contact']['keys'][-1]['pose'].get('facing', 1)
            after = tl[i + 1]['contact']['keys'][0]['pose'].get('facing', 1)
            if before != after:
                f['twist'] = 269.0 if f['twist'] > 0 else -269.0
            else:   # no net facing change: finish the turn two frames before the hands land
                f['twist'] = 270.0 if f['twist'] > 0 else -270.0
                w = f.get('twistWindow', [0.15, 0.85]); f['twistWindow'] = [w[0], min(w[1], 0.8)]
            n += 1
    if n: save(s)
    print(key, 'flights changed:', n)
