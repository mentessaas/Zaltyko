"""mpb_hg_dauser_giant_swing_bwd_makuts_upper_arm shared its timeline with the Gushiken (giant swing backward and
a half turn, 180 deg, to upper-arm support). A Dauser ends the giant swing with a Makuts instead: a three-quarter
Diamidov plus a three-quarter Healy, 540 deg in all, before landing on the upper arms. Keep the giant swing and the
final upper-arm position, and turn 540 deg (yaw keys every 135 deg, turn count shown as 1 1/2). In 2D the change of
supporting arm between the two parts is not drawn: the turn pivots on the near hand throughout."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save

g = load('mpb_hg_gushiken_giant_swing_bwd_half_turn_upper_arm')
s = load('mpb_hg_dauser_giant_swing_bwd_makuts_upper_arm')
s['timeline'] = copy.deepcopy(g['timeline'])
c = s['timeline'][0]['contact']
c['twist'] = {'total': 540}
k5, k6, k7 = c['keys'][4], c['keys'][5], c['keys'][6]
a, b = k5['pose'], k7['pose']


def mix(u, yaw):
    q = copy.deepcopy(a); q['yaw'] = yaw
    for k in ('torso',): q[k] = a[k] + (b[k] - a[k]) * u
    for k in ('arm_n', 'arm_f', 'leg_n', 'leg_f'): q[k] = [x + (y - x) * u for x, y in zip(a[k], b[k])]
    return {k: (round(v, 1) if isinstance(v, float) else [round(x, 1) for x in v] if isinstance(v, list) else v) for k, v in q.items()}


c['keys'] = c['keys'][:5] + [{'dt': 0.3, 'pose': mix(u, y)} for u, y in ((0.25, 135.0), (0.5, 270.0), (0.75, 405.0), (1.0, 540.0))]
s['poster'] = {'main': 74, 'ghosts': [0, 64]}
print(save(s))
