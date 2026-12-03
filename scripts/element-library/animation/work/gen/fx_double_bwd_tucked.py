"""WAG tucked double backs: WAG round-off + flic-flac entry from the accepted stretched doubles, salto
flight shapes and landing from the accepted MAG tucked doubles, twist set per element."""
import json, copy, sys
W, M = 'specs/fig-wag-2025-2028/', 'specs/fig-mag-2025-2028/'
JOBS = {  # key: (WAG base with the right landing parity, MAG shape source, twist, window)
 'fx_double_salto_bwd_tucked':              ('fx_double_salto_bwd_stretched', 'mfx_double_salto_bwd_tucked', 0, None),
 'fx_double_salto_bwd_tucked_full_twist':   ('fx_double_salto_bwd_stretched_full_twist', 'mfx_double_salto_bwd_tucked_double_twist', 360, [0.1, 0.84]),
 'fx_double_salto_bwd_tucked_1_5_twist':    ('fx_double_salto_bwd_stretched_half_twist', 'mfx_double_salto_bwd_tucked_2_5_twist', 540, [0.1, 0.84]),
 'fx_double_salto_bwd_tucked_double_twist': ('fx_double_salto_bwd_stretched_double_twist', 'mfx_double_salto_bwd_tucked_double_twist', 720, [0.1, 0.84]),
 'fx_double_salto_bwd_tucked_triple_twist': ('fx_double_salto_bwd_stretched_double_twist', 'mfx_double_salto_bwd_tucked_triple_twist', 1080, [0.09, 0.85]),
}
rise = float(sys.argv[1]) if len(sys.argv) > 1 else 0.8
for key, (base, src, tw, win) in JOBS.items():
    b = json.load(open(W + base + '.json')); m = json.load(open(M + src + '.json'))
    s = copy.deepcopy(b); s['elementKey'] = key
    mf = m['timeline'][-2]['flight']; ml = m['timeline'][-1]['contact']
    f = s['timeline'][-2]['flight']; at = f['land']['at']
    nf = copy.deepcopy(mf); nf['land'] = {'joint': mf['land']['joint'], 'at': at}; nf['riseM'] = rise
    if tw: nf['twist'] = float(tw); nf['twistWindow'] = win
    else: nf.pop('twist', None); nf.pop('twistWindow', None)
    s['timeline'][-2] = {'flight': nf}
    nl = copy.deepcopy(ml); nl['at'] = at
    s['timeline'][-1] = {'contact': nl}
    json.dump(s, open(W + key + '.json', 'w'), indent=1)
