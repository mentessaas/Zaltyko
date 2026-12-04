"""Export engine clips (format 3, floats, 60 fps) to the app's compact files.

Usage: python export_app.py <prototype clips dir>
Writes src/modules/element-library/data/<edition>/animaciones3d/<elementKey>.json for every entry of
ACCEPTED: 30 fps (the viewer slerps between frames), rotations as integers x10000, positions in mm.
Only elements Elvis has approved by eye belong in ACCEPTED (ADR-0032 §8).

Teaching content (what to do in simple words, why, typical error, fix, key instant, body parts to
highlight, key angle) lives in teaching/<elementKey>.json, one entry per phase in the same order,
and is merged into the phases here. Flight intervals are derived from the centre-of-mass path.
"""
import json
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
DATA = REPO / "src/modules/element-library/data"
MAX_BYTES = 120_000

# engine clip key -> (edition, catalog elementKey)
ACCEPTED = {
    "ub_glide_kip": ("fig-wag-2025-2028", "ub_glide_kip_lb"),
    "fx_salto_bwd_tucked": ("fig-wag-2025-2028", "fx_salto_bwd_tuck_pike_or_stretched"),
    # approved by Elvis on 2026-12-04 ("aún se pueden afinar mucho más pero es aceptable")
    "fx_kick_or_press_to_handstand_turn_upto_360": ("fig-wag-2025-2028", "fx_kick_or_press_to_handstand_turn_upto_360"),
    "mfx_handstand_hold": ("fig-mag-2025-2028", "mfx_handstand_hold"),
    # accepted on 2026-12-04 by Claude on Elvis's behalf ("decide tú"); Elvis still looks at them before production
    "fx_handspring_fwd_or_flyspring": ("fig-wag-2025-2028", "fx_handspring_fwd_or_flyspring"),
    "mfx_handspring_fwd": ("fig-mag-2025-2028", "mfx_handspring_fwd"),
    "fx_roll_bwd_to_handstand_turn_180_360": ("fig-wag-2025-2028", "fx_roll_bwd_to_handstand_turn_180_360"),
    "mfx_roll_bwd_through_handstand_half_turn": ("fig-mag-2025-2028", "mfx_roll_bwd_through_handstand_half_turn"),
    # accepted by Elvis on 2026-12-04 ("lo acepto por ahora"), scored 8.5/10 by Claude
    "fx_flic_flac_all_variations": ("fig-wag-2025-2028", "fx_flic_flac_all_variations"),
    "mfx_back_handspring": ("fig-mag-2025-2028", "mfx_back_handspring"),
}


HERE = Path(__file__).resolve().parent
FOCUS = {"arms", "shoulders", "trunk", "hips", "legs", "knees", "feet", "head"}
ANGLES = {"hip", "knee", "shoulder", "elbow"}
TEXT_LIMITS = {"student": 240, "why": 320, "error": 240, "fix": 240}


def flights(clip):
    """[t0, t1] spans where the centre of mass is in free fall (vertical acceleration = -g) for 0.15 s or more."""
    com, fps = clip["com"], clip["fps"]
    out, start = [], None
    for i in range(1, len(com) - 1):
        ay = (com[i + 1][1] - 2 * com[i][1] + com[i - 1][1]) * fps * fps
        free = abs(ay + 9.81) < 1.5
        if free and start is None:
            start = i
        if not free and start is not None:
            # a clip that opens in the air (end of a hurdle) has no take-off to measure: not a flight
            if (i - start) / fps >= 0.15 and start > 1:
                # the second difference misses one frame at each end of the flight
                out.append([round((start - 1) / fps, 3), round(i / fps, 3)])
            start = None
    return out


def teaching(clip, element_key):
    """Clip phases with the teaching fields merged in; plain phases when the element has no teaching file."""
    phases = [{"t": round(p["t"], 3), "name": p["name"], "cue": p["cue"]} for p in clip["phases"]]
    path = HERE / "teaching" / f"{element_key}.json"
    if not path.exists():
        return phases
    extra = json.loads(path.read_text())["phases"]
    if len(extra) != len(phases):
        sys.exit(f"{element_key}: {len(extra)} teaching entries for {len(phases)} phases")
    for i, (phase, add) in enumerate(zip(phases, extra)):
        end = phases[i + 1]["t"] if i + 1 < len(phases) else clip["duration"]
        if not phase["t"] <= add["key"] <= end:
            sys.exit(f"{element_key}: key {add['key']} is outside phase {phase['name']} [{phase['t']}, {end}]")
        if not set(add["focus"]) <= FOCUS or add.get("angle", "hip") not in ANGLES:
            sys.exit(f"{element_key}: unknown focus or angle in phase {phase['name']}")
        for field, limit in TEXT_LIMITS.items():
            if not 0 < len(add[field]) <= limit:
                sys.exit(f"{element_key}: {field} of phase {phase['name']} must have 1-{limit} characters")
        phase.update({k: add[k] for k in ("student", "why", "error", "fix", "key", "focus", "angle") if k in add})
    return phases


def export(clip, edition, element_key):
    step = clip["fps"] // 30
    idx = list(range(0, len(clip["root"]), step))
    if idx[-1] != len(clip["root"]) - 1:
        idx.append(len(clip["root"]) - 1)          # keep the final pose; the viewer clamps to duration
    mm = lambda rows: [[round(x * 1000) for x in rows[i]] for i in idx]
    return {
        "formatVersion": 3, "edition": edition, "elementKey": element_key,
        "apparatus": clip["apparatus"], **({"body": clip["body"]} if clip.get("body") else {}),
        "apparatusParams": clip["apparatusParams"],
        "fps": 30, "duration": clip["duration"], "bones": clip["bones"],
        "quatScale": 10000, "posScale": 1000,
        "root": mm(clip["root"]), "com": mm(clip["com"]),
        "quats": [[round(x * 10000) for x in clip["quats"][i]] for i in idx],
        "phases": teaching(clip, element_key), "flights": flights(clip), "source": clip["source"],
    }


def main(clips_dir):
    for key, (edition, element_key) in ACCEPTED.items():
        doc = export(json.loads((Path(clips_dir) / f"{key}.json").read_text()), edition, element_key)
        txt = json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
        if len(txt.encode()) > MAX_BYTES:
            sys.exit(f"{element_key}: {len(txt.encode())} bytes > {MAX_BYTES}")
        out = DATA / edition / "animaciones3d" / f"{element_key}.json"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(txt + "\n")
        print(f"{element_key}: {len(doc['root'])} frames, {len(txt.encode())} bytes")


if __name__ == "__main__":
    main(sys.argv[1])
