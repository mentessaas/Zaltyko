"""ub_dismount_clear_underswing_salto_fwd: was identical to ub_dismount_on_hb_salto_fwd_tucked. Rebuilt on the
accepted underswing dismount (handstand on the high bar, free underswing without touching the bar, release in
front) with a PIKED salto forward, which the description allows and which tells it apart from the tucked one."""
import json, copy
W = 'specs/fig-wag-2025-2028/'
s = copy.deepcopy(json.load(open(W + 'ub_dismount_underswing_salto_fwd.json')))
s['elementKey'] = 'ub_dismount_clear_underswing_salto_fwd'
for sp in s['timeline'][1]['flight']['shapes']:
    p = sp['pose']
    if p['leg_n'] == [50, 170]:
        p['leg_n'] = p['leg_f'] = [40, 42]; p['arch'] = -8
        if sp['u'] < 0.35: sp['u'] = 0.4
json.dump(s, open(W + s['elementKey'] + '.json', 'w'), indent=1)
