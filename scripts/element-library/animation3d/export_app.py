"""Export engine clips (format 3, floats, 60 fps) to the app's compact files.

Usage: python export_app.py <prototype clips dir>
Writes src/modules/element-library/data/<edition>/animaciones3d/<elementKey>.json for every entry of
ACCEPTED: 30 fps (the viewer slerps between frames), rotations as integers x10000, positions in mm.
Only elements Elvis has approved by eye belong in ACCEPTED (ADR-0032 §8).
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
}


def export(clip, edition, element_key):
    step = clip["fps"] // 30
    idx = list(range(0, len(clip["root"]), step))
    if idx[-1] != len(clip["root"]) - 1:
        idx.append(len(clip["root"]) - 1)          # keep the final pose; the viewer clamps to duration
    mm = lambda rows: [[round(x * 1000) for x in rows[i]] for i in idx]
    return {
        "formatVersion": 3, "edition": edition, "elementKey": element_key,
        "apparatus": clip["apparatus"], "apparatusParams": clip["apparatusParams"],
        "fps": 30, "duration": clip["duration"], "bones": clip["bones"],
        "quatScale": 10000, "posScale": 1000,
        "root": mm(clip["root"]), "com": mm(clip["com"]),
        "quats": [[round(x * 10000) for x in clip["quats"][i]] for i in idx],
        "phases": clip["phases"], "source": clip["source"],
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
