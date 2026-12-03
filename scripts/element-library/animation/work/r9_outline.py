"""Print a spec's timeline outline. Usage: python3 work/r9_outline.py specs/<ed>/<key>.json [--full]"""
import json, sys
s = json.load(open(sys.argv[1])); full = '--full' in sys.argv
def P(p): return {k: (round(v, 1) if isinstance(v, (int, float)) else [round(x, 1) for x in v] if isinstance(v, list) else v) for k, v in p.items()}
print(s['elementKey'], s.get('scene'), {k: v for k, v in s.items() if k not in ('timeline', 'elementKey', 'scene')})
for ph in s['timeline']:
    k = list(ph)[0]; v = ph[k]
    if k == 'flight':
        print('FLIGHT', {x: v[x] for x in v if x != 'shapes'})
        for sh in v['shapes']: print('    u', sh['u'], P(sh['pose']) if full else sh['pose'].get('facing'))
    else:
        print('CONTACT', {x: v[x] for x in v if x != 'keys'})
        for kk in v['keys']: print('    dt', round(kk['dt'], 3), P(kk['pose']) if full else (kk['pose'].get('facing'), round(kk['pose'].get('torso', 0))))
