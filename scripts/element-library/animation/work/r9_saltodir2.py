"""Round 9b: salto direction vs name on beam and floor (all accepted, not vaults). For the longest flight (|rotation|
>= 180) the take-off direction comes from the name: 'arabian', 'gainer', '_bwd', 'flic_flac', 'back_handspring' =
backward; '_fwd', 'aerial_walkover', 'front_handspring', 'handspring_fwd' = forward (an arabian takes off backward).
Expected screen sign = +facing (forward) or -facing (backward), facing = the last contact key before that flight.
Keys naming both directions take the one named first (the take-off; a half turn then keeps that screen sign). Run from scripts/element-library/animation:
    python3 work/r9_saltodir2.py [--all]   (--all also prints the OK lines)"""
import json, sys
BWD = ('arabian', 'gainer', '_bwd', 'flic_flac', 'back_handspring', 'backward')
FWD = ('_fwd', 'aerial_walkover', 'front_handspring', 'forward')
acc = json.load(open('accepted.json')); bad = 0; show = '--all' in sys.argv
for ed, ks in acc.items():
    for k in ks:
        s = json.load(open(f'specs/{ed}/{k}.json'))
        if not s.get('scene', '').startswith(('beam', 'floor')): continue
        tl = s['timeline']
        fl = [(i, ph['flight']) for i, ph in enumerate(tl) if 'flight' in ph and abs(ph['flight']['rotation']) >= 180]
        if not fl: continue
        b = 'arabian' in k or any(w in k for w in BWD); f = any(w in k for w in FWD) and 'arabian' not in k
        if not (b or f): continue
        i, big = max(fl, key=lambda x: abs(x[1]['rotation']))
        fac = tl[i - 1]['contact']['keys'][-1]['pose'].get('facing', 1) if i and 'contact' in tl[i - 1] else 1
        fwd = (big['rotation'] > 0) == (fac > 0)
        if b and f:   # both named: the take-off direction is the one named first (jump_fwd_half_turn_..._bwd = fwd)
            ib = min(k.find(w) for w in BWD if w in k); jf = min(k.find(w) for w in FWD if w in k); f = jf < ib
        tag = 'OK' if fwd == f else 'MISMATCH'
        if tag != 'OK': bad += tag == 'MISMATCH'
        if tag != 'OK' or show:
            print(tag, k, 'rotation', big['rotation'], 'facing', fac, '->', 'fwd' if fwd else 'bwd', 'expected', 'fwd' if f else 'bwd')
print(bad, 'mismatches')
