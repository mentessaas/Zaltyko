"""fx_straddle_pike_jump(_full_turn)_to_front_lying_support: two-foot take-off, straddle pike in the air (legs
above horizontal, partly face-on so the straddle reads), the body opens and tips forward, hands land, the body
lowers to a front lying support (push-up position) with the toes on the floor."""
import json, copy, os, sys, io, contextlib
sys.path.insert(0, os.getcwd())
import run_spec
W = 'specs/fig-wag-2025-2028/'
two = copy.deepcopy(json.load(open(W + 'fx_stretched_jump_full_turn.json'))['timeline'][0])
for k in two['contact']['keys']: k['pose'].pop('yaw', None); k['pose'].pop('yawPivot', None)


def P(t, arm, leg, front=0, arch=0, head=0, armf=None):
    return {"torso": t, "head": head, "facing": 1, "arch": arch, "front": front, "arm_n": list(arm), "arm_f": list(armf or arm),
            "leg_n": list(leg), "leg_f": list(leg)}


def make(key, twist, rot, land_x, plank, rise):
    sh = [(0.05, P(0, (60, 50), (181, 181))), (0.16, P(0, (50, 50), (160, 160), 0.2)),
          (0.34, P(0, (88, 88), (74, 74), 0.95, -8)), (0.46, P(0, (88, 88), (74, 74), 0.95, -8)),
          (0.78, P(0, (95, 95), (178, 178), 0.0)), (1.0, P(0, (100, 100), (182, 182)))]
    if twist:   # turn first with the body straight, then the straddle
        sh = [(0.05, P(0, (60, 50), (181, 181))), (0.18, P(0, (10, 10), (181, 181))), (0.34, P(0, (5, 5), (181, 181))),
              (0.58, P(0, (88, 88), (74, 74), 0.95, -8)), (0.64, P(0, (88, 88), (74, 74), 0.95, -8)),
              (0.88, P(0, (95, 95), (178, 178))), (1.0, P(0, (100, 100), (182, 182)))]
    t1 = rot
    land = [{"dt": 0, "pose": P(t1, (t1 + 100,) * 2, (t1 + 182,) * 2)},
            {"dt": 0.14, "pose": P((t1 + plank) / 2, (180, 178), ((t1 + plank) / 2 + 180,) * 2)},
            {"dt": 0.24, "pose": P(plank, (180, 180), (plank + 180,) * 2)},
            {"dt": 0.6, "pose": P(plank, (180, 180), (plank + 180,) * 2)}]
    f = {"riseM": rise, "rotation": rot, "land": {"joint": "han", "at": f"floor@{land_x}"},
         "shapes": [{"u": u, "pose": p} for u, p in sh]}
    if twist: f['twist'] = twist; f['twistWindow'] = [0.06, 0.36]
    s = {"elementKey": key, "scene": "floor", "view": "side", "holdS": 0.6,
         "timeline": [copy.deepcopy(two), {"flight": f}, {"contact": {"joint": "han", "at": f"floor@{land_x}", "keys": land}}],
         "poster": {"main": 22 if not twist else 26, "ghosts": [16, 34]}}
    return s


def toe_gap(s):
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, _ = run_spec.build(s)
    p, pel, _ = tl.frames[-1]; j = p.joints(pel)
    return sc.floor_y - max(j['ton'][1], j['tof'][1])


for key, tw in [('fx_straddle_pike_jump_to_front_lying_support', 0), ('fx_straddle_pike_jump_full_turn_to_front_lying_support', 360)]:
    rot = float(os.environ.get('ROT', 80)); lx = float(os.environ.get('LX', 250)); rise = float(os.environ.get('RISE', 0.34))
    lo, hi = 40.0, 89.0                                  # plank trunk angle: toes exactly on the floor
    for _ in range(30):
        mid = (lo + hi) / 2; g = toe_gap(make(key, tw, rot, lx, mid, rise))
        if g > 0: hi = mid
        else: lo = mid
    s = make(key, tw, rot, lx, round(hi, 2), rise)
    json.dump(s, open(W + key + '.json', 'w'), indent=1); print(key, 'plank', round(hi, 2), 'gap', round(toe_gap(s), 2))
