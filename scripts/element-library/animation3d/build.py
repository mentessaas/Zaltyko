"""Build clips, validate them, write clips/<key>.json and clips/index.json.

Usage: python build.py [--proto DIR] [--measures DIR] [keys...]
Exit code 1 when any validator fails.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

import numpy as np

import skeleton
from anatomy import Body, ANIMATED, GRIP_BONES
from mass import MassModel
from clip import write_clip
import validate

HERE = Path(__file__).resolve().parent
# Both folders live outside the repository (bodies, viewer and clips; private measurement notes).
PROTO = Path(os.environ.get("ANIM3D_PROTO", "prototype"))
MEAS = Path(os.environ.get("ANIM3D_MEASURES", "measures"))


def builders():
    import elements
    return {
        "fx_salto_bwd_tucked": elements.salto_bwd_tucked,
        "fx_salto_bwd_stretched_full_twist": getattr(elements, "salto_bwd_stretched_full_twist", None),
        "fx_cartwheel": getattr(elements, "cartwheel", None),
        "fx_cartwheel_cmu": getattr(elements, "cartwheel_cmu", None),
        "ub_glide_kip": getattr(elements, "glide_kip", None),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--proto", default=str(PROTO))
    ap.add_argument("--measures", default=str(MEAS))
    ap.add_argument("keys", nargs="*")
    a = ap.parse_args()
    proto = Path(a.proto)
    sk = skeleton.load(proto / "gimnasta-f.glb")
    body = Body(sk)
    mass = MassModel(body)
    bs = {k: v for k, v in builders().items() if v is not None}
    keys = a.keys or list(bs)
    all_ok = True
    summary = {}
    for key in keys:
        t0 = time.time()
        meas = validate.load_measurements(key, a.measures)
        eng, meta = bs[key](body, mass, meas)
        frames, coms = eng.render()
        bones = ANIMATED + (GRIP_BONES if meta.get("grip") else meta.get("extra_bones", []))
        size = write_clip(proto / "clips" / f"{key}.json", body, frames, key=key, title=meta["title"],
                          apparatus=meta["apparatus"], apparatus_params=meta["apparatus_params"], fps=eng.fps,
                          phases=meta["phases"], source=meta.get("source", "fisica"), notes=meta.get("notes", ""),
                          bones=bones, coms=coms)
        import calib
        mchk, devs = calib.checks(key, eng, frames, coms, meta, meas)
        res, peak = validate.run_all(eng, frames, coms, meta, mchk)
        ok, txt = validate.report(res)
        all_ok &= ok
        print(f"\n== {key}: {'PASS' if ok else 'FAIL'}  ({len(frames)} frames, {size/1024:.0f} KB, {time.time()-t0:.0f} s)")
        print(txt)
        for d in devs:
            print("  [deviation]", d)
        summary[key] = {"ok": ok, "sizeKB": round(size / 1024), "results": {k: [bool(p), float(v), d] for k, (p, v, d) in res.items()},
                        "events": meta.get("events", {}), "deviations": devs, "peaks": {k: [round(float(x), 1) for x in v] for k, v in peak.items()},
                        "log": [{kk: (vv.tolist() if isinstance(vv, np.ndarray) else (float(vv) if isinstance(vv, (np.floating, float)) else vv))
                                 for kk, vv in e.items() if kk not in ("rates", "fit")} for e in meta.get("log", [])]}
    idx_path = proto / "clips" / "index.json"
    titles = {}
    for p in sorted((proto / "clips").glob("*.json")):
        if p.name in ("index.json", "validation.json") or p.stem.startswith("test_"):
            continue
        d = json.loads(p.read_text())
        titles[d["key"]] = d["title"]
    idx_path.write_text(json.dumps([{"key": k, "title": v} for k, v in titles.items()], ensure_ascii=False, indent=1))
    vpath = proto / "clips" / "validation.json"
    old = json.loads(vpath.read_text()) if vpath.exists() else {}
    old.update(summary)
    vpath.write_text(json.dumps(old, ensure_ascii=False, indent=1, default=str))
    sys.exit(0 if all_ok else 1)


if __name__ == "__main__":
    main()
