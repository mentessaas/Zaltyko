"""Clip JSON writer (formatVersion 3)."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from mathutil import mat_to_quat


def write_clip(path, body, frames, *, key, title, apparatus, apparatus_params, fps, phases, source, notes,
               bones, coms, extra=None):
    """frames: list of (W, P) world rotations/positions per frame."""
    sk = body.sk
    idx = [sk.i(b) for b in bones]
    root, quats = [], []
    prev = None
    for W, P in frames:
        t, L = body.pelvis_local(W, P)
        root.append([round(float(x), 4) for x in t])
        row = []
        for k, i in enumerate(idx):
            q = mat_to_quat(L[i])
            if prev is not None and np.dot(q, prev[k]) < 0:   # keep hemisphere continuity for slerp
                q = -q
            row.append(q)
        prev = row
        quats.append([round(float(x), 4) for q in row for x in q])
    doc = {
        "formatVersion": 3, "key": key, "title": title, "apparatus": apparatus,
        "apparatusParams": apparatus_params, "fps": fps,
        "duration": round((len(frames) - 1) / fps, 4), "bones": bones, "root": root, "quats": quats,
        "com": [[round(float(x), 4) for x in c] for c in coms],
        "phases": phases, "source": source, "notes": notes,
    }
    if extra:
        doc.update(extra)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(doc, separators=(",", ":"))
    Path(path).write_text(txt)
    return len(txt)
