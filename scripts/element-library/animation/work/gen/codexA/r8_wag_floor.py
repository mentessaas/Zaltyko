"""Build the Round 8 WAG floor specs from accepted entries and reviewed shapes."""
import copy
import contextlib
import io
import json
import os
import subprocess
import sys

WAG = "specs/fig-wag-2025-2028/"


def load(key):
    with open(WAG + key + ".json") as handle:
        return json.load(handle)


def load_source(key):
    path = "scripts/element-library/animation/" + WAG + key + ".json"
    result = subprocess.run(
        ["git", "show", "HEAD:" + path], check=True, capture_output=True, text=True
    )
    return json.loads(result.stdout)


def save(spec):
    with open(WAG + spec["elementKey"] + ".json", "w") as handle:
        json.dump(spec, handle, indent=1)
        handle.write("\n")


def angle_near(value, reference):
    return value + 360 * round((reference - value) / 360)


def move_pose(pose, old_start, new_start):
    """Keep a sequence's authored motion while joining it to a new exact pose."""
    out = copy.deepcopy(pose)
    for field in ("torso", "head", "arch"):
        if field in pose or field in old_start or field in new_start:
            out[field] = new_start.get(field, 0) + pose.get(field, 0) - old_start.get(field, 0)
    for field in ("arm_n", "arm_f", "leg_n", "leg_f"):
        if field in pose:
            out[field] = [
                new_start[field][i] + pose[field][i] - old_start[field][i]
                for i in range(len(pose[field]))
            ]
    if "facing" in new_start:
        out["facing"] = new_start["facing"]
    return out


def align_contact(contact, reference, preserve_shape=False):
    old_start = copy.deepcopy(contact["keys"][0]["pose"])
    if not preserve_shape:
        for key in contact["keys"]:
            key["pose"] = move_pose(key["pose"], old_start, reference)
    contact["keys"][0]["pose"] = copy.deepcopy(reference)
    previous = reference
    for key in contact["keys"][1:]:
        pose = key["pose"]
        pose["torso"] = angle_near(pose["torso"], previous["torso"])
        for field in ("arm_n", "arm_f", "leg_n", "leg_f"):
            pose[field] = [angle_near(v, r) for v, r in zip(pose[field], previous[field])]
        previous = pose


def rendered_pose(spec):
    """Read the final authored pose without changing the engine or its validators."""
    import run_spec

    partial = copy.deepcopy(spec)
    with contextlib.redirect_stdout(io.StringIO()):
        _, timeline, _ = run_spec.build(partial)
    frame = timeline.frames[-1][0]
    result = {
        "torso": frame.torso,
        "arm_n": list(frame.arm_n),
        "arm_f": list(frame.arm_f),
        "leg_n": list(frame.leg_n),
        "leg_f": list(frame.leg_f),
        "head": frame.head,
        "facing": frame.facing,
    }
    if getattr(frame, "arch", None) is not None:
        result["arch"] = frame.arch
    return result


def align_after_flight(spec, flight_index, preserve_shape=False):
    contact = spec["timeline"][flight_index + 1]["contact"]
    align_contact(
        contact,
        rendered_pose({**spec, "timeline": spec["timeline"][: flight_index + 1]}),
        preserve_shape=preserve_shape,
    )


def shifted_anchor(anchor, dx):
    if isinstance(anchor, str) and anchor.startswith("floor@"):
        value = float(anchor.split("@", 1)[1]) + dx
        return f"floor@{value:.2f}"
    if isinstance(anchor, list) and len(anchor) == 2:
        return [anchor[0] + dx, anchor[1]]
    return copy.deepcopy(anchor)


def front_handspring(target_key, with_twist=False):
    """Keep the accepted front-pass entry; author the hand block and flight afterward."""
    spec = load_source(target_key)
    source = load("fx_salto_fwd_tucked_or_piked")
    base_timeline = copy.deepcopy(source["timeline"][:2])
    old_foot = spec["timeline"][2]["contact"]
    flight_landing = base_timeline[-1]["flight"]["land"]
    dx = float(flight_landing["at"].split("@", 1)[1]) - float(old_foot["at"].split("@", 1)[1])

    lunge = copy.deepcopy(old_foot)
    lunge["at"] = flight_landing["at"]
    lunge_start = copy.deepcopy(lunge["keys"][0]["pose"])
    lunge_start["leg_f"] = [225, 225]
    lunge["at"] = shifted_anchor(lunge["at"], 20)
    base_timeline[-1]["flight"]["riseM"] = 0.08
    base_timeline[-1]["flight"]["land"]["at"] = shifted_anchor(
        base_timeline[-1]["flight"]["land"]["at"], 20
    )
    base_timeline[-1]["flight"]["shapes"][-1]["pose"] = relative_pose(lunge_start)
    align_contact(lunge, lunge_start, preserve_shape=True)

    hand = copy.deepcopy(spec["timeline"][3]["contact"])
    hand["at"] = shifted_anchor(hand["at"], dx + 20)
    align_contact(hand, lunge["keys"][-1]["pose"], preserve_shape=True)

    flight = copy.deepcopy(spec["timeline"][4]["flight"])
    old_exit = copy.deepcopy(hand["keys"][-1]["pose"])
    new_exit = copy.deepcopy(old_exit)
    new_exit["torso"] = 174
    for field in ("arm_n", "arm_f", "leg_n", "leg_f"):
        new_exit[field] = [174 + angle - old_exit["torso"] for angle in old_exit[field]]
    hand["keys"][-1]["pose"] = new_exit
    flight["rotation"] = 350 - new_exit["torso"]
    flight["shapes"] = [
        {**shape, "pose": move_pose(shape["pose"], old_exit, new_exit)}
        for shape in flight["shapes"]
    ]
    flight["land"]["at"] = shifted_anchor(flight["land"]["at"], dx + 20)
    landing = copy.deepcopy(spec["timeline"][5]["contact"])
    landing["at"] = shifted_anchor(landing["at"], dx + 20)

    spec["timeline"] = base_timeline + [
        {"contact": lunge},
        {"contact": hand},
        {"flight": flight},
        {"contact": landing},
    ]
    spec["scene"] = "floor_pass"
    if with_twist:
        original_reference = copy.deepcopy(spec["timeline"][4]["flight"]["shapes"][-1]["pose"])
        flight["riseM"] = 0.45
        flight["twist"] = 360.0
        flight["twistWindow"] = [0.15, 0.78]
        flight["shapes"] = [
            {**shape, "pose": move_pose(shape["pose"], old_exit, new_exit)}
            for shape in twist_shapes(original_reference, [0.15, 0.78])
        ]
        spec["poster"] = {"main": 42, "ghosts": [32, 50]}
    else:
        spec["poster"] = {"main": 37, "ghosts": [28, 47]}
    align_after_flight(spec, 4)
    return spec


def relative_pose(pose):
    torso = pose.get("torso", 0)
    out = copy.deepcopy(pose)
    out["torso"] = 0
    for field in ("arm_n", "arm_f", "leg_n", "leg_f"):
        if field in out:
            out[field] = [angle - torso for angle in out[field]]
    return out


def mirrored_shape(pose):
    out = copy.deepcopy(pose)
    for field in ("arm_n", "arm_f", "leg_n", "leg_f"):
        out[field] = [-angle for angle in out[field]]
    out["facing"] = 1
    return out


def twist_shapes(reference, window):
    """Show the twist with smooth mirrored shapes through the odd-half-turn window."""
    open_pose = relative_pose(reference)
    open_pose["facing"] = 1
    tuck = copy.deepcopy(open_pose)
    tuck["arm_n"] = [35, 30]
    tuck["arm_f"] = [-10, -15]
    tuck["leg_n"] = [188, 188]
    tuck["leg_f"] = [188, 188]
    tuck["arch"] = 3
    mirrored = mirrored_shape(tuck)
    neutral = copy.deepcopy(open_pose)
    neutral["arm_n"] = [0, 0]
    neutral["arm_f"] = [0, 0]
    neutral["leg_n"] = [180, 180]
    neutral["leg_f"] = [180, 180]
    neutral["arch"] = 3
    span = window[1] - window[0]
    first_flip = window[0] + span * 0.25
    second_flip = window[0] + span * 0.75
    shapes = [
        {"u": window[0], "pose": copy.deepcopy(open_pose)},
        {"u": max(0.05, first_flip - span * 0.20), "pose": copy.deepcopy(tuck)},
        {"u": first_flip, "pose": copy.deepcopy(neutral)},
        {"u": first_flip + span * 0.20, "pose": copy.deepcopy(mirrored_shape(neutral))},
        {"u": (first_flip + second_flip) / 2, "pose": copy.deepcopy(mirrored)},
        {"u": second_flip - span * 0.20, "pose": copy.deepcopy(mirrored_shape(neutral))},
        {"u": second_flip, "pose": copy.deepcopy(neutral)},
        {"u": min(0.92, second_flip + span * 0.20), "pose": copy.deepcopy(tuck)},
        {"u": min(0.97, window[1] + span * 0.14), "pose": copy.deepcopy(open_pose)},
        {"u": 1.0, "pose": copy.deepcopy(open_pose)},
    ]
    previous = shapes[0]["pose"]
    for shape in shapes[1:]:
        pose = shape["pose"]
        for field in ("arm_n", "arm_f", "leg_n", "leg_f"):
            pose[field] = [angle_near(value, ref) for value, ref in zip(pose[field], previous[field])]
        previous = pose
    return shapes


def aerial_from_beam(target_key, beam_key, view, rotation):
    """Reuse an accepted front-pass trajectory and a reviewed aerial silhouette."""
    spec = load_source(target_key)
    entry = load("fx_salto_fwd_tucked_or_piked")
    beam = load(beam_key)
    prefix = copy.deepcopy(entry["timeline"][:3])
    accepted_flight = entry["timeline"][3]["flight"]

    flight = copy.deepcopy(beam["timeline"][1]["flight"])
    flight["riseM"] = accepted_flight["riseM"] + 0.10
    flight["rotation"] = rotation
    flight["land"]["at"] = accepted_flight["land"]["at"]
    landing = copy.deepcopy(beam["timeline"][2]["contact"])
    landing["at"] = flight["land"]["at"]

    spec["timeline"] = prefix + [{"flight": flight}, {"contact": landing}]
    spec["scene"] = "floor_pass"
    spec["view"] = view
    spec["poster"] = {"main": 32, "ghosts": [24, 39]}
    align_after_flight(spec, 3, preserve_shape=True)
    return spec


def flic_flac(target_key, before_support_twist=False):
    spec = load_source(target_key)
    hand_support = spec["timeline"][2]["contact"]
    hand_support["keys"][1]["dt"] = 0.12
    hand_support["keys"][2]["dt"] = 0.14
    if before_support_twist:
        flight = spec["timeline"][1]["flight"]
        flight["riseM"] = 0.16
        flight["twist"] = 360.0
        flight["twistWindow"] = [0.08, 0.82]
        flight["shapes"] = twist_shapes(flight["shapes"][-1]["pose"], flight["twistWindow"])
        reference = copy.deepcopy(flight["shapes"][0]["pose"])
        for shape in flight["shapes"]:
            for field in ("arm_n", "arm_f"):
                shape["pose"][field] = [
                    reference[field][i] + 0.9 * (angle - reference[field][i])
                    for i, angle in enumerate(shape["pose"][field])
                ]
        spec["poster"] = {"main": 31, "ghosts": [25, 37]}
    else:
        spec["poster"] = {"main": 34, "ghosts": [26, 42]}
    align_after_flight(spec, 1)
    align_after_flight(spec, 3)
    return spec


def main():
    os.chdir(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    sys.path.insert(0, os.getcwd())
    jobs = [
        front_handspring("fx_handspring_fwd_or_flyspring"),
        front_handspring("fx_handspring_fwd_full_twist_mostepanova", with_twist=True),
        aerial_from_beam(
            "fx_aerial_walkover_fwd",
            "bb_aerial_walkover_fwd_free_landing_one_foot",
            "side",
            345.0,
        ),
        aerial_from_beam(
            "fx_aerial_cartwheel_or_aerial_roundoff",
            "bb_aerial_cartwheel",
            "front",
            -375.0,
        ),
        flic_flac("fx_flic_flac_all_variations"),
        flic_flac("fx_flic_flac_full_twist_before_support", before_support_twist=True),
    ]
    for spec in jobs:
        save(spec)
        print(spec["elementKey"])


if __name__ == "__main__":
    main()
