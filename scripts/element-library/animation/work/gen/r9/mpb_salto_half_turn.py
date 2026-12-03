"""Parallel bars: giant swing backward + backward salto with half twist, five elements that shared two timelines.
They differ only in the salto shape and in how the gymnast is caught, so each one now shows its own catch and the
first swing after it (round 8 ended every one of them on the catch frame):
  Fokin      stretched salto, catch on the upper arms, swing down in upper-arm support.
  Matsunaga  tucked salto (the twist after the tuck opens), same upper-arm catch.
  Torres     stretched salto, catch in support on straight arms on top of the rails just before the vertical and
             stop there (a swing down from that catch would need the shoulders over-extended with the chest up).
  Solis      stretched salto turning a little further, catch in hang under the rails, swing in hang.
  Chartrand  NOT changed: a hang at the rail ends needs ~1.8 m of room beyond the end of the rails for the hanging
             swing; the parallel bars scene ends 0.5 m past the rails, so every variant tried (catch at rail@45..100,
             shorter swing, arms by the sides) left the canvas. It keeps the round-8 timeline (now its own).
Base: the accepted giant swing and release of the Fokin / Solis specs (unchanged)."""
import sys, os, copy, json
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save, near, flight_end_pose, LIMBS, built

UA = load('mpb_hg_fokin_giant_swing_bwd_salto_half_turn_straight_upper_arm')
HG = load('mpb_hg_solis_giant_swing_bwd_salto_half_turn_hang')
BASE_UA = json.load(open('work/gen/r9/base_mpb_ua.json')) if os.path.exists('work/gen/r9/base_mpb_ua.json') else copy.deepcopy(UA['timeline'])
BASE_HG = json.load(open('work/gen/r9/base_mpb_hg.json')) if os.path.exists('work/gen/r9/base_mpb_hg.json') else copy.deepcopy(HG['timeline'])
json.dump(BASE_UA, open('work/gen/r9/base_mpb_ua.json', 'w')); json.dump(BASE_HG, open('work/gen/r9/base_mpb_hg.json', 'w'))


def pose(t, arms, legs, facing=-1, front=0, **kw):
    p = {'torso': t, 'arm_n': list(arms[0]), 'arm_f': list(arms[1]), 'leg_n': list(legs[0]), 'leg_f': list(legs[1]),
         'head': 0, 'facing': facing, 'front': front}
    p.update(kw); return p


def after(spec, joint, at, keys, under):
    """Append a contact phase that starts at the flight's last frame and goes through `keys` [(dt, fn(end)->pose)]."""
    end = flight_end_pose(spec, landing=True)
    p0 = {'torso': end['torso'], **{k: list(end[k]) for k in LIMBS}, 'head': 0, 'facing': -1,
          'front': spec['timeline'][-1]['flight']['shapes'][-1]['pose'].get('front', 0)}
    ks = [{'dt': 0, 'pose': p0}]
    ref = {k: p0[k] for k in LIMBS}; tref = p0['torso']
    for dt, fn in keys:
        q = fn(p0)
        q['torso'] = near(q['torso'], tref); tref = q['torso']
        for k in LIMBS: q[k] = [near(a, r) for a, r in zip(q[k], ref[k])]; ref[k] = q[k]
        ks.append({'dt': dt, 'pose': q})
    c = {'joint': joint, 'at': at, 'keys': ks}
    if under: c['underBar'] = True
    spec['timeline'].append({'contact': c})


def upper_arm(key, tucked):
    s = load(key); s['timeline'] = copy.deepcopy(BASE_UA)
    f = s['timeline'][-1]['flight']
    if tucked:
        T = lambda u, ln, a=(0, 0): {'u': u, 'pose': pose(0, (list(a), list(a)), (ln, ln), facing=1)}
        f['shapes'] = [T(0.06, [165, 176]), T(0.3, [50, 170]), T(0.4, [50, 170]), T(0.62, [165, 176], (100, 75)),
                       T(0.7, [180, 180], (145, 110))] + [sh for sh in f['shapes'] if sh['u'] >= 0.76]
        f['twistWindow'] = [0.62, 0.86]
    # upper-arm support: shoulders on the rails, upper arms along them; the body swings down between the rails
    arms = lambda p: ([268, 272], [268, 272])   # upper arms and forearms along the rails, in front of the chest
    after(s, 'shn', f['land']['at'], [
        (0.20, lambda p: pose(p['torso'] - 30, arms(p), ([p['torso'] - 30 + 180] * 2, [p['torso'] - 30 + 180] * 2), front=0)),
        (0.15, lambda p: pose(p['torso'] - 60, arms(p), ([p['torso'] - 60 + 180] * 2, [p['torso'] - 60 + 180] * 2), front=0)),
        (0.35, lambda p: pose(p['torso'] - 135, arms(p), ([p['torso'] - 135 + 180] * 2, [p['torso'] - 135 + 180] * 2), front=0)),
        (0.35, lambda p: pose(p['torso'] - 175, arms(p), ([p['torso'] - 175 + 175] * 2, [p['torso'] - 175 + 175] * 2), front=0)),
    ], under=True)
    return s


def support(key):
    s = load(key); s['timeline'] = copy.deepcopy(BASE_UA)
    f = s['timeline'][-1]['flight']
    f['land'] = {'joint': 'han', 'at': [185, 153]}
    for sh in f['shapes']:   # straight arms reaching for the rails instead of the upper-arm frame
        sh['pose']['front'] = 0
        if sh['u'] >= 0.76: sh['pose']['arm_n'] = sh['pose']['arm_f'] = [0, 0]
    # support: hands on top of the rails, straight arms, the body swings down from the high catch
    f['rotation'] = -310.0   # arrive just before the vertical and stop in support on straight arms
    after(s, 'han', [185, 153], [
        (0.25, lambda p: pose(p['torso'] - 12, ([p['torso'] - 12] * 2,) * 2, ([p['torso'] - 12 + 180] * 2,) * 2)),
        (0.25, lambda p: pose(p['torso'] - 15, ([p['torso'] - 15] * 2,) * 2, ([p['torso'] - 15 + 180] * 2,) * 2)),
        (0.60, lambda p: pose(p['torso'] - 15, ([p['torso'] - 15] * 2,) * 2, ([p['torso'] - 15 + 180] * 2,) * 2)),
    ], under=False)
    return s


def hang(key, x_catch, shift=0, rise=None):
    s = load(key); s['timeline'] = copy.deepcopy(BASE_HG)
    c0, f = s['timeline'][0]['contact'], s['timeline'][-1]['flight']
    if shift: c0['at'] = f'rail@{185 + shift}'
    f['rotation'] = -430.0
    if rise: f['riseM'] = rise
    f['land'] = {'joint': 'han', 'at': f'rail@{x_catch}', 'underBar': True}
    for sh in f['shapes']:   # arms stay overhead to catch the rails in hang
        sh['pose']['front'] = 0; sh['pose']['arm_n'] = sh['pose']['arm_f'] = [0, 0]
    after(s, 'han', f'rail@{x_catch}', [
        (0.30, lambda p: pose(p['torso'] - 45, ([p['torso'] - 45] * 2,) * 2, ([p['torso'] - 45 + 180] * 2,) * 2)),
        (0.35, lambda p: pose(p['torso'] - 95, ([p['torso'] - 95] * 2,) * 2, ([p['torso'] - 95 + 180] * 2,) * 2)),
        (0.35, lambda p: pose(p['torso'] - 120, ([p['torso'] - 120] * 2,) * 2, ([p['torso'] - 120 + 185] * 2,) * 2)),
    ], under=True)
    return s


if __name__ == '__main__':
    out = {
        'mpb_hg_fokin_giant_swing_bwd_salto_half_turn_straight_upper_arm': upper_arm('mpb_hg_fokin_giant_swing_bwd_salto_half_turn_straight_upper_arm', False),
        'mpb_hg_matsunaga_giant_swing_bwd_salto_half_turn_upper_arm': upper_arm('mpb_hg_matsunaga_giant_swing_bwd_salto_half_turn_upper_arm', True),
        'mpb_hg_torres_giant_swing_bwd_salto_half_turn_support': support('mpb_hg_torres_giant_swing_bwd_salto_half_turn_support'),
        'mpb_hg_solis_giant_swing_bwd_salto_half_turn_hang': hang('mpb_hg_solis_giant_swing_bwd_salto_half_turn_hang', 185),
    }
    only = sys.argv[1:]
    for k, s in out.items():
        if not only or any(o in k for o in only): print(save(s))
