"""Parallel bars glide kips that shared one timeline (a glide kip rolling straight over into handstand):
  mpb_hg_glide_kip_one_rail_straddle_l_sit_handstand: glide kip up to support, a held straddled L-sit, then a
      piked press (shoulders forward, hips up) to handstand.
  mpb_hg_glide_kip_straddle_cut_bwd_handstand_one_or_two_rails: glide kip, legs straddled in front, then a quick
      backward cut: hips drive up and back, the hands leave the rails for an instant while the straddled legs sweep
      back, regrasp, handstand.
Glide and pike keys are the round-8 ones; all contacts grip the rail top ([185, 153]) so the hands never jump."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import save, load

G = [  # hang, glide, pike (round 8)
    {'dt': 0, 'pose': {'torso': 0, 'arm_n': [0, 0], 'arm_f': [0, 0], 'leg_n': [180, 180], 'leg_f': [180, 180], 'head': 0, 'facing': 1, 'front': 0}},
    {'dt': 0.5, 'pose': {'torso': 35, 'arm_n': [35, 35], 'arm_f': [35, 35], 'leg_n': [215, 215], 'leg_f': [215, 215], 'head': 0, 'facing': 1, 'front': 0}},
    {'dt': 0.5, 'pose': {'torso': 75, 'arm_n': [75, 75], 'arm_f': [75, 75], 'leg_n': [190, 195], 'leg_f': [190, 195], 'head': 0, 'facing': 1, 'front': 0}},
]


def P(t, arms, ln, lf, **kw):
    p = {'torso': t, 'arm_n': list(arms), 'arm_f': list(arms), 'leg_n': list(ln), 'leg_f': list(lf), 'head': 0, 'facing': 1, 'front': 0}
    p.update(kw); return p


KIP = [(0.35, P(40, (120, 120), (150, 150), (150, 150))),      # kip: hips drive up, arms press down
       (0.35, P(8, (178, 178), (98, 98), (94, 94)))]            # support, straddled legs forward (L)
HS = P(180, (180, 180), (360, 360), (360, 360))


def one_rail_l():
    keys = copy.deepcopy(G) + [{'dt': d, 'pose': p} for d, p in KIP] + [
        {'dt': 0.6, 'pose': P(8, (178, 178), (98, 98), (94, 94))},           # hold the straddled L-sit
        {'dt': 0.45, 'pose': P(55, (168, 168), (118, 118), (112, 112))},     # shoulders forward, hips lift
        {'dt': 0.45, 'pose': P(130, (175, 175), (200, 200), (192, 192))},    # hips over the hands, legs still piked
        {'dt': 0.45, 'pose': P(180, (180, 180), (300, 300), (290, 290))},    # legs rise
        {'dt': 0.3, 'pose': HS}]
    return [{'contact': {'joint': 'han', 'at': [185, 153], 'underBar': True, 'keys': keys}},
            {'contact': {'joint': 'han', 'at': [185, 153], 'verticalSupport': True,
                         'keys': [{'dt': 0, 'pose': HS}, {'dt': 0.4, 'pose': HS}]}}]


def straddle_cut():
    keys = copy.deepcopy(G) + [{'dt': d, 'pose': p} for d, p in KIP] + [
        {'dt': 0.15, 'pose': P(14, (176, 176), (100, 100), (92, 92))},
        {'dt': 0.2, 'pose': P(45, (172, 172), (130, 130), (120, 120))}]      # hips start up and back
    flight = {'flight': {'riseM': 0.8, 'rotation': 120, 'land': {'joint': 'han', 'at': [185, 153]},
                         'shapes': [{'u': 0.4, 'pose': P(0, (80, 80), (112, 112), (100, 100))},   # straddled legs sweep back
                                    {'u': 0.8, 'pose': P(0, (20, 20), (160, 160), (150, 150))},
                                    {'u': 1.0, 'pose': P(0, (2, 2), (175, 175), (170, 170))}]}}
    land = [{'dt': 0, 'pose': P(165, (345, 345), (340, 340), (335, 335))},
            {'dt': 0.25, 'pose': P(178, (358, 358), (356, 356), (354, 354))},
            {'dt': 0.3, 'pose': P(180, (360, 360), (360, 360), (360, 360))}]
    for k in land:   # arms straight down to the hands in support
        k['pose']['arm_n'] = k['pose']['arm_f'] = [k['pose']['torso'], k['pose']['torso']]
    return [{'contact': {'joint': 'han', 'at': [185, 153], 'underBar': True, 'keys': keys}}, flight,
            {'contact': {'joint': 'han', 'at': [185, 153], 'verticalSupport': True, 'keys': land}}]


for key, tl in (('mpb_hg_glide_kip_one_rail_straddle_l_sit_handstand', one_rail_l()),
                ('mpb_hg_glide_kip_straddle_cut_bwd_handstand_one_or_two_rails', straddle_cut())):
    s = load(key); s['timeline'] = tl
    print(save(s))
