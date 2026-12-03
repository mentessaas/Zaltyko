"""Arabian saltos (mfx_arabian_double_salto_fwd_piked, mfx_salto_bwd_half_twist_or_arabian_salto): the round-off
turns counter-clockwise on screen, so the backward take-off and, after the early half twist, the forward salto
must keep turning counter-clockwise. Round 8 had the salto turning clockwise (a reversal at take-off).
Flip the salto rotation and rebuild the landing: same limb directions, trunk lean mirrored (the momentum now
tips the gymnast forward, toward the chest, instead of backward)."""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save, phases, near, LIMBS, flight_end_pose

for key in ('mfx_arabian_double_salto_fwd_piked', 'mfx_salto_bwd_half_twist_or_arabian_salto'):
    s = load(key)
    fi, f = phases(s, 'flight')[-1]
    prev = s['timeline'][fi - 1]['contact']['keys'][-1]['pose']
    t0 = prev['torso']; rot_old = f['rotation']
    if rot_old < 0: print(key, 'already fixed'); continue
    rot = -rot_old; f['rotation'] = rot
    land_old, land_new = t0 + rot_old, t0 + rot
    end_rel = {k: f['shapes'][-1]['pose'][k] for k in LIMBS}   # shapes are given with torso 0
    c = s['timeline'][fi + 1]['contact']
    end = flight_end_pose(s)
    ref = {k: end[k] for k in LIMBS}
    land_new = end['torso']
    # arms nearly overhead through the landing (forward-reaching arms leave the canvas at the left end of the pass)
    arms = [(-15, -12), (-20, -15), (-8, -8), (-30, -30)]
    for kk in c['keys']:
        p = kk['pose']
        dev = p['torso'] - (land_old + 360 * round((p['torso'] - land_old) / 360))
        p['torso'] = land_new - dev if abs(dev) > 4 or kk is c['keys'][0] else near(0, land_new)
        n = c['keys'].index(kk)
        if n > 0:
            for k in ('arm_n', 'arm_f'): p[k] = [near(0, p['torso']) + arms[n][0], near(0, p['torso']) + arms[n][1]]
        for k in LIMBS:   # same screen directions, each segment continuous with the previous key
            p[k] = [near(a, r) for a, r in zip(p[k], ref[k])]
            ref[k] = p[k]
    save(s)
    print(key, 'rotation', rot_old, '->', rot, [round(k['pose']['torso']) for k in c['keys']])
