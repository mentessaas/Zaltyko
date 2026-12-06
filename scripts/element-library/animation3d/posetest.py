"""Static pose gallery to check the anatomical mapping visually (clip `test_poses`)."""
import os
import sys
from pathlib import Path

import numpy as np

import skeleton
from anatomy import Body, zero_pose, sym, ANIMATED
from clip import write_clip
from mathutil import rx

PROTO = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ.get("ANIM3D_PROTO", "prototype"))

POSES = [
    ("Cero", {}, 0),
    ("Brazos arriba", sym(sh_flex=180), 0),
    ("Brazos en cruz", sym(sh_abd=90), 0),
    ("Agrupado", sym(hip_flex=125, knee=140, ankle=45, sh_flex=50, elbow=80, spine_flex=30, neck_flex=10), 0),
    ("Carpado", sym(hip_flex=125, ankle=45, sh_flex=130, spine_flex=15), 0),
    ("Piernas abiertas", sym(hip_flex=95, hip_abd=55, ankle=45, sh_flex=90), 0),
    ("Spagat", {"hip_flex_l": 90, "hip_flex_r": -80, "ankle_l": 45, "ankle_r": 45, **sym(sh_abd=90)}, 0),
    ("Codo y muñeca", sym(sh_flex=90, elbow=90, wrist=40), 0),
    ("Rotación cadera", sym(hip_rot=40, knee=30), 0),
    ("Inclinación", {"spine_side": 30, "spine_twist": 30, "neck_twist": 40}, 0),
    ("Agarre", sym(sh_flex=180, grip=1), 0),
]


def main():
    sk = skeleton.load(PROTO / "gimnasta-f.glb")
    body = Body(sk)
    frames, coms, phases = [], [], []
    fps, hold = 60, 0.5
    t = 0.0
    for name, pz, pitch in POSES:
        pose = zero_pose(pz)
        W, P = body.world(pose, rx(pitch), np.array([0, 1.0, 0]))
        # put the lowest skin point at y=0
        v = sk.skin(W, P)
        lift = -v[:, 1].min()
        P = P + np.array([0, lift, 0])
        W, P = body.world(pose, rx(pitch), P[sk.i("pelvis")])
        phases.append({"t": round(t, 3), "name": name, "cue": ""})
        for _ in range(int(hold * fps)):
            frames.append((W, P))
            coms.append(P[sk.i("pelvis")])
            t += 1 / fps
    write_clip(PROTO / "clips" / "test_poses.json", body, frames, key="test_poses", title="Prueba de poses",
               apparatus="floor", apparatus_params={"floorSize": 12}, fps=fps, phases=phases, source="fisica",
               notes="galería de poses", bones=ANIMATED + [b for b in sk.names if any(f in b for f in ("index", "middle", "ring", "pinky", "thumb"))], coms=coms)
    for nm, (bone, off) in body.points.items():
        print(nm, bone, off.round(3))


if __name__ == "__main__":
    main()
