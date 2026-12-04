"""Anatomical pose layer: coach-language joint angles -> world bone rotations of the rig.

Axes (body frame, equal to world in the zero pose): X = gymnast's left, Y = up, Z = forward.
Zero pose = standing straight, feet together, arms by the sides, palms to the thighs.

Sign conventions (degrees, positive values):
  spine_flex  forward bend          spine_side  bend to the left      spine_twist  chest turns left
  neck_flex   chin to chest         neck_side, neck_twist as the spine
  per side (suffix _l / _r):
  sh_flex     arm forward and up (180 = overhead)   sh_abd   arm out to the side   sh_rot  external rotation
  clav        shoulder shrug (added automatically when the arm goes overhead)
  elbow       flexion               wrist   flexion toward the palm             grip  finger curl 0..1
  hip_flex    thigh forward and up  hip_abd  leg out to the side                hip_rot  external rotation
  knee        flexion               ankle   pointed toes (plantar flexion)      toe   toe curl
Anatomical rotations are composed parent-to-child, so a child angle is measured relative to its
parent segment (as a coach would read it). Each bone has a constant correction (the zero pose
rotation `zero_r`) that takes the rig's A-pose rest to the anatomical zero pose.
"""
from __future__ import annotations

import numpy as np

from mathutil import rx, ry, rz, arc, frame

D = np.pi / 180.0
SIDES = ("l", "r")
SPINE = (("spine_01", 0.30), ("spine_02", 0.35), ("spine_03", 0.35))
NECK = (("neck_01", 0.55), ("head", 0.45))
FINGERS = ("index", "middle", "ring", "pinky", "thumb")
ANIMATED = ["pelvis", "spine_01", "spine_02", "spine_03", "neck_01", "head",
            "clavicle_l", "upperarm_l", "lowerarm_l", "hand_l",
            "clavicle_r", "upperarm_r", "lowerarm_r", "hand_r",
            "thigh_l", "calf_l", "foot_l", "ball_l", "thigh_r", "calf_r", "foot_r", "ball_r"]
GRIP_BONES = [f"{f}_{s}_{side}" for side in SIDES for f in FINGERS for s in ("01", "02")]

PARAMS = ["spine_flex", "spine_side", "spine_twist", "neck_flex", "neck_side", "neck_twist"] + [
    f"{p}_{s}" for s in SIDES for p in
    ("sh_flex", "sh_abd", "sh_rot", "clav", "elbow", "wrist", "grip", "thumb",
     "hip_flex", "hip_abd", "hip_rot", "knee", "ankle", "toe")]

# Joint ranges used by the validator (degrees). Generous gymnast ranges, not average-person ranges.
LIMITS = {
    "spine_flex": (-75, 95), "spine_side": (-45, 45), "spine_twist": (-50, 50),
    "neck_flex": (-60, 70), "neck_side": (-40, 40), "neck_twist": (-70, 70),
    "sh_flex": (-60, 200), "sh_abd": (-40, 200), "sh_rot": (-90, 90), "clav": (-10, 35),
    "elbow": (-12, 150), "wrist": (-95, 90), "grip": (-0.3, 1), "thumb": (-60, 30),
    "hip_flex": (-45, 150), "hip_abd": (-25, 95), "hip_rot": (-45, 60), "knee": (-8, 160),
    "ankle": (-45, 75), "toe": (-60, 40),
}


def zero_pose(overrides=None):
    p = {k: 0.0 for k in PARAMS}
    if overrides:
        p.update(overrides)
    return p


def sym(**kw):
    """Expand side-free keys (sh_flex=..) to both sides, keep explicit _l/_r keys."""
    out = {}
    for k, v in kw.items():
        if k.endswith("_l") or k.endswith("_r") or not any(k == b for b in
                                                            ("sh_flex", "sh_abd", "sh_rot", "clav", "elbow", "wrist", "grip",
                                                             "hip_flex", "hip_abd", "hip_rot", "knee", "ankle", "toe", "lift", "thumb")):
            out[k] = v
        else:
            out[k + "_l"] = v
            out[k + "_r"] = v
    return out


class Body:
    """Rig + anatomical mapping."""

    def __init__(self, sk):
        self.sk = sk
        n = len(sk.names)
        self.n = n
        # bone direction = local +Y of the rest world rotation
        rest_dir = sk.rest_world_r[:, :, 1]
        swing = [np.eye(3)] * n
        target = {}
        for s, sg in (("l", 1), ("r", -1)):
            a = 6 * D                                   # arms clear the hips
            target[f"upperarm_{s}"] = np.array([sg * np.sin(a), -np.cos(a), 0.0])
            target[f"lowerarm_{s}"] = np.array([sg * np.sin(a + 4 * D), -np.cos(a + 4 * D), 0.0])
            target[f"hand_{s}"] = target[f"lowerarm_{s}"]
            hip = sk.rest_world_p[sk.i(f"thigh_{s}")]
            ankle_x = sg * 0.052                        # feet together (ankles touch)
            tdir = np.array([ankle_x - hip[0], -(hip[1] - 0.065), 0.0])
            target[f"thigh_{s}"] = tdir
            target[f"calf_{s}"] = tdir
        for k, nm in enumerate(sk.names):
            p = sk.parent[k]
            if nm in target:
                swing[k] = arc(rest_dir[k], target[nm])
            elif p >= 0:
                swing[k] = swing[p]
        self.zero_r = np.array([swing[k] @ sk.rest_world_r[k] for k in range(n)])
        # foot: keep it flat on the floor after the leg swing (pure yaw/pitch fix of the swing)
        for s in SIDES:
            for b in (f"foot_{s}", f"ball_{s}"):
                k = sk.i(b)
                self.zero_r[k] = sk.rest_world_r[k]
        # finger bones and the anatomical frame of each bone in its zero pose = world axes
        self.pelvis_rest = sk.rest_world_p[sk.i("pelvis")]
        zp = sk.positions_from_world_r(self.zero_r, self.pelvis_rest)
        # lift so the lowest foot point is on the floor (computed later from contact points)
        self.zero_p = zp
        self.root_world_r = sk.rest_world_r[sk.i("Root")]
        self.root_world_p = sk.rest_world_p[sk.i("Root")]
        self._finger_axis = {}
        self.points = {}
        self._contact_points()

    # ------------------------------------------------------------------ pose -> rotations
    def anat_rotations(self, pose, root_r, fingers=True):
        """Anatomical world rotation G for every bone. root_r: pelvis segment orientation (3x3)."""
        sk = self.sk
        G = [None] * self.n
        g = lambda name: G[sk.i(name)]

        def setg(name, m):
            G[sk.i(name)] = m
        for k, nm in enumerate(sk.names):
            if sk.parent[k] < 0 or nm == "Root":
                G[k] = np.eye(3)
        setg("pelvis", root_r)
        prev = root_r
        for nm, f in SPINE:
            prev = prev @ rx(f * pose["spine_flex"] * D) @ rz(-f * pose["spine_side"] * D) @ ry(f * pose["spine_twist"] * D)
            setg(nm, prev)
        for nm, f in NECK:
            prev = prev @ rx(f * pose["neck_flex"] * D) @ rz(-f * pose["neck_side"] * D) @ ry(f * pose["neck_twist"] * D)
            setg(nm, prev)
        thorax = g("spine_03")
        pelvis = g("pelvis")
        for s, sg in (("l", 1), ("r", -1)):
            P = lambda key: pose[f"{key}_{s}"]
            elev = max(0.0, max(P("sh_flex"), P("sh_abd")) - 90.0) * 0.28 + P("clav")
            setg(f"clavicle_{s}", thorax @ rz(sg * elev * D))
            ua = thorax @ rx(-P("sh_flex") * D) @ rz(sg * P("sh_abd") * D) @ ry(-sg * P("sh_rot") * D)
            setg(f"upperarm_{s}", ua)
            fa = ua @ rx(-P("elbow") * D)
            setg(f"lowerarm_{s}", fa)
            hd = fa @ rz(-sg * P("wrist") * D)
            setg(f"hand_{s}", hd)
            th = pelvis @ rx(-P("hip_flex") * D) @ rz(sg * P("hip_abd") * D) @ ry(-sg * P("hip_rot") * D)
            setg(f"thigh_{s}", th)
            cf = th @ rx(P("knee") * D)
            setg(f"calf_{s}", cf)
            ft = cf @ rx(P("ankle") * D)
            setg(f"foot_{s}", ft)
            setg(f"ball_{s}", ft @ rx(P("toe") * D))
            curl = P("grip")
            for fg in (FINGERS if fingers else ()):
                amt = (55 if fg == "thumb" else 85) * curl * D + (P("thumb") * D if fg == "thumb" else 0.0)
                prevf = hd
                for seg in ("01", "02", "03"):
                    nm = f"{fg}_{seg}_{s}"
                    if nm not in sk.index:
                        continue
                    prevf = prevf @ rz(-sg * amt * (0.8 if seg == "01" else 1.0))
                    setg(nm, prevf)
        for k in range(self.n):
            if G[k] is None:
                G[k] = G[sk.parent[k]]
        return G

    def world(self, pose, root_r, pelvis_p, override=None, fingers=True):
        """World rotations and joint positions. override: {bone: world rotation} (from IK/contacts);
        children of an overridden bone follow it."""
        sk = self.sk
        G = self.anat_rotations(pose, root_r, fingers)
        W = np.empty((self.n, 3, 3))
        Ga = [None] * self.n
        override = override or {}
        for k, nm in enumerate(sk.names):
            p = sk.parent[k]
            if nm in override:
                W[k] = override[nm]
                Ga[k] = W[k] @ self.zero_r[k].T
            elif p < 0:
                Ga[k] = G[k]
                W[k] = G[k] @ self.zero_r[k]
            else:
                Ga[k] = Ga[p] @ (G[p].T @ G[k])
                W[k] = Ga[k] @ self.zero_r[k]
        P = sk.positions_from_world_r(W, pelvis_p)
        return W, P

    def anat_of(self, W):
        """Anatomical orientation G of each bone from world rotations."""
        return np.einsum("nij,nkj->nik", W, self.zero_r)

    # ------------------------------------------------------------------ contact points
    def _contact_points(self):
        sk = self.sk
        v = sk.verts
        w = np.zeros((len(v), self.n))
        np.add.at(w, (np.repeat(np.arange(len(v)), 4), sk.joints.ravel()), sk.weights.ravel())
        self.vert_bone_w = w
        pts = {}
        for s in SIDES:
            foot, ball = sk.i(f"foot_{s}"), sk.i(f"ball_{s}")
            fm = (w[:, foot] + w[:, ball]) > 0.5
            fv = v[fm]
            sole = fv[fv[:, 1] < 0.012]
            heel = sole[np.argmin(sole[:, 2])].copy()
            heel[0] = sk.rest_world_p[foot][0] * 0.9 + heel[0] * 0.1
            toe = fv[np.argmax(fv[:, 2])].copy()
            toe[1] = 0.0
            bj = sk.rest_world_p[ball].copy()
            ballc = np.array([bj[0], 0.0, bj[2]])
            pts[f"heel_{s}"] = ("foot_" + s, heel)
            pts[f"toe_{s}"] = ("ball_" + s, toe)
            pts[f"ballc_{s}"] = ("foot_" + s, ballc)
            # hand: palm centre and grip centre, from the zero-pose palm direction (medial)
            hk = sk.i(f"hand_{s}")
            hm = w[:, hk] > 0.6
            hv = v[hm]
            head = sk.rest_world_p[hk]
            d = sk.rest_world_r[hk][:, 1]
            # palm normal in the rest pose = zero-pose medial direction mapped back
            sg = 1 if s == "l" else -1
            palm_world_zero = np.array([-sg, 0.0, 0.0])
            palm_local = self.zero_r[hk].T @ palm_world_zero
            palm_rest = sk.rest_world_r[hk] @ palm_local
            along = (hv - head) @ d
            near = hv[(along > 0.03) & (along < 0.07)]
            thick = (near - head) @ palm_rest
            palm_pt = head + d * 0.05 + palm_rest * thick.max()
            grip_pt = head + d * 0.065 + palm_rest * (thick.max() + 0.018)
            pts[f"palm_{s}"] = (f"hand_{s}", palm_pt)
            pts[f"grip_{s}"] = (f"hand_{s}", grip_pt)
            self.palm_local = getattr(self, "palm_local", {})
            self.palm_local[s] = palm_local
        top = v[np.argmax(v[:, 1])].copy()
        pts["head_top"] = ("head", top)
        # convert to bone-local offsets
        self.points = {}
        for name, (bone, p) in pts.items():
            k = sk.i(bone)
            self.points[name] = (bone, sk.rest_world_r[k].T @ (p - sk.rest_world_p[k]))

    def point(self, name, W, P):
        bone, off = self.points[name]
        k = self.sk.i(bone)
        return P[k] + W[k] @ off

    # ------------------------------------------------------------------ clip export helpers
    def pelvis_local(self, W, P):
        """Pelvis node local translation and the local rotations of every bone."""
        sk = self.sk
        L = sk.local_from_world(W)
        pel = sk.i("pelvis")
        t = self.root_world_r.T @ (P[pel] - self.root_world_p)
        return t, L


def limb_ik(body, W, P, side, kind, target, pole, end_r=None, straight_pref=True):
    """Two-bone IK in world space. kind 'arm' (upperarm, lowerarm, hand) or 'leg' (thigh, calf, foot).
    target: world position for the end point (wrist/ankle joint position). pole: preferred bend
    direction of the middle joint (knee forward / elbow back). Returns overrides {bone: world R}
    and the residual distance."""
    sk = body.sk
    if kind == "arm":
        a, b, c = f"upperarm_{side}", f"lowerarm_{side}", f"hand_{side}"
    else:
        a, b, c = f"thigh_{side}", f"calf_{side}", f"foot_{side}"
    ia, ib, ic = sk.i(a), sk.i(b), sk.i(c)
    la = np.linalg.norm(sk.rest_t[ib])
    lb = np.linalg.norm(sk.rest_t[ic])
    root = P[ia]
    to = np.asarray(target) - root
    dist = np.linalg.norm(to)
    dmax = la + lb - 1e-6
    reach = min(dist, dmax)
    dhat = to / dist
    cos_a = np.clip((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1)
    alpha = np.arccos(cos_a)
    pole = np.asarray(pole, float)
    bend = pole - dhat * (dhat @ pole)
    bend /= np.linalg.norm(bend)
    mid = root + la * (np.cos(alpha) * dhat + np.sin(alpha) * bend)
    end = root + reach * dhat
    out = {}
    # upper bone: rotate the zero-pose frame (dir, pole) onto (new dir, bend)
    for nm, k, p0, p1 in ((a, ia, root, mid), (b, ib, mid, end)):
        zr = body.zero_r[k]
        z_dir = zr[:, 1]
        # zero-pose pole: knee/elbow bend direction expressed in world for the zero pose
        z_pole = np.array([0, 0, 1.0]) if kind == "leg" else np.array([0, 0, -1.0])
        Fz = frame(z_dir, z_pole)
        d = p1 - p0
        # sign of the pole: the bend side for the knee is forward, so the frame pole is the bend dir
        Fn = frame(d, bend if kind == "leg" else bend)
        out[nm] = Fn @ Fz.T @ zr
    if end_r is not None:
        out[c] = end_r
    return out, max(0.0, dist - dmax)
