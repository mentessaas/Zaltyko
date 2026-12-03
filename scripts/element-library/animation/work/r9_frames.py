"""Dump frames of a spec: index, contact/flight, facing, torso, twist flag, pelvis. Usage:
    python3 work/r9_frames.py specs/<ed>/<key>.json [a:b]"""
import json, io, contextlib, sys, os
sys.path.insert(0, os.getcwd())
import run_spec
s = json.load(open(sys.argv[1]))
with contextlib.redirect_stdout(io.StringIO()):
    sc, tl, fl = run_spec.build(s)
a, b = (map(int, sys.argv[2].split(':')) if len(sys.argv) > 2 else (0, len(tl.frames)))
for i, (p, pel, m) in enumerate(tl.frames[a:b], a):
    j = p.joints(pel)
    print(i, 'C ' + str(m.get('contact')) if m.get('contact') else 'F', 'fac', p.facing, 'torso', round(p.torso), 'tw', m.get('twist'),
          'pel', [round(x) for x in pel], 'ann', [round(x) for x in j['ann']], 'anf', [round(x) for x in j['anf']], 'legn', [round(x) for x in p.leg_n], 'legf', [round(x) for x in p.leg_f])
