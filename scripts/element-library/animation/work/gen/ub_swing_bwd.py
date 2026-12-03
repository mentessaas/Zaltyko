"""ub_dismount_swing_bwd_salto_fwd: hang on the high bar facing the low bar, swing, release at the
end of the back swing, stretched salto forward, land facing the bar."""
import json, sys
def P(t, arm, leg, f=-1, arch=0, armf=None, legf=None, head=0):
    d = {"torso": t, "arm_n": list(arm), "arm_f": list(armf or (arm[0]+2, arm[1]+2)), "leg_n": list(leg),
         "leg_f": list(legf or (leg[0]+1, leg[1]+1)), "head": head, "facing": f}
    if arch: d['arch'] = arch
    return d
def body(t, hollow=0):   # rigid hang/swing: arms along the trunk to the bar, legs opposite
    return P(t, (t, t), (t + 180 + hollow, t + 180 + hollow))
rel = float(sys.argv[1]) if len(sys.argv) > 1 else -100
rot = float(sys.argv[2]) if len(sys.argv) > 2 else -260
apex = float(sys.argv[3]) if len(sys.argv) > 3 else 0.5
swing = [(0, body(28, -12)), (0.32, body(12, -6)), (0.22, body(0, 8)), (0.2, body(-35, 6)), (0.18, body(-70, 2)), (0.14, body(rel, 0))]
land_t = rel + rot
spec = {"elementKey": "ub_dismount_swing_bwd_salto_fwd", "scene": "uneven_bars", "view": "side", "holdS": 0.6,
  "timeline": [
    {"contact": {"joint": "han", "at": "hb", "underBar": True, "keys": [{"dt": dt, "pose": p} for dt, p in swing]}},
    {"flight": {"rotation": rot, "apexAbove": {"at": "hb", "m": apex}, "land": {"joint": "ton", "at": "floor@660"},
      "shapes": [
        {"u": 0.12, "pose": P(0, (-30, -30), (180, 180))},
        {"u": 0.35, "pose": P(0, (-160, -160), (182, 182))},
        {"u": 0.5, "pose": P(0, (-170, -170), (182, 182))},
        {"u": 0.9, "pose": P(0, (-30, -30), (192, 170))},
        {"u": 1.0, "pose": P(0, (-30, -30), (205, 160))}]}},
    {"contact": {"joint": "ton", "at": "floor@660", "keys": [
        {"dt": 0, "pose": P(land_t, (land_t - 30,)*2, (land_t + 205, land_t + 160))},
        {"dt": 0.1, "pose": P(land_t + 8, (land_t - 40,)*2, (land_t + 222, land_t + 140))},
        {"dt": 0.14, "pose": P(land_t + 6, (land_t - 30,)*2, (land_t + 214, land_t + 150))},
        {"dt": 0.22, "pose": P(land_t + 2, (land_t - 10,)*2, (land_t + 190, land_t + 172))},
        {"dt": 0.24, "pose": P(land_t, (land_t,)*2, (land_t + 180, land_t + 179))}]}}],
  "poster": {"main": 30, "ghosts": [12, 42]}}
json.dump(spec, open('specs/fig-wag-2025-2028/ub_dismount_swing_bwd_salto_fwd.json', 'w'), indent=1)
