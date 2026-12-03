"""Round 8: WAG floor saltos held in batch 11, rebuilt on accepted WAG passes (entry, take-off and
landing that already pass every check) with element-specific salto shapes.

Shapes are written relative to the trunk (torso 0). After an odd number of half twists the engine
draws the figure mirrored, so shapes after the twist are written mirrored (relative angle -> -angle)
and keep facing 1; the landing contact then uses the mirrored facing (see ANIMATOR.md)."""
import copy, json

W = 'specs/fig-wag-2025-2028/'


def load(key): return json.load(open(W + key + '.json'))


def fix_landing(s):
    """Make the landing contact start exactly at the flight's final drawn limb angles (whole turns)."""
    import io, contextlib, sys, os
    sys.path.insert(0, os.getcwd()); import run_spec
    tl = s['timeline']
    if 'flight' not in tl[-2]: return
    cut = dict(s); cut['timeline'] = tl[:-1]
    with contextlib.redirect_stdout(io.StringIO()):
        _, t, _ = run_spec.build(cut)
    p = t.frames[-1][0]
    ref = {'torso': p.torso, 'arm_n': list(p.arm_n), 'arm_f': list(p.arm_f), 'leg_n': list(p.leg_n), 'leg_f': list(p.leg_f)}
    unwrap_keys(tl[-1]['contact']['keys'], ref)


def save(s): fix_landing(s); json.dump(s, open(W + s['elementKey'] + '.json', 'w'), indent=1)


def P(arm, leg, arch=0, legf=None, armf=None):
    a = list(arm); l = list(leg)
    return {"torso": 0, "head": 0, "facing": 1, "arch": arch, "arm_n": a, "arm_f": list(armf or a),
            "leg_n": l, "leg_f": list(legf or l)}


def mir(p):
    q = dict(p); q['arch'] = p.get('arch', 0)
    for k in ('arm_n', 'arm_f', 'leg_n', 'leg_f'): q[k] = [-x for x in p[k]]
    return q


def mirror_contact(c):
    """Landing contact for the other facing: mirror every limb about the vertical."""
    c = copy.deepcopy(c)
    for k in c['keys']:
        p = k['pose']; R = round(p['torso'] / 360) * 360
        p['torso'] = 2 * R - p['torso']
        for n in ('arm_n', 'arm_f', 'leg_n', 'leg_f'): p[n] = [2 * R - x for x in p[n]]
        p['facing'] = -p.get('facing', 1)
    return c


TUCK = dict(arm=(133, 61), leg=(56, 188), arch=-15)       # from the accepted tucked saltos
PIKE = dict(arm=(72, 66), leg=(44, 46), arch=-10)
OPEN = dict(arm=(16, 16), leg=(180, 180))


LIMBS = ('arm_n', 'arm_f', 'leg_n', 'leg_f')


def near(v, ref): return v + 360 * round((ref - v) / 360)


def unwrap_shapes(shapes, start):
    """Shift each relative limb angle by whole turns so it stays next to the previous shape's value."""
    prev = {k: [x - start['torso'] for x in start[k]] for k in LIMBS}
    for sp in shapes:
        p = sp['pose']; t = p['torso']
        for k in LIMBS:
            rel = [near(x - t, r) for x, r in zip(p[k], prev[k])]
            p[k] = [t + r for r in rel]; prev[k] = rel


def unwrap_keys(keys, start=None):
    prev = start or keys[0]['pose']
    for k in keys:
        p = k['pose']
        p['torso'] = near(p['torso'], prev['torso'])
        for n in LIMBS: p[n] = [near(x, r) for x, r in zip(p[n], prev[n])]
        prev = p


def salto(base, key, rotation=None, rise=None, twist=0, window=None, shapes=None, landing=None):
    s = copy.deepcopy(load(base)); s['elementKey'] = key
    f = s['timeline'][-2]['flight']
    if rotation is not None: f['rotation'] = rotation
    if rise is not None: f['riseM'] = rise
    if twist: f['twist'] = float(twist); f['twistWindow'] = window
    else: f.pop('twist', None); f.pop('twistWindow', None)
    if shapes:
        keep = [sp for sp in f['shapes'] if sp['u'] < shapes[0][0]] if shapes[0][0] > 0.1 else []
        f['shapes'] = keep + [{"u": u, "pose": copy.deepcopy(p)} for u, p in shapes]
        prev = [ph for ph in s['timeline'][:-2] if 'contact' in ph][-1]['contact']['keys'][-1]['pose']
        unwrap_shapes(f['shapes'], prev)
    if landing is not None:
        s['timeline'][-1] = {'contact': landing}
        k0 = landing['keys'][0]['pose']; t = k0['torso']
        end = f['shapes'][-1]['pose']
        for n in LIMBS: end[n] = [end['torso'] + (x - t) for x in k0[n]]
        end['arch'] = k0.get('arch', 0)
        prev = [ph for ph in s['timeline'][:-2] if 'contact' in ph][-1]['contact']['keys'][-1]['pose']
        unwrap_shapes(f['shapes'], prev)
    return s


def last_shape(base):
    return load(base)['timeline'][-2]['flight']['shapes'][-1]['pose']


jobs = []

# --- Arabian saltos: half twist right at take-off, then the salto turns forward (same on-screen spin).
end1 = last_shape('fx_salto_bwd_stretched_half_twist')            # arms overhead, straight
for key, shp in [('fx_arabian_salto_tucked_or_piked', TUCK)]:
    sh = [(0.03, P(OPEN['arm'], OPEN['leg'])), (0.15, P(OPEN['arm'], OPEN['leg'])),
          (0.44, mir(P(shp['arm'], shp['leg'], shp['arch']))), (0.7, mir(P(shp['arm'], shp['leg'], shp['arch']))),
          (0.9, mir(P((40, 40), (170, 182)))), (1.0, end1)]
    jobs.append(salto('fx_salto_bwd_stretched_half_twist', key, twist=180, window=[0.02, 0.15], shapes=sh,
                      landing=mirror_contact(load('fx_salto_bwd_stretched_half_twist')['timeline'][-1]['contact'])))

end2 = last_shape('fx_double_salto_bwd_stretched_half_twist')
for key, shp in [('fx_arabian_double_salto_tucked', TUCK), ('fx_arabian_double_salto_piked', PIKE),
                 ('fx_arabian_double_salto_stretched', dict(arm=(0, 0), leg=(186, 186), arch=0))]:
    sh = [(0.03, P(OPEN['arm'], OPEN['leg'])), (0.13, P(OPEN['arm'], OPEN['leg'])),
          (0.4, mir(P(shp['arm'], shp['leg'], shp['arch']))), (0.7, mir(P(shp['arm'], shp['leg'], shp['arch']))),
          (0.95, mir(P((60, 60), (172, 180)))), (1.0, end2)]
    jobs.append(salto('fx_double_salto_bwd_stretched_half_twist', key, twist=180, window=[0.02, 0.13], shapes=sh))

# --- Whip (tempo): low, fast, arched, straight legs; no tuck.
end0 = last_shape('fx_salto_bwd_tuck_pike_or_stretched')
for key, base, tw, win, arch in [('fx_whip_salto_bwd', 'fx_salto_bwd_tuck_pike_or_stretched', 0, None, 24),
                                 ('fx_whip_salto_bwd_half_twist', 'fx_salto_bwd_stretched_half_twist', 180, [0.3, 0.75], 10),
                                 ('fx_whip_salto_bwd_full_twist', 'fx_salto_bwd_tuck_pike_or_stretched', 360, [0.25, 0.8], 10)]:
    odd = tw % 360 == 180
    endp = last_shape(base)
    sh = [(0.04, P((20, 20), (182, 182))), (0.25, P((-10, -10), (195, 195), arch)), (0.45, P((-20, -20), (198, 198), arch)),
          (0.8, P((10, 10), (192, 192), arch * 0.5)), (0.95, P((30, 30), (178, 182)))]
    if odd: sh = sh[:3] + [(u, mir(p)) for u, p in sh[3:]]
    sh.append((1.0, endp))
    w = salto(base, key, rise=0.45, twist=tw, window=win, shapes=sh,
              landing=mirror_contact(load(base)['timeline'][-1]['contact']) if odd else None)
    w['timeline'][-2]['flight']['land']['at'] = 'floor@85'; w['timeline'][-1]['contact']['at'] = 'floor@85'
    jobs.append(w)

# --- Forward saltos with half twist (tucked), landing mirrored.
for key, base, rot in [('fx_salto_fwd_tucked_or_piked_half_or_full_twist', 'fx_salto_fwd_tucked_or_piked', 360),
                       ('fx_double_salto_fwd_tucked_half_twist_or_piked', 'fx_double_salto_fwd_tucked', 720)]:
    b = load(base); bf = b['timeline'][-2]['flight']; tuck = None
    for sp in bf['shapes']:
        if sp['pose'].get('arch') == -15.0: tuck = sp['pose']; break
    t = tuck['torso']
    TK = P([x - t for x in tuck['arm_n']], [x - t for x in tuck['leg_n']], -15)
    endb = bf['shapes'][-1]['pose']; te = endb['torso']
    END = P([x - te for x in endb['arm_n']], [x - te for x in endb['leg_n']])
    if rot == 360:
        sh = [(0.46, TK), (0.66, P((30, 30), (180, 180))),
              (0.86, mir(P((30, 30), (180, 180)))), (1.0, mir(END))]
        win = [0.64, 0.88]
    else:
        sh = [(0.56, TK), (0.82, P((40, 40), (178, 182))),
              (0.93, mir(P((40, 40), (178, 182)))), (1.0, mir(END))]
        win = [0.8, 0.95]
    jobs.append(salto(base, key, twist=180, window=win, shapes=sh, landing=mirror_contact(b['timeline'][-1]['contact'])))

# --- Round-off alone: the accepted pass up to the round-off landing, then absorb and stand.
b = load('fx_salto_bwd_tuck_pike_or_stretched'); s = copy.deepcopy(b); s['elementKey'] = 'fx_round_off'
s['timeline'] = s['timeline'][:-2]
c = s['timeline'][-1]['contact']; k0 = c['keys'][0]
t0 = k0['pose']['torso']
c['keys'] = [k0,
             {"dt": 0.12, "pose": {"torso": -352, "head": 0, "facing": 1, "arm_n": [-352 + 45, -352 + 40], "arm_f": [-352 + 45, -352 + 40], "leg_n": [-352 + 160, -352 + 214], "leg_f": [-352 + 160, -352 + 214]}},
             {"dt": 0.2, "pose": {"torso": -358, "head": 0, "facing": 1, "arm_n": [-358 + 20, -358 + 15], "arm_f": [-358 + 20, -358 + 15], "leg_n": [-358 + 172, -358 + 196], "leg_f": [-358 + 172, -358 + 196]}},
             {"dt": 0.3, "pose": {"torso": -360, "head": 0, "facing": 1, "arm_n": [-360, -360], "arm_f": [-360, -360], "leg_n": [-180, -180], "leg_f": [-180, -180]}},
             {"dt": 0.3, "pose": {"torso": -360, "head": 0, "facing": 1, "arm_n": [-360, -360], "arm_f": [-360, -360], "leg_n": [-180, -180], "leg_f": [-180, -180]}}]
unwrap_keys(c['keys'])
s['poster'] = {"main": 32, "ghosts": [24, 40]}
jobs.append(s)

for s in jobs: save(s); print(s['elementKey'])
