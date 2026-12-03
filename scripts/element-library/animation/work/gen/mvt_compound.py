"""mvt_handspring_salto_fwd_tucked_twist_180_salto_bwd_tucked: handspring, tucked salto forward with the
half twist done as the first salto ends (body opens briefly), then a tucked salto backward; lands facing the table."""
import json, copy
src = json.load(open('specs/fig-mag-2025-2028/mvt_handspring_double_salto_fwd_tucked.json'))
s = copy.deepcopy(src); s['elementKey'] = 'mvt_handspring_salto_fwd_tucked_twist_180_salto_bwd_tucked'
fl = s['timeline'][-2]['flight']
def P(arm, leg, f=1, arch=0):
    return {"torso": 0, "arm_n": [arm, arm], "arm_f": [arm, arm], "leg_n": list(leg), "leg_f": list(leg), "head": 0, "facing": f, "arch": arch}
fl.update({"apexAbove": {"at": "table", "m": 2.0}, "rotation": 900, "twist": 180.0, "twistWindow": [0.46, 0.54]})
fl['shapes'] = [
    {"u": 0.04, "pose": P(0, (180, 180))},
    {"u": 0.10, "pose": P(30, (140, 172))},
    {"u": 0.25, "pose": P(65, (50, 160), arch=-10)},
    {"u": 0.29, "pose": P(65, (50, 160), arch=-10)},
    {"u": 0.37, "pose": P(45, (110, 168))},
    {"u": 0.46, "pose": P(20, (180, 180))},     # opens to twist
    {"u": 0.54, "pose": P(20, (180, 180))},     # half twist done (engine flips the facing inside the window)
    {"u": 0.62, "pose": P(-25, (245, 184))},
    {"u": 0.72, "pose": P(-65, (310, 190), arch=-10)},   # tuck again, mirrored after the odd half turn
    {"u": 0.77, "pose": P(-65, (310, 190), arch=-10)},
    {"u": 0.87, "pose": P(-90, (240, 184))},
    {"u": 0.97, "pose": P(-108, (181, 180))},
    {"u": 1.0, "pose": P(-110, (180, 180))}]
land = s['timeline'][-1]['contact']
for k, (a, l) in zip(land['keys'], [((970, 970), (1260, 1260)), ((965, 965), (1260, 1210)), ((967, 967), (1260, 1240)), ((970, 970), (1260, 1260))]):
    k['pose'].update({"arm_n": list(a), "arm_f": list(a), "leg_n": list(l), "leg_f": list(l), "facing": -1})
s['poster'] = {"main": 30, "ghosts": [22, 40]}
json.dump(s, open('specs/fig-mag-2025-2028/' + s['elementKey'] + '.json', 'w'), indent=1)
