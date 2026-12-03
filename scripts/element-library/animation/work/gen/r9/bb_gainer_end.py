"""Beam dismounts: stretched gainer with 2 1/2 or 3 twists landing beside the beam (Khorkina and the triple) and the
stretched backward salto with the same twists off the end. On origin each pair differed only by a landing anchor
that made the feet jump (280 vs 315 px, see anchorfix.py), and all four turned CLOCKWISE while facing +1 and travelling
+x, i.e. a forward salto. Now:
  gainer (..._side): facing +1, travels forward (+x) and turns backward (counter-clockwise, rotation -360).
  backward salto off the end: the same jump mirrored left-right with the same take-off and landing points: the
  gymnast stands with her back to the end (facing -1), travels backward (+x) and turns backward (clockwise).
Run after snapfix (the landing facing after the odd twist count is already the turned one)."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save, near

LIMBS = ('arm_n', 'arm_f', 'leg_n', 'leg_f')


def mirror_pose(p):
    q = copy.deepcopy(p)
    for k in ('torso',) + LIMBS:
        if k in q: q[k] = (-q[k]) if k == 'torso' else [-a for a in q[k]]
    if 'head' in q: q['head'] = -q['head']
    if 'facing' in q: q['facing'] = -q['facing']
    return q


for gainer, end in (('bb_dismount_gainer_salto_stretched_two_half_twist_side', 'bb_dismount_salto_bwd_stretched_two_half_twist'),
                    ('bb_dismount_gainer_salto_stretched_triple_twist_side', 'bb_dismount_salto_bwd_stretched_triple_twist')):
    g = load(gainer)
    f = g['timeline'][1]['flight']
    if f['rotation'] > 0:
        f['rotation'] = -f['rotation']
        for ph in g['timeline'][2:]:
            for k in ph['contact']['keys']:
                p = k['pose']; p['torso'] -= 720
                for n in LIMBS: p[n] = [a - 720 for a in p[n]]
        save(g)
    e = load(end); e['timeline'] = copy.deepcopy(g['timeline'])
    for ph in e['timeline']:
        if 'contact' in ph:
            for k in ph['contact']['keys']: k['pose'] = mirror_pose(k['pose'])
        else:
            ph['flight']['rotation'] = -ph['flight']['rotation']
            for sh in ph['flight']['shapes']: sh['pose'] = mirror_pose(sh['pose'])
    print(save(e))
