"""bb_jump_bwd_half_twist_handspring_fwd: the backward jump (facing +1) and the handspring after the half twist both
turned clockwise (forward for the take-off facing). Like bb_jump_bwd_half_twist_walkover_fwd, both must turn
counter-clockwise: the backward take-off and, after the half twist, the forward handspring. Flip both rotations and
shift every later contact by the accumulated turn (multiples of 360), so all poses keep their screen directions; the
feet land on the other side of the hands (beam@158 instead of beam@202)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save
LIMBS = ('arm_n', 'arm_f', 'leg_n', 'leg_f')
s = load('bb_jump_bwd_half_twist_handspring_fwd'); shift = 0
if all(ph['flight']['rotation'] > 0 for ph in s['timeline'] if 'flight' in ph):
    for ph in s['timeline']:
        if 'flight' in ph:
            r = ph['flight']['rotation']; ph['flight']['rotation'] = -r; shift -= 2 * r
        elif shift:
            for k in ph['contact']['keys']:
                p = k['pose']; p['torso'] += shift
                for n in LIMBS: p[n] = [a + shift for a in p[n]]
    tl = s['timeline']; tl[3]['flight']['land']['at'] = tl[4]['contact']['at'] = 'beam@158'
    # the hand support and the landing were drawn for the clockwise version: mirror them left-right about their own
    # vertical (handstand -180, standing -360) and the last handspring shapes about the trunk, so the push and the
    # landing leg point the way she now travels (-x)
    from lib import near
    for ci, axis in ((2, -180), (4, -360)):
        prev = None
        for k in tl[ci]['contact']['keys']:
            p = k['pose']; p['torso'] = 2 * axis - p['torso']
            for n in LIMBS:
                p[n] = [2 * axis - a for a in p[n]]
                p[n] = [near(a, r) for a, r in zip(p[n], (prev or p)[n])] if prev else [near(a, axis + (0 if n.startswith('arm') else 180)) for a in p[n]]
            prev = p
    for sh in tl[3]['flight']['shapes']:
        for n in ('leg_n', 'leg_f', 'arm_n', 'arm_f'): sh['pose'][n] = [(360 - a) if n.startswith('leg') else -a for a in sh['pose'][n]]
    print(save(s))
