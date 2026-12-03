"""bb_jump_bwd_half_twist_walkover_fwd: the backward jump turns counter-clockwise on screen and lands on the hands
after the half twist; the forward walkover from those hands must keep turning counter-clockwise (forward for the
turned gymnast: the legs go over to the side her back faces). Round 8 had it turning clockwise (a backward walkover,
REVERSES in r8_check) and landing at beam@198 with the contact pinned at beam@202. Flip the walkover rotation, land
the feet on the other side of the hands (beam@162) and keep the landing pose (written for facing -1)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save
s = load('bb_jump_bwd_half_twist_walkover_fwd')
f = s['timeline'][3]['flight']; c = s['timeline'][4]['contact']
if f['rotation'] > 0:
    f['rotation'] = -180
    f['land']['at'] = c['at'] = 'beam@162'
    for k in c['keys']:
        p = k['pose']; p['torso'] -= 360
        for n in ('arm_n', 'arm_f', 'leg_n', 'leg_f'): p[n] = [a - 360 for a in p[n]]
    print(save(s))
