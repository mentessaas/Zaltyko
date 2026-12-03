"""Final standing posture check. Run from scripts/element-library/animation:
    python3 work/check_lean.py specs/<edition>/<key>.json
For an element that ends standing on the feet, the last frame must show the body upright: the neck
straight above the ankles, lean at most 10 degrees from vertical. Prints OK or FAIL with the lean."""
import json, io, contextlib, sys, os, math
sys.path.insert(0, os.getcwd())
import run_spec
for path in sys.argv[1:]:
    s = json.load(open(path))
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, fl = run_spec.build(s)
    p, pel, _ = tl.frames[-1]; j = p.joints(pel)
    lean = math.degrees(math.atan2(j['neck'][0] - j['ann'][0], j['ann'][1] - j['neck'][1]))
    print(os.path.basename(path)[:-5], 'OK' if abs(lean) <= 10 else 'FAIL', 'final lean %.0f deg' % lean)
