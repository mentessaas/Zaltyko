"""WAG floor aerials, held after round 8 (salto-height flight, 4.6 m of travel, cartwheel with the legs together).
An aerial is a walkover / cartwheel without hands: a low flight (centre of mass ~0.3 m above take-off, hips only a
little above standing height), about one body length between the take-off foot and the landing foot, the legs in a
wide split all through the flight, landing on the kicking leg first and then on the other one.
  fx_aerial_cartwheel_or_aerial_roundoff: front view (the cartwheel turns in the picture plane), travel +x, clockwise.
  fx_aerial_walkover_fwd: side view, facing +1, travel +x, forward (clockwise) with a slight arch."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import save, foot_to_floor, joints_at, near, engine_joint_before
from authoring import leg_to

FLOOR = 268


def P(torso, an, af, ln, lf, arch=0, head=0):
    return {'torso': torso, 'arm_n': list(an), 'arm_f': list(af), 'leg_n': list(ln), 'leg_f': list(lf),
            'head': head, 'facing': 1, 'arch': arch}


def R(t, p):   # relative -> absolute
    q = copy.deepcopy(p); q['torso'] = t
    for k in ('arm_n', 'arm_f', 'leg_n', 'leg_f'): q[k] = [t + a for a in p[k]]
    return q


def cartwheel():
    x0 = 100.0
    # take-off on the lead (near) leg, trail (far) leg kicks up and over; legs ~140 deg apart in the air
    c1 = [
        (0, P(0, (20, 20), (-15, -15), (180, 180), (180, 180))),                 # stand, arms up
        (0.30, P(6, (25, 25), (-5, -5), (150, 205), (205, 205))),                # step into the lunge
        (0.20, P(28, (60, 60), (20, 20), (160, 200), (235, 235))),               # lean into the travel, trail leg lifts
        (0.16, P(52, (105, 105), (-20, -20), (195, 195), (280, 280))),           # push: arms open, trail leg kicks
    ]
    air = {'arm_n': (95, 95), 'arm_f': (-95, -95), 'leg_n': (112, 112), 'leg_f': (248, 248)}
    rel0 = {'arm_n': (53, 53), 'arm_f': (-72, -72), 'leg_n': (143, 143), 'leg_f': (228, 228)}
    shapes = [{'u': 0.3, 'pose': P(0, *[air[k] for k in ('arm_n', 'arm_f', 'leg_n', 'leg_f')])},
              {'u': 0.8, 'pose': P(0, *[air[k] for k in ('arm_n', 'arm_f', 'leg_n', 'leg_f')])},
              {'u': 1.0, 'pose': P(0, (95, 95), (-95, -95), (115, 115), (240, 240))}]
    rot = 248.0
    t_land = 52 + rot                      # 300: first (trail) foot lands with the body still 60 deg over
    x1 = x0 + 120                          # about one body length
    k0 = R(t_land, {'arm_n': [95, 95], 'arm_f': [-95, -95], 'leg_n': [115, 115], 'leg_f': [240, 240]})
    k1 = P(332, (420, 420), (262, 262), (455, 455), (520, 535))
    k2 = P(352, (420, 420), (290, 290), (500, 515), (530, 540))
    x2 = x1 + 46
    pel = (x1 + 20, FLOOR - 64)                     # wide stance, both knees a little bent
    leg_to(k2, pel, 'f', (x1, FLOOR), 1); leg_to(k2, pel, 'n', (x2, FLOOR), -1)
    k2['leg_n'] = [near(a, r) for a, r in zip(k2['leg_n'], k1['leg_n'])]
    k2['leg_f'] = [near(a, r) for a, r in zip(k2['leg_f'], k1['leg_f'])]
    j, pel2 = joints_at(k2, 'tof', (x1, FLOOR)); x2 = round(j['ton'][0], 2)
    print('cartwheel second foot', [round(a, 1) for a in j['ton']], 'pelvis', [round(a, 1) for a in pel2])
    c3 = [(0, k2),
          (0.20, P(357, (390, 390), (330, 330), (535, 535), (515, 535))),     # weight onto the second foot, close
          (0.22, P(360, (380, 380), (340, 340), (540, 540), (540, 540)))]     # feet together, arms up
    tl = [{'contact': {'joint': 'ton', 'at': f'floor@{x0}', 'keys': [{'dt': d, 'pose': p} for d, p in c1]}},
          {'flight': {'riseM': 0.22, 'rotation': rot, 'shapes': shapes, 'land': {'joint': 'tof', 'at': f'floor@{x1}'}}},
          {'contact': {'joint': 'tof', 'at': f'floor@{x1}', 'keys': [{'dt': 0, 'pose': k0}, {'dt': 0.16, 'pose': k1}, {'dt': 0.14, 'pose': k2}]}},
          {'contact': {'joint': 'ton', 'at': f'floor@{x2}', 'keys': [{'dt': d, 'pose': p} for d, p in c3]}}]
    spec = {'elementKey': 'fx_aerial_cartwheel_or_aerial_roundoff', 'scene': 'floor', 'view': 'front', 'holdS': 0.6,
            'poster': {'main': 30, 'ghosts': [20, 40]}, 'timeline': tl}
    # the engine draws the front view with its own foot geometry: pin the second foot where it really is
    t = engine_joint_before(spec, 3, 'ton')
    print('engine second foot', [round(a, 1) for a in t])
    tl[3]['contact']['at'] = f'floor@{round(t[0], 2)}'
    return spec


def walkover():
    x0 = 100.0
    c1 = [
        (0, P(0, (5, 5), (-5, -5), (180, 180), (180, 180))),                     # stand, arms up
        (0.30, P(6, (10, 10), (5, 5), (150, 200), (210, 210))),                  # step into the lunge (near leg in front)
        (0.20, P(36, (50, 50), (45, 45), (165, 195), (250, 250), arch=0)),       # reach forward, back leg lifts
        (0.16, P(66, (95, 95), (90, 90), (186, 186), (315, 315), arch=0)),       # push off the front leg, back leg kicks
    ]
    sh = {'arm_n': (25, 25), 'arm_f': (20, 20), 'leg_n': (118, 118), 'leg_f': (258, 258)}
    shapes = [{'u': 0.3, 'pose': P(0, sh['arm_n'], sh['arm_f'], sh['leg_n'], sh['leg_f'], arch=8)},
              {'u': 0.75, 'pose': P(0, sh['arm_n'], sh['arm_f'], sh['leg_n'], sh['leg_f'], arch=10)},
              {'u': 1.0, 'pose': P(0, (30, 30), (25, 25), (112, 112), (232, 232), arch=10)}]
    rot = 236.0
    t_land = 66 + rot                       # 302: kicking leg lands, trunk still well behind, arched
    x1 = x0 + 118
    k0 = R(t_land, {'arm_n': [30, 30], 'arm_f': [25, 25], 'leg_n': [112, 112], 'leg_f': [232, 232]}); k0['arch'] = 10
    k1 = P(330, (370, 370), (365, 365), (465, 465), (535, 540), arch=12)
    k2 = P(350, (375, 375), (370, 370), (500, 515), (530, 540), arch=6)
    pel = (x1 + 18, FLOOR - 66)
    leg_to(k2, pel, 'f', (x1, FLOOR), 1); leg_to(k2, pel, 'n', (x1 + 44, FLOOR), 1)
    k2['leg_n'] = [near(a, r) for a, r in zip(k2['leg_n'], k1['leg_n'])]
    k2['leg_f'] = [near(a, r) for a, r in zip(k2['leg_f'], k1['leg_f'])]
    c3 = [(0, k2),
          (0.20, P(357, (365, 365), (360, 360), (535, 535), (515, 535), arch=2)),
          (0.22, P(360, (360, 360), (355, 355), (540, 540), (540, 540)))]
    tl = [{'contact': {'joint': 'ton', 'at': f'floor@{x0}', 'keys': [{'dt': d, 'pose': p} for d, p in c1]}},
          {'flight': {'riseM': 0.22, 'rotation': rot, 'shapes': shapes, 'land': {'joint': 'tof', 'at': f'floor@{x1}'}}},
          {'contact': {'joint': 'tof', 'at': f'floor@{x1}', 'keys': [{'dt': 0, 'pose': k0}, {'dt': 0.16, 'pose': k1}, {'dt': 0.14, 'pose': k2}]}},
          {'contact': {'joint': 'ton', 'at': 'floor@0', 'keys': [{'dt': d, 'pose': p} for d, p in c3]}}]
    spec = {'elementKey': 'fx_aerial_walkover_fwd', 'scene': 'floor', 'view': 'side', 'holdS': 0.6,
            'poster': {'main': 28, 'ghosts': [20, 38]}, 'timeline': tl}
    t = engine_joint_before(spec, 3, 'ton')
    print('engine second foot', [round(a, 1) for a in t])
    tl[3]['contact']['at'] = f'floor@{round(t[0], 2)}'
    return spec


if __name__ == '__main__':
    which = sys.argv[1:] or ['cartwheel', 'walkover']
    if 'cartwheel' in which: print(save(cartwheel()))
    if 'walkover' in which: print(save(walkover()))
