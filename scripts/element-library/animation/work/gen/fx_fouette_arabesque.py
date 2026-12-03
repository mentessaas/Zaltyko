"""fx_fouette_hop_half_turn_arabesque: on one foot the free leg kicks forward to horizontal, hop with a half
turn (the body turns under the leg, so the leg ends behind), land on the same foot in arabesque with the free
leg above horizontal and the trunk leaning forward a little; hold."""
import json
def P(t, arm, ln, lf, f=1, armf=None):
    return {"torso": t, "head": 0, "facing": f, "arm_n": list(arm), "arm_f": list(armf or arm), "leg_n": list(ln), "leg_f": list(lf)}
X = 170
take = [(0, P(0, (175, 178), (180, 180), (200, 205))),
        (0.3, P(2, (120, 110), (166, 196), (150, 160))),            # plie, free leg starts forward, arms swing
        (0.18, P(0, (40, 30), (150, 214), (110, 112))),             # deeper plie, kick to near horizontal
        (0.12, P(-2, (5, 0), (180, 182), (90, 90)))]                # push off, leg horizontal, arms overhead
sh = [(0.08, P(0, (2, 0), (180, 181), (88, 88))), (0.5, P(0, (0, 0), (180, 181), (82, 82))),
      (0.85, P(0, (-30, -30), (180, 181), (80, 80))), (1.0, P(0, (-35, -35), (182, 179), (80, 80)))]
land = [(0, P(0, (-35, -35), (182, 179), (80, 80), -1)),
        (0.14, P(-12, (-45, -45), (198, 160), (78, 78), -1)),           # absorb: knee bends, trunk leans forward
        (0.3, P(-22, (-60, -60), (181, 179), (76, 76), -1)),            # arabesque: support leg straight, free leg above horizontal
        (1.2, P(-22, (-60, -60), (181, 179), (76, 76), -1))]
s = {"elementKey": "fx_fouette_hop_half_turn_arabesque", "scene": "floor", "view": "side", "holdS": 0.6,
     "timeline": [{"contact": {"joint": "ton", "at": f"floor@{X}", "keys": [{"dt": d, "pose": p} for d, p in take]}},
                  {"flight": {"riseM": 0.2, "rotation": 0, "twist": 180, "twistWindow": [0.12, 0.8],
                              "land": {"joint": "ton", "at": f"floor@{X + 6}"}, "shapes": [{"u": u, "pose": p} for u, p in sh]}},
                  {"contact": {"joint": "ton", "at": f"floor@{X + 6}", "keys": [{"dt": d, "pose": p} for d, p in land]}}],
     "poster": {"main": 40, "ghosts": [16, 24]}}
json.dump(s, open('specs/fig-wag-2025-2028/fx_fouette_hop_half_turn_arabesque.json', 'w'), indent=1)
