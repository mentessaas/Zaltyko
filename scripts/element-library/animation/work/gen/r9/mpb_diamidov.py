"""Parallel bars, three elements that shared one timeline (a back giant swing to handstand, no turn at all):
  mpb_hg_giant_swing_bwd_diamidov_handstand              giant swing + Diamidov (360 deg on one arm) to handstand.
  mpb_hg_giant_swing_bwd_diamidov_one_rail_handstand_healy giant + Diamidov to handstand + the linked Healy
                                                          (360 deg on one arm while swinging down to support).
  mpb_hg_piasecky_giant_swing_bwd_one_rail_handstand_healy giant to handstand (no Diamidov) + the linked Healy.
The one-rail handstand cannot be told apart from a two-rail one in a side view; the Healy that must follow it is
what shows it. The giant now grips at the rail top line ([185, 153]) like the handstand after it, so the hands no
longer jump 7 px when the support phase starts."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save

BASE = load('mpb_hg_giant_swing_bwd_diamidov_handstand')['timeline'] if False else None
src = load('mpb_hg_piasecky_giant_swing_bwd_one_rail_handstand_healy')   # untouched copy of the shared timeline
GIANT = copy.deepcopy(src['timeline'][0])
GIANT['contact']['at'] = [185, 153]
HS = {'torso': -180, 'arm_n': [-180, -180], 'arm_f': [-180, -180], 'leg_n': [0, 0], 'leg_f': [0, 0], 'head': 0,
      'facing': 1, 'front': 0, 'yawPivot': 'han'}


def hs(yaw=0.0, **kw):
    p = copy.deepcopy(HS); p['yaw'] = yaw; p.update(kw); return p


def diamidov():
    keys = [{'dt': 0, 'pose': hs(0)}] + [{'dt': 0.16, 'pose': hs(float(y))} for y in (90, 180, 270, 360)] + \
           [{'dt': 0.3, 'pose': hs(360.0)}]
    return {'contact': {'joint': 'han', 'at': [185, 153], 'verticalSupport': True, 'twist': {'total': 360}, 'keys': keys}}


def healy(y0):
    # from the handstand the body falls toward the back and turns once round the support arm, ending in support
    k = [{'dt': 0, 'pose': hs(y0)}]
    for dt, t, yaw in ((0.18, -195, y0 + 90), (0.18, -220, y0 + 180), (0.18, -250, y0 + 270), (0.18, -285, y0 + 360)):
        p = hs(float(yaw)); p['torso'] = t; p['leg_n'] = p['leg_f'] = [t + 180, t + 180]
        p['arm_n'] = p['arm_f'] = [-180, -180]
        k.append({'dt': dt, 'pose': p})
    for dt, t in ((0.3, -340), (0.3, -360)):
        p = hs(y0 + 360.0); p['torso'] = t; p['leg_n'] = p['leg_f'] = [t + 180, t + 180]; p['arm_n'] = p['arm_f'] = [-180, -180]
        k.append({'dt': dt, 'pose': p})
    return {'contact': {'joint': 'han', 'at': [185, 153], 'underBar': True, 'twist': {'total': 360}, 'keys': k}}


def hold(dt):
    return {'contact': {'joint': 'han', 'at': [185, 153], 'verticalSupport': True,
                        'keys': [{'dt': 0, 'pose': hs(0)}, {'dt': dt, 'pose': hs(0)}]}}


out = {
    'mpb_hg_giant_swing_bwd_diamidov_handstand': [GIANT, diamidov()],
    'mpb_hg_giant_swing_bwd_diamidov_one_rail_handstand_healy': [GIANT, diamidov(), healy(360.0)],
    'mpb_hg_piasecky_giant_swing_bwd_one_rail_handstand_healy': [GIANT, hold(0.3), healy(0.0)],
}
for key, tl in out.items():
    s = load(key); s['timeline'] = copy.deepcopy(tl)
    print(save(s))
