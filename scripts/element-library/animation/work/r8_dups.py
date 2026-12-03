"""Duplicate timelines among exported animations: same 'frames' array (joint data) in two files.
Run from scripts/element-library/animation:  python3 work/r8_dups.py [key ...]
Without keys it lists every group of identical frames; with keys, only groups that contain one of them."""
import json, hashlib, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[4] / 'src/modules/element-library/data'
groups = {}
for f in sorted(ROOT.glob('*/animaciones/*.json')):
    d = json.loads(f.read_text())
    h = hashlib.sha1(json.dumps(d['frames']).encode()).hexdigest()
    groups.setdefault(h, []).append(f'{d["edition"]}/{d["elementKey"]}')
want = set(sys.argv[1:])
n = 0
for h, ks in groups.items():
    if len(ks) > 1 and (not want or any(k.split('/')[1] in want for k in ks)):
        print('DUP', ks); n += 1
print(f'{sum(len(v) for v in groups.values())} files, {n} duplicate groups')
