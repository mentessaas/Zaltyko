"""fx_stretched_jump_double_turn: the accepted stretched jump with full turn, turned twice (720) in a higher jump."""
import json, copy
W = 'specs/fig-wag-2025-2028/'
s = copy.deepcopy(json.load(open(W + 'fx_stretched_jump_full_turn.json'))); s['elementKey'] = 'fx_stretched_jump_double_turn'
f = s['timeline'][1]['flight']; w0, w1 = f['twistWindow']
f['twist'] = 720; f['riseM'] = 0.38
new = []
for sp in f['shapes']:
    u = sp['u']
    if u < w0: new.append(sp); continue
    if u > w1:
        p = copy.deepcopy(sp); p['pose']['yaw'] = p['pose'].get('yaw', 0) + 360; new.append(p); continue
    v = (u - w0) / (w1 - w0)
    a = copy.deepcopy(sp); a['u'] = w0 + v * (w1 - w0) / 2; new.append(a)
for sp in list(new):
    pass
second = []
for sp in f['shapes']:
    u = sp['u']
    if w0 < u <= w1:
        v = (u - w0) / (w1 - w0)
        b = copy.deepcopy(sp); b['u'] = w0 + (w1 - w0) / 2 + v * (w1 - w0) / 2; b['pose']['yaw'] = b['pose'].get('yaw', 0) + 360
        second.append(b)
shapes = sorted([x for x in new if x['u'] <= w0 + (w1 - w0) / 2] + second + [x for x in new if x['u'] > w1], key=lambda x: x['u'])
f['shapes'] = shapes
for k in s['timeline'][2]['contact']['keys']: k['pose']['yaw'] = 720
c0 = s['timeline'][0]['contact']['keys']; c0[-1]['dt'] = 0.1
s['poster'] = {"main": 24, "ghosts": [18, 30]}
json.dump(s, open(W + s['elementKey'] + '.json', 'w'), indent=1)
