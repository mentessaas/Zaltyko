"""mvt_round_off_handspring_bwd_twist_180 / _360 (round-off, flic-flac onto the table, twist without salto): both
switched the facing on the table with no turn (the table contact was written facing +1 after a flic-flac that arrives
facing -1, hidden as a 'hand pivot' by r8_check), so the half twist landed facing the table and the full twist with the
back to it. Rebuild them from the accepted untwisted mvt_round_off_handspring_bwd: same entry and table contact, last
flight with the element's twist; the full twist keeps the untwisted landing (facing the table), the half twist gets the
mirrored landing from snapfix.py (back to the table)."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save
import snapfix

base = load('mvt_round_off_handspring_bwd')
for key in ('mvt_round_off_handspring_bwd_twist_180', 'mvt_round_off_handspring_bwd_twist_360'):
    s = load(key)
    tw = [ph['flight'] for ph in s['timeline'] if 'flight' in ph][-1]
    s['timeline'] = copy.deepcopy(base['timeline'])
    f = [ph['flight'] for ph in s['timeline'] if 'flight' in ph][-1]
    f['twist'] = tw['twist']; f['twistWindow'] = tw['twistWindow']
    print(save(s))
    # the half twist then goes through snapfix_best.py (first passing variant of the mirrored landing)
