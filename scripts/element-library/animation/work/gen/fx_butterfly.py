"""fx_butterfly_fwd_bwd: WAG butterfly built on the accepted MAG butterfly pattern (trunk horizontal, legs open in
a wide scissor, turning about the vertical axis), lower flight, slight arch and the back foot above hip height."""
import json, copy
s = copy.deepcopy(json.load(open('specs/fig-mag-2025-2028/mfx_butterfly.json')))
s['elementKey'] = 'fx_butterfly_fwd_bwd'
f = s['timeline'][1]['flight']; f['riseM'] = 0.3
for sp in f['shapes'][:2]:
    p = sp['pose']; p['leg_n'] = [228, 228]; p['leg_f'] = [312, 312]; p['arch'] = 8; p['arm_n'] = p['arm_f'] = [96, 96]
s['poster'] = {"main": 24, "ghosts": [12, 46]}
json.dump(s, open('specs/fig-wag-2025-2028/fx_butterfly_fwd_bwd.json', 'w'), indent=1)
