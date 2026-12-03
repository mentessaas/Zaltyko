"""bb_dismount_aerial_cartwheel_into_salto_bwd_tucked (Kim): round 8 drew only a tucked salto turning FORWARD (facing
+1, clockwise, travelling +x), with no aerial cartwheel. Now: an aerial cartwheel along the beam towards its end
(face-on poses, turning in the picture plane, kicking leg lands first, then the other), a quarter turn on the second
foot so the back faces the end (facing -1, side view), and the tucked backward salto off the end (clockwise = backward
for facing -1) onto the mat. The salto, its take-off and its landing are the round-8 ones mirrored left-right."""
import sys, os, copy, json, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save, near, engine_joint_before, joints_at
from authoring import leg_to
TOP = 330 - round(1.25 * 85)
LIMBS = ('arm_n', 'arm_f', 'leg_n', 'leg_f')


def P(t, an, af, ln, lf, front=1, facing=-1):
    return {'torso': t, 'arm_n': list(an), 'arm_f': list(af), 'leg_n': list(ln), 'leg_f': list(lf), 'head': 0,
            'facing': facing, 'front': front}


def mirror(p):
    q = copy.deepcopy(p); q['torso'] = -q['torso']
    for n in LIMBS: q[n] = [-a for a in q[n]]
    q['head'] = -q.get('head', 0); q['facing'] = -q.get('facing', 1); q['front'] = 0
    return q


orig = json.loads(subprocess.run(['git', 'show', 'origin/main:scripts/element-library/animation/specs/fig-wag-2025-2028/'
                                  'bb_dismount_aerial_cartwheel_into_salto_bwd_tucked.json'], capture_output=True, text=True).stdout)
take = [mirror(k['pose']) for k in orig['timeline'][0]['contact']['keys']]
fl = copy.deepcopy(orig['timeline'][1]['flight'])
fl['shapes'] = [{'u': sh['u'], 'pose': mirror(sh['pose'])} for sh in fl['shapes']]   # rotation +360: backward for facing -1
land = [{'dt': k['dt'], 'pose': mirror(k['pose'])} for k in orig['timeline'][2]['contact']['keys']]

x0 = 150.0; x1 = 170.0
c1 = [(0, P(0, (20, 20), (-15, -15), (180, 180), (180, 180))),
      (0.25, P(10, (40, 40), (5, 5), (160, 200), (210, 210))),
      (0.18, P(45, (105, 105), (-20, -20), (192, 192), (265, 265)))]
rot = 255.0
shapes = [{'u': 0.3, 'pose': P(0, (95, 95), (-95, -95), (115, 115), (245, 245))},
          {'u': 0.8, 'pose': P(0, (95, 95), (-95, -95), (115, 115), (245, 245))},
          {'u': 1.0, 'pose': P(0, (95, 95), (-95, -95), (118, 118), (240, 240))}]
k0 = P(45 + rot, (45 + rot + 95,) * 2, (45 + rot - 95,) * 2, (45 + rot + 118,) * 2, (45 + rot + 240,) * 2)
k1 = P(335, (420, 420), (265, 265), (460, 460), (525, 535))
k2 = P(352, (410, 410), (300, 300), (500, 515), (530, 540))
pel = (x1 + 10, TOP - 68)
leg_to(k2, pel, 'f', (x1, TOP), 1); leg_to(k2, pel, 'n', (x1 + 20, TOP), -1)
for n in ('leg_n', 'leg_f'): k2[n] = [near(a, r) for a, r in zip(k2[n], k1[n])]
# on the second foot: close, quarter turn to side view with the back to the end, then the round-8 take-off (mirrored)
t0 = copy.deepcopy(take[0]); t0['torso'] += 360
for n in LIMBS: t0[n] = [near(a + 360, r) for a, r in zip(t0[n], k2[n])]
mid = copy.deepcopy(t0); mid['torso'] = (k2['torso'] + t0['torso']) / 2
for n in LIMBS: mid[n] = [(a + b) / 2 for a, b in zip(k2[n], t0[n])]
mid['leg_f'] = [near(215, t0['leg_f'][0])] * 2   # free leg straight and raised forward (foot clear of the beam)
mid['arm_n'] = list(t0['arm_n']); mid['arm_f'] = list(t0['arm_f']); mid['front'] = 1
lift = copy.deepcopy(k2)
lift['leg_f'] = [k2['leg_f'][0] + 3, k2['leg_f'][1] + 30]   # first lift the free foot off the beam (knee bends)
mid2 = copy.deepcopy(mid); mid2['front'] = 0     # quarter turn to the side view with the free foot still up
c3 = [(0, k2), (0.12, lift), (0.15, mid), (0.15, mid2), (0.15, t0)]
prev = t0
for k, d in zip(take[1:], [kk['dt'] for kk in orig['timeline'][0]['contact']['keys'][1:]]):
    q = copy.deepcopy(k); q['torso'] += 360
    for n in LIMBS: q[n] = [near(a + 360, r) for a, r in zip(q[n], prev[n])]
    c3.append((d, q)); prev = q
ref = {n: [a - prev['torso'] for a in prev[n]] for n in LIMBS}   # shapes are relative: keep the same turn as the take-off
for sh in fl['shapes']:
    for n in LIMBS:
        sh['pose'][n] = [near(a, r) for a, r in zip(sh['pose'][n], ref[n])]; ref[n] = sh['pose'][n]
for k in land:
    p = k['pose']; p['torso'] += 1080
    for n in LIMBS: p[n] = [a + 1080 for a in p[n]]
tl = [{'contact': {'joint': 'ton', 'at': f'beam@{x0}', 'keys': [{'dt': d, 'pose': p} for d, p in c1]}},
      {'flight': {'riseM': 0.42, 'rotation': rot, 'shapes': shapes, 'land': {'joint': 'tof', 'at': f'beam@{x1}'}}},
      {'contact': {'joint': 'tof', 'at': f'beam@{x1}', 'keys': [{'dt': 0, 'pose': k0}, {'dt': 0.14, 'pose': k1}, {'dt': 0.12, 'pose': k2}]}},
      {'contact': {'joint': 'ton', 'at': 'beam@0', 'keys': [{'dt': d, 'pose': p} for d, p in c3]}},
      {'flight': fl},
      {'contact': {'joint': 'ton', 'at': fl['land']['at'], 'keys': land}}]
s = load('bb_dismount_aerial_cartwheel_into_salto_bwd_tucked')
s['timeline'] = tl
from lib import flight_end_pose
end = flight_end_pose(s, -1, landing=True); ref = {n: end[n] for n in LIMBS}
for k in land:   # landing limbs continuous with the touchdown frame
    for n in LIMBS: k['pose'][n] = [near(a, r) for a, r in zip(k['pose'][n], ref[n])]; ref[n] = k['pose'][n]; s['poster'] = {'main': 60, 'ghosts': [20, 50]}
t = engine_joint_before(s, 3, 'ton')
print('second foot', [round(a, 1) for a in t])
tl[3]['contact']['at'] = [round(t[0], 2), round(t[1], 2)]   # exactly where the face-on foot is drawn (1.7 px over the top)
fl['land']['at'] = tl[5]['contact']['at'] = [round(t[0] + 120, 2), 322]   # same 120 px salto travel as round 8
print(save(s))
