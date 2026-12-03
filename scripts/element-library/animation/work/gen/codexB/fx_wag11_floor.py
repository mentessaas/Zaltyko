"""Round 8 WAG floor elements: build from accepted local animation specs.

No external Code of Points material is used. Element-specific shapes come from the
local WAG batch and the existing draft poses; accepted specs provide motion templates.
"""
from copy import deepcopy
import json
import sys
from pathlib import Path

ROOT = Path.cwd()
sys.path.insert(0, str(ROOT))
WAG = ROOT / "specs/fig-wag-2025-2028"
MAG = ROOT / "specs/fig-mag-2025-2028"


def load(path):
    return json.loads(path.read_text())


def save(spec):
    (WAG / f"{spec['elementKey']}.json").write_text(json.dumps(spec, indent=1) + "\n")


def floor_y(at, y=264.0):
    if isinstance(at, list):
        return [round(float(at[0]), 3), y]
    return at


def shift_at(at, dx):
    if isinstance(at, str) and at.startswith("floor@"):
        x = float(at.split("@", 1)[1]) + dx
        return f"floor@{x:.3f}".rstrip("0").rstrip(".")
    if isinstance(at, list):
        return [round(float(at[0]) + dx, 3), float(at[1])]
    return at


def shift_phase(phase, dx, hand_y=264.0):
    p = phase["contact"]
    p["at"] = floor_y(shift_at(p["at"], dx), hand_y) if p["joint"] in {"han", "haf"} else shift_at(p["at"], dx)
    return phase


ANGLE_FIELDS = ("torso", "arm_n", "arm_f", "leg_n", "leg_f")


def near_angle(value, reference):
    return float(value) + 360 * round((float(reference) - float(value)) / 360)


def unwrap_contacts(timeline):
    """Keep contact changes continuous when equivalent poses use different 360-degree turns."""
    previous = None
    for phase in timeline:
        if "contact" not in phase:
            previous = None
            continue
        for key in phase["contact"]["keys"]:
            pose = key["pose"]
            if previous is not None:
                for field in ANGLE_FIELDS:
                    if field not in pose or field not in previous:
                        continue
                    if isinstance(pose[field], list):
                        pose[field] = [near_angle(value, ref) for value, ref in zip(pose[field], previous[field])]
                    else:
                        pose[field] = near_angle(pose[field], previous[field])
            previous = pose


def unwrap_phase_from(phase, start_pose):
    previous = deepcopy(start_pose)
    for key in phase["contact"]["keys"]:
        pose = key["pose"]
        for field in ANGLE_FIELDS:
            if field not in pose or field not in previous:
                continue
            if isinstance(pose[field], list):
                pose[field] = [near_angle(value, ref) for value, ref in zip(pose[field], previous[field])]
            else:
                pose[field] = near_angle(pose[field], previous[field])
        previous = pose


def neutral_stand(contact_phase, yaw, pivot="han"):
    """Finish on two straight legs with an upright trunk while preserving continuous angles."""
    keys = contact_phase["contact"]["keys"]
    pose = keys[-1]["pose"]
    prev = keys[-2]["pose"] if len(keys) > 1 else pose
    torso = near_angle(0, prev.get("torso", 0))
    pose["torso"] = torso
    pose["arm_n"] = [near_angle(torso, x) for x in prev.get("arm_n", [torso, torso])]
    pose["arm_f"] = [near_angle(torso, x) for x in prev.get("arm_f", [torso, torso])]
    pose["leg_n"] = [near_angle(180, x) for x in prev.get("leg_n", [180, 180])]
    pose["leg_f"] = [near_angle(180, x) for x in prev.get("leg_f", [180, 180])]
    pose["yaw"] = yaw
    pose["yawPivot"] = pivot


def hand_pose():
    return {"torso": -180, "head": 0, "facing": 1,
            "arm_n": [-180, -180], "arm_f": [-180, -180],
            "leg_n": [0, 0], "leg_f": [0, 0],
            "yaw": 0, "yawPivot": "han"}


def pose_variant(pose, **changes):
    result = deepcopy(pose)
    result.update(changes)
    return result


def yaw_phase(anchor, total, interval=0.1, step=30, base_pose=None):
    p0 = deepcopy(base_pose) if base_pose else hand_pose()
    p0["yaw"] = 0
    p0["yawPivot"] = "han"
    count = int(abs(total) / step)
    sign = 1 if total >= 0 else -1
    keys = [{"dt": 0, "pose": deepcopy(p0)}]
    for i in range(1, count + 1):
        p = deepcopy(p0)
        p["yaw"] = sign * min(abs(total), i * step)
        keys.append({"dt": interval, "pose": p})
    return {"contact": {"joint": "han", "at": anchor, "keys": keys}}


def hand_pose_with_yaw(pose, yaw):
    p = deepcopy(pose)
    p["yaw"] = yaw
    p["yawPivot"] = "han"
    return p


def handstand_families():
    accepted = load(WAG / "fx_walkover_bwd_to_handstand_turn_360.json")
    draft_a = load(WAG / "fx_kick_or_press_to_handstand_turn_upto_360.json")
    draft_b = load(WAG / "fx_kick_or_press_to_handstand_turn_540_720.json")
    base_hand_x = float(accepted["timeline"][1]["contact"]["at"][0])

    for draft, total in ((draft_a, 360), (draft_b, 720)):
        spec = deepcopy(accepted)
        key = draft["elementKey"]
        spec["elementKey"] = key
        kick = deepcopy(draft["timeline"][:2])  # WAG kick-up entry; the accepted base supplies the turn and exit.
        hand_at = [float(kick[1]["contact"]["at"][0]), 264.0]
        kick[1]["contact"]["at"] = hand_at
        hold = deepcopy(accepted["timeline"][2])
        hold["contact"]["at"] = hand_at
        for k in hold["contact"]["keys"]:
            k["pose"] = hand_pose_with_yaw(k["pose"], 0)
        spin = yaw_phase(hand_at, total)
        exit_hand = shift_phase(deepcopy(accepted["timeline"][4]), hand_at[0] - base_hand_x)
        exit_hand["contact"]["at"] = hand_at
        for k in exit_hand["contact"]["keys"]:
            k["pose"] = hand_pose_with_yaw(k["pose"], total)
        exit_feet = shift_phase(deepcopy(accepted["timeline"][5]), hand_at[0] - base_hand_x)
        for k in exit_feet["contact"]["keys"]:
            k["pose"]["yaw"] = total
            k["pose"]["yawPivot"] = "han"
        spec["timeline"] = kick + [hold, spin, exit_hand, exit_feet]
        unwrap_contacts(spec["timeline"])
        neutral_stand(spec["timeline"][-1], total)
        save(spec)


def back_roll_families():
    roll = load(MAG / "mfx_roll_bwd_through_handstand_half_turn.json")
    walk = load(WAG / "fx_walkover_bwd_to_handstand_turn_360.json")
    base_hand_x = float(walk["timeline"][1]["contact"]["at"][0])
    screen_dx = 40.0
    target_hand_x = float(roll["timeline"][3]["contact"]["at"][0]) + screen_dx
    dx = target_hand_x - base_hand_x

    for key, total in (("fx_roll_bwd_to_handstand_turn_180_360", 360),
                       ("fx_roll_bwd_to_handstand_turn_540_720", 720)):
        spec = deepcopy(roll)
        spec["elementKey"] = key
        roll_phases = deepcopy(roll["timeline"][:4])
        roll_phases = [shift_phase(phase, screen_dx) for phase in roll_phases]
        roll_phases[-1]["contact"]["at"] = [target_hand_x, 264.0]
        for k in roll_phases[-1]["contact"]["keys"]:
            k["pose"] = hand_pose_with_yaw(k["pose"], 0)
        arriving_pose = deepcopy(roll_phases[-1]["contact"]["keys"][-1]["pose"])
        hold_pose = deepcopy(arriving_pose)
        hold_pose["yaw"] = 0
        hold = {"contact": {"joint": "han", "at": [target_hand_x, 264.0],
                            "keys": [{"dt": 0, "pose": deepcopy(hold_pose)},
                                     {"dt": 0.25, "pose": deepcopy(hold_pose)}]}}
        spin = yaw_phase([target_hand_x, 264.0], total, base_pose=arriving_pose)
        exit_hand = shift_phase(deepcopy(walk["timeline"][4]), dx)
        exit_hand["contact"]["at"] = [target_hand_x, 264.0]
        for k in exit_hand["contact"]["keys"]:
            k["pose"] = hand_pose_with_yaw(k["pose"], total)
        exit_feet = shift_phase(deepcopy(walk["timeline"][5]), dx)
        for k in exit_feet["contact"]["keys"]:
            k["pose"]["yaw"] = total
            k["pose"]["yawPivot"] = "han"
        unwrap_phase_from(exit_hand, arriving_pose)
        unwrap_phase_from(exit_feet, exit_hand["contact"]["keys"][-1]["pose"])
        spec["timeline"] = roll_phases + [hold, spin, exit_hand, exit_feet]
        neutral_stand(spec["timeline"][-1], total)
        spec["scene"] = "floor"
        spec["view"] = "side"
        save(spec)


def mapped_x(x):
    # Fit the accepted dive-roll travel into the brief's floor scene while retaining its timing/order.
    return 55.0 + 0.46 * (float(x) - 78.2)


def transform_floor_at(at):
    if isinstance(at, str) and at.startswith("floor@"):
        return f"floor@{mapped_x(at.split('@', 1)[1]):.3f}".rstrip("0").rstrip(".")
    if isinstance(at, list):
        return [round(mapped_x(at[0]), 3), float(at[1])]
    return at


def dive_roll():
    spec = load(MAG / "mfx_dive_roll.json")
    spec["elementKey"] = "fx_hecht_roll_fwd"
    spec["scene"] = "floor"
    for phase in spec["timeline"]:
        if "contact" in phase:
            phase["contact"]["at"] = transform_floor_at(phase["contact"]["at"])
        else:
            phase["flight"]["land"]["at"] = transform_floor_at(phase["flight"]["land"]["at"])
    # Keep the accepted roll's real body-length anchor spacing. Only the run-up and dive travel
    # are compressed to fit the floor canvas; compressing contact anchors breaks COM continuity.
    hand_x = 204.0
    after_hand = False
    for phase in spec["timeline"]:
        if "flight" in phase and phase["flight"]["land"].get("joint") == "han":
            phase["flight"]["land"]["at"] = f"floor@{hand_x:g}"
        elif "contact" in phase:
            contact = phase["contact"]
            joint = contact["joint"]
            if joint == "han":
                contact["at"] = f"floor@{hand_x:g}"
                after_hand = True
            elif after_hand and joint == "neck":
                contact["at"] = [hand_x + 14.0, 268.0]
            elif after_hand and joint == "mid":
                contact["at"] = [hand_x + 37.0, 268.0]
            elif after_hand and joint == "pelvis":
                contact["at"] = [hand_x + 60.0, 268.0]
            elif after_hand and joint == "ton" and isinstance(contact["at"], str):
                contact["at"] = f"floor@{hand_x + 102.0:g}"
    final_phase = next(phase for phase in reversed(spec["timeline"])
                       if "contact" in phase and phase["contact"]["joint"] in {"ton", "tof"})
    neutral_stand(final_phase, 0, pivot="pelvis")
    save(spec)


def back_kip():
    # Accepted WAG turn supplies the contact/yaw convention; the draft's back-kip poses retain the named shape.
    accepted = load(WAG / "fx_turn_2_back_attitude.json")
    draft = load(WAG / "fx_turn_2_plus_on_back_kip.json")
    spec = deepcopy(accepted)
    spec["elementKey"] = draft["elementKey"]
    first = deepcopy(draft["timeline"][0])
    first["contact"]["at"] = [130.0, 264.0]
    second = deepcopy(draft["timeline"][1])
    second["contact"]["joint"] = "pelvis"
    second["contact"]["at"] = [130.0, 264.0]
    second["contact"]["keys"][-1]["dt"] = 0.8
    for key in second["contact"]["keys"]:
        key["pose"]["yaw"] = 0
        key["pose"]["yawPivot"] = "pelvis"
    tuck = second["contact"]["keys"][-1]["pose"]
    tuck["torso"] = -90
    tuck["arm_n"] = [42, 42]
    tuck["arm_f"] = [42, 42]
    tuck["leg_n"] = [30, 145]
    tuck["leg_f"] = [30, 145]
    spin = deepcopy(draft["timeline"][2])
    spin["contact"]["joint"] = "pelvis"
    spin["contact"]["at"] = [130.0, 264.0]
    for k in spin["contact"]["keys"]:
        k["pose"]["torso"] = -90
        k["pose"]["arm_n"] = [42, 42]
        k["pose"]["arm_f"] = [42, 42]
        k["pose"]["leg_n"] = [30, 145]
        k["pose"]["leg_f"] = [30, 145]
        k["pose"]["yawPivot"] = "pelvis"
        k["pose"]["yaw"] = float(k["pose"].get("yaw", 0))

    # Turn tucked on the pelvis, then plant the toes and unfold to standing.
    tucked = deepcopy(spin["contact"]["keys"][-1]["pose"])
    tucked["yaw"] = 720
    tucked["yawPivot"] = "pelvis"
    feet = {"contact": {"joint": "ton", "at": "floor@166", "keys": [
        {"dt": 0, "pose": tucked},
        {"dt": 0.45, "pose": pose_variant(tucked, torso=-60, arm_n=[80, 80], arm_f=[80, 80],
                                          leg_n=[60, 150], leg_f=[60, 150])},
        {"dt": 0.45, "pose": pose_variant(tucked, torso=-30, arm_n=[40, 40], arm_f=[40, 40],
                                          leg_n=[90, 180], leg_f=[90, 180])},
        {"dt": 0.5, "pose": pose_variant(tucked, torso=0, arm_n=[0, 0], arm_f=[0, 0],
                                         leg_n=[180, 180], leg_f=[180, 180])},
    ]}}
    spec["timeline"] = [first, second, spin, feet]
    spec["scene"] = "floor"
    spec["view"] = "side"
    spec["poster"] = {"main": 54, "ghosts": [24, 92]}
    save(spec)


if __name__ == "__main__":
    handstand_families()
    back_roll_families()
    dive_roll()
    back_kip()
    print("generated six WAG floor specs")
