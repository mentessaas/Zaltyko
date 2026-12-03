"""mfx_handspring_fwd: (1) the landing contact was pinned at floor@580.34 while the flight lands at floor@500.34, so
the feet jumped 80 px at touchdown (fixed by anchorfix.py); (2) the touchdown came 22 deg behind vertical plus a
16 deg arch, so the feet were far ahead of the trunk. Rotate 8 deg more in the flight and land 14 deg back with a
10 deg arch, then stand up; the landing point moves to floor@486 so the take-off speed stays continuous."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save, phases
import anchorfix
anchorfix.fix('mfx_handspring_fwd')
s = load('mfx_handspring_fwd')
fi, f = phases(s, 'flight')[-1]
if f['rotation'] == 126.0:
    f['rotation'] = 134.0
    c = s['timeline'][fi + 1]['contact']
    k0, k1 = c['keys'][0]['pose'], c['keys'][1]['pose']
    for k in ('arm_n', 'arm_f', 'leg_n', 'leg_f'): k0[k] = [a + 8 for a in k0[k]]
    k0['torso'] += 8; k0['arch'] = 10
    f['land']['at'] = c['at'] = 'floor@486'   # landing COM moved: keeps the take-off speed continuous
    k1['torso'] = 352; k1['arch'] = 4
    for k in ('leg_n', 'leg_f'): k1[k] = [k1[k][0] + 6, k1[k][1] + 6]
    save(s)
