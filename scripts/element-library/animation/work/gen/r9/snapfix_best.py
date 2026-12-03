"""Try the snapfix variants on each key (plain, --arms-up, --shapes, both; with and without the absorption template) and keep the first that passes r9_check
(no problems, no momentum warnings, facing OK, lean OK); otherwise restore the spec and report the best attempt.
Usage: python3 work/gen/r9/snapfix_best.py key [key ...]"""
import sys, os, json, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from lib import path
import snapfix

for key in sys.argv[1:]:
    p = path(key); orig = open(p).read(); best = None
    for arms_up, shapes, tpl in ((False, False, True), (True, False, True), (False, True, True), (True, True, True),
                                 (False, False, False), (True, False, False), (False, True, False), (True, True, False)):
        open(p, 'w').write(orig)
        snapfix.fix(key, arms_up, shapes, tpl)
        r = subprocess.run([sys.executable, 'work/r9_check.py', p], capture_output=True, text=True).stdout
        line = r.splitlines()[0]
        ok = line.startswith('OK') or ('prob=0 mom=0' in line and 'facing=OK' in line and 'REVERSES' not in line)
        if ok:
            print(key, 'FIXED', 'arms_up' if arms_up else '', 'shapes' if shapes else '', '' if tpl else 'no-template', '|', line[:150]); best = 'ok'; break
        best = best or r
    if best != 'ok':
        open(p, 'w').write(orig)
        print(key, 'NOT FIXED (restored) |', best.replace('\n', ' || ')[:300])
