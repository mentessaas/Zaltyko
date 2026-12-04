"""BVH reader and retarget of CMU motion capture onto the anatomical channels of the gymnast.

The retarget is direction based (scale free): pelvis and thorax frames from the hips / shoulders
and the spine, limb directions from the joint positions. It produces the same keyed channels a
hand-made element uses (root yaw/wheel/salto, spine, hips, knees, shoulders, elbows) plus the
centre-of-mass path and the contact events, so the clip is rendered and validated by the same engine.
"""
from __future__ import annotations

from pathlib import Path

import numpy as np

from mathutil import rx, ry, rz, frame

D = np.pi / 180.0


class BVH:
    def __init__(self, path):
        tok = Path(path).read_text().split()
        self.names, self.parent, self.offset, self.channels = [], [], [], []
        stack, i = [], 0
        while tok[i] != "MOTION":
            t = tok[i]
            if t in ("ROOT", "JOINT"):
                self.names.append(tok[i + 1])
                self.parent.append(stack[-1] if stack else -1)
                i += 2
            elif t == "End":
                self.names.append(self.names[stack[-1]] + "_end")
                self.parent.append(stack[-1])
                self.channels.append([])
                i += 2
            elif t == "{":
                stack.append(len(self.names) - 1)
                i += 1
            elif t == "}":
                stack.pop()
                i += 1
            elif t == "OFFSET":
                self.offset.append([float(x) for x in tok[i + 1:i + 4]])
                i += 4
            elif t == "CHANNELS":
                n = int(tok[i + 1])
                self.channels.append(tok[i + 2:i + 2 + n])
                i += 2 + n
            else:
                i += 1
        self.offset = np.array(self.offset)
        i += 1
        nf = int(tok[i + 1])
        self.dt = float(tok[i + 4])
        vals = np.array([float(x) for x in tok[i + 5:]])
        self.data = vals.reshape(nf, -1)
        self.index = {n: k for k, n in enumerate(self.names)}

    def positions(self, f):
        """Global joint positions (n,3) and rotations for frame f."""
        row = self.data[f]
        n = len(self.names)
        P, R = np.zeros((n, 3)), np.zeros((n, 3, 3))
        c = 0
        for k in range(n):
            loc_t = self.offset[k].copy()
            loc_r = np.eye(3)
            for ch in self.channels[k]:
                v = row[c]
                c += 1
                if ch == "Xposition":
                    loc_t[0] = v
                elif ch == "Yposition":
                    loc_t[1] = v
                elif ch == "Zposition":
                    loc_t[2] = v
                elif ch == "Xrotation":
                    loc_r = loc_r @ rx(v * D)
                elif ch == "Yrotation":
                    loc_r = loc_r @ ry(v * D)
                elif ch == "Zrotation":
                    loc_r = loc_r @ rz(v * D)
            p = self.parent[k]
            if p < 0:
                P[k], R[k] = loc_t, loc_r
            else:
                P[k] = P[p] + R[p] @ loc_t
                R[k] = R[p] @ loc_r
        return P, R


def euler_yzx(Rm):
    """R = Ry(a) Rz(b) Rx(c) -> (a, b, c) in degrees (root yaw, wheel, salto)."""
    b = np.arcsin(np.clip(Rm[1, 0], -1, 1))
    a = np.arctan2(-Rm[2, 0], Rm[0, 0])
    c = np.arctan2(-Rm[1, 2], Rm[1, 1])
    return np.degrees([a, b, c])


def unwrap(seq):
    out = np.array(seq, float)
    for k in range(1, len(out)):
        out[k:] -= 360.0 * np.round((out[k] - out[k - 1]) / 360.0)
    return out


def retarget(bvh, body, frames, mirror=False, refl=None):
    """Anatomical channels per frame (dict of arrays) + world helpers (scaled, Y-up, metres).
    mirror swaps the gymnast's left and right (so a right-handed performer becomes a left cartwheel)."""
    J = bvh.index
    L, Rn = ("Left", "Right") if not mirror else ("Right", "Left")
    sk = body.sk
    # scale: CMU leg length (hip-knee-ankle) to the rig's
    P0, _ = bvh.positions(frames[0])
    leg_c = np.linalg.norm(P0[J["LeftLeg"]] - P0[J["LeftUpLeg"]]) + np.linalg.norm(P0[J["LeftFoot"]] - P0[J["LeftLeg"]])
    leg_r = np.linalg.norm(sk.rest_t[sk.i("calf_l")]) + np.linalg.norm(sk.rest_t[sk.i("foot_l")])
    scale = leg_r / leg_c
    mir = (np.diag([-1.0, 1.0, 1.0]) if refl is None else np.asarray(refl, float)) if mirror else np.eye(3)
    out = {k: [] for k in ("yaw", "wheel", "salto", "spine_flex", "spine_side", "spine_twist", "neck_flex")}
    for s in ("l", "r"):
        for c in ("sh_flex", "sh_abd", "elbow", "hip_flex", "hip_abd", "hip_rot", "knee", "ankle"):
            out[f"{c}_{s}"] = []
    pos = {k: [] for k in ("hips", "hand_l", "hand_r", "toe_l", "toe_r", "foot_l", "foot_r")}
    for f in frames:
        P, _ = bvh.positions(f)
        P = (P * scale) @ mir.T
        g = lambda n: P[J[n]]
        # pelvis frame: x = gymnast's left (from right hip to left hip), y = up the spine
        xl = g(f"{L}UpLeg") - g(f"{Rn}UpLeg")
        up = g("Spine") - 0.5 * (g(f"{L}UpLeg") + g(f"{Rn}UpLeg"))
        Fp = frame(up, np.cross(xl, up))          # columns x, y, z (z = forward)
        Fp = np.column_stack([np.cross(Fp[:, 1], Fp[:, 2]), Fp[:, 1], Fp[:, 2]])
        xs = g(f"{L}Arm") - g(f"{Rn}Arm")
        ups = g("Neck") - g("Spine")
        Ft = frame(ups, np.cross(xs, ups))
        a, b, c = euler_yzx(Fp)
        out["yaw"].append(a)
        out["wheel"].append(b)
        out["salto"].append(c)
        rel = Fp.T @ Ft
        out["spine_flex"].append(np.degrees(np.arctan2(rel[2, 1], rel[1, 1])))
        out["spine_side"].append(np.degrees(np.arcsin(np.clip(-rel[0, 1], -1, 1))))
        out["spine_twist"].append(np.degrees(np.arctan2(rel[0, 2], rel[2, 2])))
        hd = Ft.T @ (g("Head") - g("Neck"))
        out["neck_flex"].append(np.degrees(np.arctan2(hd[2], hd[1])))
        for s, side, sg in (("l", L, 1), ("r", Rn, -1)):
            for (chf, cha, upper, mid, low, Fr) in (("sh_flex", "sh_abd", f"{side}Arm", f"{side}ForeArm", f"{side}Hand", Ft),
                                                    ("hip_flex", "hip_abd", f"{side}UpLeg", f"{side}Leg", f"{side}Foot", Fp)):
                d = Fr.T @ (g(mid) - g(upper))
                d /= np.linalg.norm(d)
                out[f"{chf}_{s}"].append(np.degrees(np.arctan2(d[2], -d[1])))
                out[f"{cha}_{s}"].append(np.degrees(np.arcsin(np.clip(sg * d[0], -1, 1))))
                u, w = g(mid) - g(upper), g(low) - g(mid)
                ang = np.degrees(np.arccos(np.clip(u @ w / np.linalg.norm(u) / np.linalg.norm(w), -1, 1)))
                out["elbow_" + s if chf == "sh_flex" else "knee_" + s].append(ang)
            out[f"hip_rot_{s}"].append(0.0)
            sh = g(f"{side}Foot") - g(f"{side}Leg")
            ft = g(f"{side}ToeBase") - g(f"{side}Foot")
            ang = np.degrees(np.arccos(np.clip(sh @ ft / np.linalg.norm(sh) / np.linalg.norm(ft), -1, 1)))
            out[f"ankle_{s}"].append(90.0 - ang)
            pos[f"hand_{s}"].append(g(f"{side}Hand"))
            pos[f"toe_{s}"].append(g(f"{side}ToeBase"))
            pos[f"foot_{s}"].append(g(f"{side}Foot"))
        pos["hips"].append(g("Hips"))
    out = {k: np.array(v) for k, v in out.items()}
    for k in ("yaw", "wheel", "salto"):
        out[k] = unwrap(out[k])
    pos = {k: np.array(v) for k, v in pos.items()}
    return out, pos, scale
