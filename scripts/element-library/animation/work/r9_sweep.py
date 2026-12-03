"""Round 9 sweep: r8_check over every accepted spec, in parallel. Run from scripts/element-library/animation:
    python3 work/r9_sweep.py [OUT.txt]
Prints one r8_check line per accepted key (FAIL lines first) and also flags flights whose
spin sign differs from the contact phase right before them (spin of the trunk on screen)."""
import json, sys, os, subprocess
from concurrent.futures import ProcessPoolExecutor
sys.path.insert(0, os.getcwd())

def one(p):
    r = subprocess.run([sys.executable, 'work/r9_check.py', p], capture_output=True, text=True)
    return r.stdout + r.stderr

if __name__ == '__main__':
    acc = json.load(open('accepted.json'))
    paths = [f'specs/{e}/{k}.json' for e, ks in acc.items() for k in ks]
    with ProcessPoolExecutor(8) as ex:
        res = list(ex.map(one, paths))
    res.sort(key=lambda s: (not s.startswith('FAIL'), s))
    out = ''.join(res)
    if len(sys.argv) > 1: open(sys.argv[1], 'w').write(out)
    print(out)
    print(sum(r.startswith('FAIL') for r in res), 'FAIL of', len(res))
