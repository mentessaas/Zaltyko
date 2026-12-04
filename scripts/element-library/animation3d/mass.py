"""Segment mass model: de Leva (1996) female parameters on the rig's own joint positions.

Source: P. de Leva, "Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters",
J. Biomechanics 29(9):1223-1230, 1996, Table 4 (female). Columns used: mass (% body mass),
longitudinal CM position (% of segment length from the proximal/reference end) and radii of
gyration (% of segment length) about the sagittal (antero-posterior) axis, the transverse
(left-right) axis and the longitudinal axis. Values transcribed from the published table.

Segment endpoints come from the rig: e.g. thigh = hip joint -> knee joint. Trunk landmarks that
are not joints of the rig (xiphoid, omphalion, suprasternale) are placed on the spine bones.
"""
from __future__ import annotations

import numpy as np

BODY_MASS = 45.0   # kg, a 1.52 m senior gymnast; rotations do not depend on it, forces do.
G = 9.81

# name: (mass %, CM % from first landmark, r_sag %, r_trans %, r_long %)
DE_LEVA_F = {
    "head":        (6.68, 58.94, 33.0, 35.9, 31.8),   # vertex -> cervicale
    "upper_trunk": (15.45, 20.77, 74.6, 50.2, 71.8),  # suprasternale -> xiphoid
    "mid_trunk":   (14.65, 45.12, 43.3, 35.4, 41.5),  # xiphoid -> omphalion
    "low_trunk":   (12.47, 49.20, 43.3, 40.2, 44.4),  # omphalion -> hip joint centres
    "upperarm":    (2.55, 57.54, 27.8, 26.0, 14.8),   # shoulder -> elbow
    "forearm":     (1.38, 45.59, 26.1, 25.7, 9.4),    # elbow -> wrist
    "hand":        (0.56, 74.74, 53.1, 45.4, 33.5),   # wrist -> 3rd metacarpale
    "thigh":       (14.78, 36.12, 36.9, 36.4, 16.2),  # hip -> knee
    "shank":       (4.81, 44.16, 27.1, 26.7, 9.3),    # knee -> lateral malleolus
    "foot":        (1.29, 40.14, 29.9, 27.9, 13.9),   # heel -> toe tip
}


class MassModel:
    def __init__(self, body):
        self.body = body
        sk = body.sk
        self.sk = sk
        i = sk.i
        segs = []  # (name, frac, cm, (rs, rt, rl), p_fn, d_fn, bone for orientation)
        J = lambda nm: (lambda W, P: P[i(nm)])
        along = lambda nm, d: (lambda W, P: P[i(nm)] + W[i(nm)][:, 1] * d)
        hipmid = lambda W, P: 0.5 * (P[i("thigh_l")] + P[i("thigh_r")])
        sternum = along("spine_03", 0.235)
        xiphoid = along("spine_03", 0.10)
        omph = J("spine_02")
        vertex = lambda W, P: body.point("head_top", W, P)
        cerv = J("neck_01")
        segs.append(("head", "head", vertex, cerv))
        segs.append(("upper_trunk", "spine_03", sternum, xiphoid))
        segs.append(("mid_trunk", "spine_02", xiphoid, omph))
        segs.append(("low_trunk", "pelvis", omph, hipmid))
        for s in ("l", "r"):
            segs.append(("upperarm", f"upperarm_{s}", J(f"upperarm_{s}"), J(f"lowerarm_{s}")))
            segs.append(("forearm", f"lowerarm_{s}", J(f"lowerarm_{s}"), J(f"hand_{s}")))
            segs.append(("hand", f"hand_{s}", J(f"hand_{s}"), along(f"hand_{s}", 0.085)))
            segs.append(("thigh", f"thigh_{s}", J(f"thigh_{s}"), J(f"calf_{s}")))
            segs.append(("shank", f"calf_{s}", J(f"calf_{s}"), J(f"foot_{s}")))
            segs.append(("foot", f"foot_{s}",
                         (lambda s: lambda W, P: body.point(f"heel_{s}", W, P))(s),
                         (lambda s: lambda W, P: body.point(f"toe_{s}", W, P))(s)))
        self.segs = segs
        tot = sum(DE_LEVA_F[s[0]][0] for s in segs)
        assert abs(tot - 100.0) < 0.05, tot
        self.m = np.array([DE_LEVA_F[s[0]][0] / 100.0 * BODY_MASS for s in segs])
        self.M = self.m.sum()
        self.bone_idx = [i(s[1]) for s in segs]

    def state(self, W, P):
        """Segment CM positions (k,3) and inertia tensors in world (k,3,3); also the orientation
        matrices used (k,3,3)."""
        cms, inert, rots = [], [], []
        G_all = self.body.anat_of(W)
        for (name, bone, pf, df), m in zip(self.segs, self.m):
            a, b = pf(W, P), df(W, P)
            f, cm, rs, rt, rl = DE_LEVA_F[name]
            L = np.linalg.norm(b - a)
            cms.append(a + (b - a) * cm / 100.0)
            R = G_all[self.sk.i(bone)]
            Il = np.diag([m * (rt / 100 * L) ** 2, m * (rl / 100 * L) ** 2, m * (rs / 100 * L) ** 2])
            inert.append(R @ Il @ R.T)
            rots.append(R)
        return np.array(cms), np.array(inert), np.array(rots)

    def com(self, W, P):
        cms, _, _ = self.state(W, P)
        return (self.m[:, None] * cms).sum(0) / self.M

    def inertia_about_com(self, W, P):
        cms, inert, _ = self.state(W, P)
        c = (self.m[:, None] * cms).sum(0) / self.M
        I = inert.sum(0)
        for m, r in zip(self.m, cms - c):
            I += m * ((r @ r) * np.eye(3) - np.outer(r, r))
        return I

    def momentum(self, s0, s1, h, about="com", point=None):
        """Angular momentum from two states (cms, inertia, rots) h seconds apart.
        about='com': about the moving whole-body CM. about='point': about a fixed point."""
        c0, I0, R0 = s0
        c1, I1, R1 = s1
        m = self.m[:, None]
        if about == "com":
            g0 = (m * c0).sum(0) / self.M
            g1 = (m * c1).sum(0) / self.M
            r0, r1 = c0 - g0, c1 - g1
        else:
            r0, r1 = c0 - point, c1 - point
        rm = 0.5 * (r0 + r1)
        v = (r1 - r0) / h
        L = (m * np.cross(rm, v)).sum(0)
        for k in range(len(self.m)):
            dR = R1[k] @ R0[k].T
            w = np.array([dR[2, 1] - dR[1, 2], dR[0, 2] - dR[2, 0], dR[1, 0] - dR[0, 1]]) / (2 * h)
            L += 0.5 * (I0[k] + I1[k]) @ w
        return L
