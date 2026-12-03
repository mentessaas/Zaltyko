"""Round 8: WAG floor leaps and jumps held in batch 10, built on the accepted fx_split_ring_leap (run-in,
one-foot take-off, ring with arched back and the back foot near the head, one-foot landing)."""
import copy, json, sys, os
sys.path.insert(0, os.getcwd())
from importlib import import_module
g = import_module('work.gen.fx_wag11') if False else None

W = 'specs/fig-wag-2025-2028/'
LIMBS = ('arm_n', 'arm_f', 'leg_n', 'leg_f')


def load(k): return json.load(open(W + k + '.json'))


def near(v, ref): return v + 360 * round((ref - v) / 360)


def rel(p): return {k: [x - p['torso'] for x in p[k]] for k in LIMBS}


def P(arm_n, arm_f, leg_n, leg_f, arch=0, head=0, yaw=0):
    return {"torso": 4, "head": head, "facing": 1, "yawPivot": "pelvis", "arch": arch, "yaw": yaw,
            "arm_n": [4 + a for a in arm_n], "arm_f": [4 + a for a in arm_f],
            "leg_n": [4 + a for a in leg_n], "leg_f": [4 + a for a in leg_f]}


def swap(p):
    q = copy.deepcopy(p); q['leg_n'], q['leg_f'] = p['leg_f'], p['leg_n']; q['arm_n'], q['arm_f'] = p['arm_f'], p['arm_n']
    return q


def mir(p):
    q = copy.deepcopy(p); t = p['torso']
    for k in LIMBS: q[k] = [2 * t - x for x in p[k]]
    return q


def mirror_keys(keys):
    keys = copy.deepcopy(keys)
    for k in keys:
        p = k['pose']; R = round(p['torso'] / 360) * 360
        p['torso'] = 2 * R - p['torso']
        for n in LIMBS: p[n] = [2 * R - x for x in p[n]]
        p['facing'] = -p.get('facing', 1)
    return keys


RING = dict(arm_n=(-53, -57), arm_f=(-43, -49), front=(80, 80), back=(276, 366), arch=45, head=-25)
ref = load('fx_split_ring_leap')
TL = ref['timeline']
leap = TL[4]['flight']; land = TL[5]['contact']


def ring(front_leg='n'):
    p = P(RING['arm_n'], RING['arm_f'], RING['front'], RING['back'], RING['arch'], RING['head'])
    return p if front_leg == 'n' else swap(p)


def build(key, shapes, rise=0.34, twist=0, window=None, land_joint='ton', land_keys=None, land_at=230.0,
          takeoff=None, prefix=None, poster=None, unwrap=False):
    s = copy.deepcopy(ref); s['elementKey'] = key
    tl = s['timeline'][:4] if prefix is None else prefix
    if takeoff is not None: tl = tl[:-1] + [takeoff] if prefix is None else tl
    f = {"riseM": rise, "rotation": 0, "land": {"joint": land_joint, "at": f"floor@{land_at}"},
         "shapes": [{"u": u, "pose": p} for u, p in shapes]}
    for a, b in (zip(f['shapes'], f['shapes'][1:]) if unwrap else []):
        for n in LIMBS: b['pose'][n] = [near(x, y) for x, y in zip(b['pose'][n], a['pose'][n])]
    if twist: f['twist'] = twist; f['twistWindow'] = window
    lk = copy.deepcopy(land_keys if land_keys is not None else land['keys'])
    s['timeline'] = copy.deepcopy(tl) + [{"flight": f}, {"contact": {"joint": land_joint, "at": f"floor@{land_at}", "keys": lk}}]
    # landing contact starts at the flight's last shape
    end = shapes[-1][1]; k0 = lk[0]['pose']; d = k0['torso'] - end['torso']
    for n in LIMBS: k0[n] = [x + d for x in end[n]]
    k0['arch'] = end.get('arch', 0)
    for k in lk[1:]:
        for n in LIMBS: k['pose'][n] = [near(x, y) for x, y in zip(k['pose'][n], k0[n])]
    if poster: s['poster'] = poster
    json.dump(s, open(W + key + '.json', 'w'), indent=1)
    return s


ref_shapes = {round(sp['u'], 3): sp['pose'] for sp in leap['shapes']}
U = sorted(ref_shapes)
tail = [(u, ref_shapes[u]) for u in U if u >= 0.6]           # ring hold, opening, landing shape (front leg = n)

def close_feet(keys, support='n'):
    """Add a last key: free foot brought next to the support foot, upright, arms down a little."""
    k = copy.deepcopy(keys[-1]); p = k['pose']; t = p['torso']
    free = 'leg_f' if support == 'n' else 'leg_n'; sup = 'leg_' + support
    p[sup] = [near(t + 180, x) for x in p[sup]]; p[free] = [near(t + 180, x) for x in p[free]]
    p['torso'] = round(t / 360) * 360
    keys.append({"dt": 0.3, "pose": p}); keys.append({"dt": 0.25, "pose": copy.deepcopy(p)})
    return keys


LK = close_feet(copy.deepcopy(land['keys']))
LKs = close_feet([{"dt": k['dt'], "pose": swap(k['pose'])} for k in land['keys']], 'f')

# 1. Switch leap to ring: free leg (n) kicks forward, both legs scissor, leg n goes back into the ring.
RING2 = lambda f: (lambda p: p if f == 'n' else swap(p))(P(RING['arm_n'], RING['arm_f'], RING['front'], (276, 322), 40, -22))
end_sw = swap(ref_shapes[U[-1]])
sw = [(0.07, P((97, 85), (92, 82), (122, 122), (209, 215), 2)),
      (0.66, RING2('f')), (0.7, RING2('f')), (1.0, end_sw)]
build('fx_switch_leap_ring', sw, rise=0.34, land_joint='tof', land_keys=LKs, poster={"main": 42, "ghosts": [37, 46]})

# 2. Prat: split leap to ring, then a full turn starting from the ring (legs stay split while turning).
pr = [(U[0], ref_shapes[U[0]]), (0.6, RING2('n')), (0.64, RING2('n')),
      (0.82, P((-20, -20), (-10, -10), (120, 122), (250, 290), 15, -6)), (1.0, ref_shapes[U[-1]])]
build('fx_prat_split_ring_leap_full_turn', pr, rise=0.34, twist=360, window=[0.6, 0.94], land_keys=LK,
      poster={"main": 30, "ghosts": [26, 36]})

LAND_SK = float(os.environ.get('LAND_SK', 205))
# 3. Sankova: switch leap to ring, then a half turn after the ring; lands facing the other way.
end_m = mir(end_sw)
sk = [(0.07, P((97, 85), (92, 82), (122, 122), (209, 215), 2)),
      (0.3, P((6, 6), (2, 2), (170, 172), (188, 190), 0)),
      (0.7, mir(RING2('f'))), (0.74, mir(RING2('f'))), (1.0, end_m)]
build('fx_switch_leap_ring_half_turn_sankova', sk, rise=0.34, twist=180, window=[0.18, 0.34], land_joint='tof', land_at=LAND_SK, unwrap=True,
      land_keys=mirror_keys(LKs), poster={"main": 41, "ghosts": [36, 45]})

# 4. Ferrari: tour jete (kick forward, turn while the legs switch) with an extra half turn (360 in all), ring at the end.
fe = [(0.07, P((97, 85), (92, 82), (122, 122), (209, 215), 2)),
      (0.66, RING2('f')), (0.7, RING2('f')), (1.0, end_sw)]
build('fx_ferrari_tour_jete_ring_extra_half_turn', fe, rise=0.34, twist=360, window=[0.08, 0.62], land_joint='tof',
      land_keys=LKs, poster={"main": 44, "ghosts": [36, 40]})

# 5. Sissone to ring, one-foot landing: two-foot take-off (feet together, plie), split with ring, land on the front foot.
two = copy.deepcopy(load('fx_stretched_jump_full_turn')['timeline'][0])
for k in two['contact']['keys']: k['pose'].pop('yaw', None); k['pose'].pop('yawPivot', None)
LAND_SI = float(os.environ.get('LAND_SI', 190))
si = [(0.05, P((60, 50), (56, 46), (182, 182), (182, 182), 0)), (0.62, RING2('n')), (0.68, RING2('n')), (1.0, ref_shapes[U[-1]])]
build('fx_sissone_ring_one_foot_landing', si, rise=0.32, land_joint='ton', land_keys=LK, land_at=LAND_SI, prefix=[two],
      poster={"main": 25, "ghosts": [20, 30]})

# 6. Tuck jump opening to cross split: two-foot take-off, tuck first, then front/back split, two-foot landing.
L2 = copy.deepcopy(load('fx_stretched_jump_full_turn')['timeline'][2]['contact']['keys'])
for k in L2: k['pose'].pop('yaw', None); k['pose'].pop('yawPivot', None)
L2.append({"dt": 0.25, "pose": copy.deepcopy(L2[-1]['pose'])})
L2[-1]['pose']['arm_n'] = [176, 178]; L2[-1]['pose']['arm_f'] = [178, 182]; L2[-2]['dt'] = 0.3
tj = [(0.04, P((40, 30), (36, 26), (181, 181), (181, 181))), (0.25, P((95, 80), (90, 75), (115, 205), (115, 205))),
      (0.33, P((95, 80), (90, 75), (115, 205), (115, 205))), (0.68, P((40, 20), (60, 40), (85, 85), (252, 252), 4)),
      (0.74, P((40, 20), (60, 40), (85, 85), (252, 252), 4)), (1.0, P((40, 30), (30, 20), (173, 174), (175, 176)))]
build('fx_tuck_jump_to_cross_split', tj, rise=0.38, land_joint='ton', land_keys=L2, land_at=float(os.environ.get('LAND_TJ', 180)),
      prefix=[two], poster={"main": 24, "ghosts": [19, 29]})
