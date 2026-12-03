"""Salto direction vs name: for accepted keys whose name says only backward ('salto_bwd', 'gainer', 'flyaway') or only
forward ('salto_fwd'), the biggest flight must turn backward (screen sign = -facing at take-off) or forward (+facing).
Twisting flights are judged by the take-off facing (the salto direction is set at take-off). Prints mismatches.
Run from scripts/element-library/animation: python3 work/r9_saltodir.py"""
import json, io, contextlib, sys, os
sys.path.insert(0, os.getcwd())
import run_spec
acc = json.load(open('accepted.json')); bad = 0
for ed, ks in acc.items():
    for k in ks:
        b = any(w in k for w in ('salto_bwd', 'gainer', 'flyaway')); f = 'salto_fwd' in k
        if b == f or 'arabian' in k or k.startswith(('mvt_', 'vt_')): continue
        s = json.load(open(f'specs/{ed}/{k}.json'))
        fl = [(i, ph['flight']) for i, ph in enumerate(s['timeline']) if 'flight' in ph]
        if not fl: continue
        i, big = max(fl, key=lambda x: abs(x[1]['rotation']))
        if abs(big['rotation']) < 180: continue
        prev = s['timeline'][i - 1]['contact']['keys'][-1]['pose'] if i > 0 and 'contact' in s['timeline'][i - 1] else None
        fac = (prev or big['shapes'][0]['pose']).get('facing', 1)
        fwd = (big['rotation'] > 0) == (fac > 0)
        if fwd != f: bad += 1; print('MISMATCH', k, 'rotation', big['rotation'], 'facing', fac, '->', 'fwd' if fwd else 'bwd')
print(bad, 'mismatches')
