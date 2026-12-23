"""Validators. Each returns (ok, value, detail); run_all fails loudly (non-zero exit in build.py)."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from engine import FOOT_POINTS
from mass import G

D = np.pi / 180.0
TOL = {
    "com_parabola_m": 0.002,        # flight CM vs analytic parabola
    "accel_err_ms2": 0.25,          # flight CM acceleration vs (0,-g,0)
    "L_drift_rel": 0.03,            # flight angular momentum (somersault axis) drift (FD of 30 segments)
    "floor_pen_m": 0.015,           # skin below the floor (soft tissue under a pinned foot/hand)
    "bar_pen_m": 0.02,              # skin inside the bar (hands excluded; thighs/hips may press)
    "slide_m": 0.01,                # pinned contacts
    "dv_ms": 0.12,                  # CM velocity jump at take-off/landing
    "dx_m": 0.002,                  # CM position jump at phase boundaries
    "zmp_m": 0.035,                 # ZMP outside the support area
}


def _hull(pts):
    pts = sorted(set(map(tuple, np.round(pts, 6))))
    if len(pts) <= 2:
        return np.array(pts)

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0:
            lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0:
            up.pop()
        up.append(p)
    return np.array(lo[:-1] + up[:-1])


def _dist_outside(hull, p):
    """Distance from 2D point p to the convex polygon (0 if inside)."""
    if len(hull) == 1:
        return float(np.linalg.norm(p - hull[0]))
    if len(hull) == 2:
        a, b = hull
        u = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        return float(np.linalg.norm(p - (a + u * (b - a))))
    inside = True
    best = 1e9
    for i in range(len(hull)):
        a, b = hull[i], hull[(i + 1) % len(hull)]
        e = b - a
        if e[0] * (p[1] - a[1]) - e[1] * (p[0] - a[0]) < 0:
            inside = False
        u = np.clip((p - a) @ e / (e @ e), 0, 1)
        best = min(best, np.linalg.norm(p - (a + u * e)))
    return 0.0 if inside else float(best)


def joint_angles(body, W):
    """Actual anatomical angles (deg) recovered from the final bone rotations (after IK)."""
    sk = body.sk
    G_ = body.anat_of(W)
    g = lambda n: G_[sk.i(n)]
    dirn = lambda n: W[sk.i(n)][:, 1]
    out = {}
    for s, sg in (("l", 1), ("r", -1)):
        d = g(f"thigh_{s}").T @ dirn(f"calf_{s}")
        out[f"knee_{s}"] = np.degrees(np.arctan2(-d[2], -d[1]))
        out[f"knee_dev_{s}"] = np.degrees(np.arcsin(np.clip(abs(d[0]), 0, 1)))
        d = g(f"upperarm_{s}").T @ dirn(f"lowerarm_{s}")
        out[f"elbow_{s}"] = np.degrees(np.arctan2(d[2], -d[1]))
        d = g("pelvis").T @ dirn(f"thigh_{s}")
        # elevation of the thigh from the pelvis' down axis, its backward part (extension) and its
        # sideways part (abduction); well defined in every plane, unlike Euler angles
        out[f"hip_elev_{s}"] = np.degrees(np.arccos(np.clip(-d[1], -1, 1)))
        out[f"hip_ext_{s}"] = np.degrees(np.arcsin(np.clip(-d[2], -1, 1)))
        out[f"hip_abd_{s}"] = np.degrees(np.arcsin(np.clip(sg * d[0], -1, 1)))
        out[f"hip_flex_{s}"] = np.degrees(np.arctan2(d[2], -d[1]))
        f = g(f"calf_{s}").T @ (g(f"foot_{s}") @ np.array([0, 0, 1.0]))
        out[f"ankle_{s}"] = np.degrees(np.arctan2(-f[1], f[2]))
        d = g(f"lowerarm_{s}").T @ dirn(f"hand_{s}")
        out[f"wrist_{s}"] = np.degrees(np.arccos(np.clip(-d[1], -1, 1)))
        d = g("spine_03").T @ dirn(f"upperarm_{s}")
        out[f"sh_elev_{s}"] = np.degrees(np.arccos(np.clip(-d[1], -1, 1)))
    rel = g("pelvis").T @ g("spine_03")
    out["spine_total"] = np.degrees(np.arccos(np.clip((np.trace(rel) - 1) / 2, -1, 1)))
    rel = g("spine_03").T @ g("head")
    out["neck_total"] = np.degrees(np.arccos(np.clip((np.trace(rel) - 1) / 2, -1, 1)))
    return out


ANGLE_LIMITS = {"knee": (-8, 162), "knee_dev": (0, 12), "elbow": (-12, 150), "hip_flex": (-180, 180),
                "hip_elev": (0, 165), "hip_ext": (-90, 60),
                "hip_abd": (-25, 100), "ankle": (-45, 80), "wrist": (0, 100), "sh_elev": (0, 200),
                "spine_total": (0, 95), "neck_total": (0, 75)}


def run_all(eng, frames, coms, meta, measurements=None, fine_dt=1 / 600):
    body, mass, sk = eng.body, eng.mass, eng.sk
    res = {}
    fps = eng.fps
    ts = np.arange(len(frames)) / fps

    # 1-2. flight: CM parabola and angular momentum
    for ph in eng.phases:
        if ph.kind != "flight":
            continue
        tt = np.arange(ph.t0 + 1e-3, ph.t1 - 1e-3, fine_dt)
        cm, Ls = [], []
        hc = 1e-3
        for t in tt:
            W, P, _ = eng.configure(t)
            st = mass.state(W, P)
            cm.append((mass.m[:, None] * st[0]).sum(0) / mass.M)
            Wa, Pa, _ = eng.configure(t - hc / 2)
            Wb, Pb, _ = eng.configure(t + hc / 2)
            Ls.append(mass.momentum(mass.state(Wa, Pa), mass.state(Wb, Pb), hc, about="com"))
        cm, Ls = np.array(cm), np.array(Ls)
        ana = np.array([eng.flight_com(ph, t) for t in tt])
        dev = np.abs(cm - ana).max()
        acc = (cm[2:] - 2 * cm[1:-1] + cm[:-2]) / fine_dt ** 2
        aerr = np.abs(acc - np.array([0, -G, 0])).max()
        L0 = Ls[0]
        drift = np.abs(Ls[:, 0] - L0[0]).max() / max(abs(L0[0]), 1e-6)
        res[f"flight_{ph.name}_com_parabola_m"] = (dev <= TOL["com_parabola_m"], dev, "max |CM - parabola|")
        res[f"flight_{ph.name}_accel_err"] = (aerr <= TOL["accel_err_ms2"], aerr, "max |a_CM - g|")
        res[f"flight_{ph.name}_L_drift"] = (drift <= TOL["L_drift_rel"], drift,
                                            f"L_x {L0[0]:.2f} kg m2/s; max |L_y|,|L_z| = {np.abs(Ls[:, 1]).max():.2f}, {np.abs(Ls[:, 2]).max():.2f}")
        res[f"flight_{ph.name}_time_s"] = (True, ph.t1 - ph.t0, "flight time")
        res[f"flight_{ph.name}_peak_rise_m"] = (True, cm[:, 1].max() - cm[0, 1], "CM rise above take-off")

    # 3. penetration (skinned mesh)
    floor_pen, bar_pen = 0.0, 0.0
    bar = meta.get("bar_axes", [])
    hand_mask = (body.vert_bone_w[:, [sk.i(n) for n in sk.names if any(k in n for k in ("hand", "index", "middle", "ring", "pinky", "thumb"))]].sum(1) > 0.3)
    floor_y = meta.get("floor_y", 0.0)
    worst_floor = (0, 0)
    for k in range(0, len(frames), 2):
        W, P = frames[k]
        v = sk.skin(W, P)
        pen = floor_y - v[:, 1].min()
        if pen > floor_pen:
            floor_pen, worst_floor = pen, (ts[k], int(np.argmin(v[:, 1])))
        for (y, z, r) in bar:
            dd = np.hypot(v[:, 1] - y, v[:, 2] - z)
            dd = dd[~hand_mask]
            bar_pen = max(bar_pen, r - dd.min())
    res["floor_penetration_m"] = (floor_pen <= TOL["floor_pen_m"], max(floor_pen, 0), f"worst at t={worst_floor[0]:.2f}s")
    if bar:
        res["bar_penetration_m"] = (bar_pen <= TOL["bar_pen_m"], max(bar_pen, 0), "skin inside a bar (hands excluded)")

    # 4. pinned contacts
    worst, wname = 0.0, ""
    for c in eng.contacts:
        if c.target is None:
            continue
        for k, t in enumerate(ts):
            if c.t0 + 1e-6 <= t <= c.t1 - 1e-6:
                W, P = frames[k]
                if c.point.startswith("grip"):
                    p = 0.5 * (body.point("grip_l", W, P) + body.point("grip_r", W, P))
                    e = np.hypot(p[1] - c.target[1], p[2] - c.target[2])
                else:
                    e = np.linalg.norm(body.point(c.point, W, P) - c.target)
                if e > worst:
                    worst, wname = e, f"{c.point} t={t:.2f}"
    for ph in eng.phases:
        if ph.kind == "swing":
            for k, t in enumerate(ts):
                if ph.t0 <= t < ph.t1:
                    W, P = frames[k]
                    for s in ("l", "r"):
                        p = body.point(f"grip_{s}", W, P)
                        e = np.hypot(p[1] - ph.bar[1], p[2] - ph.bar[2])
                        if e > worst:
                            worst, wname = e, f"grip_{s} t={t:.2f}"
    res["contact_slide_m"] = (worst <= TOL["slide_m"], worst, wname)

    # 5. joint limits (from final bone rotations)
    viol = []
    peak = {}
    for k, (W, P) in enumerate(frames):
        a = joint_angles(body, W)
        for nm, val in a.items():
            base = nm[:-2] if nm.endswith(("_l", "_r")) else nm
            lo, hi = ANGLE_LIMITS[base]
            peak[nm] = (min(peak.get(nm, (val, val))[0], val), max(peak.get(nm, (val, val))[1], val))
            if not (lo - 0.5 <= val <= hi + 0.5):
                viol.append((ts[k], nm, round(float(val), 1)))
    res["joint_limits"] = (not viol, len(viol), str(viol[:4]) if viol else "all joints inside gymnast ranges")

    # 6. phase boundaries: CM position / velocity continuity
    for a, b in zip(eng.phases[:-1], eng.phases[1:]):
        T = a.t1
        cl, vl, Ll = eng.measure(T, "left")
        cr, vr, Lr = eng.measure(T, "right")
        dv = np.linalg.norm(vr - vl)
        dx = np.linalg.norm(cr - cl - vl * 2e-7)
        tag = f"{a.kind}->{b.kind}@{T:.3f}"
        impulsive = meta.get("impulsive", {}).get(round(T, 3))
        tol = impulsive if impulsive else TOL["dv_ms"]
        res[f"boundary_{tag}_dv"] = (dv <= tol, dv, f"|dv_CM| (tol {tol:.2f}{' impulsive catch' if impulsive else ''}); dL_x {Lr[0]-Ll[0]:+.2f}")
        res[f"boundary_{tag}_dx"] = (dx <= TOL["dx_m"], dx, "CM position jump")
    # global teleport guard: CM acceleration from rendered frames
    acc = np.linalg.norm((coms[2:] - 2 * coms[1:-1] + coms[:-2]) * fps * fps, axis=1)
    res["max_cm_accel_g"] = (acc.max() / G <= 8.0, acc.max() / G, f"at t={ts[1 + int(np.argmax(acc))]:.2f}s (rendered 60 fps)")

    # 7. ZMP inside the support area during floor contact
    zmp_worst, zw = 0.0, ""
    h = 1 / 240
    for k in range(1, len(ts) - 1):
        t = ts[k]
        ph = eng.phase_at(t)
        if ph.kind != "ground" or meta.get("apparatus") != "floor":
            continue
        act = [c for c in eng.contacts if c.t0 + 0.02 <= t <= c.t1 - 0.02]
        if not act:
            continue
        # finite differences cannot straddle a jump in acceleration (phase change, start of a CM path)
        jumps = [p.t0 for p in eng.phases] + [p["ta"] for p in eng.com_paths] + [p["tb"] for p in eng.com_paths]
        if any(abs(t - j) < 1.5 * h for j in jumps):
            continue
        sts = []
        for dt_ in (-h, 0.0, h):
            W, P, _ = eng.configure(t + dt_)
            sts.append(mass.state(W, P))
        cmk = [(mass.m[:, None] * s[0]).sum(0) / mass.M for s in sts]
        a_ = (cmk[2] - 2 * cmk[1] + cmk[0]) / h ** 2
        dL = (mass.momentum(sts[1], sts[2], h) - mass.momentum(sts[0], sts[1], h)) / h
        c = cmk[1]
        den = a_[1] + G
        if den < 0.25 * G:          # support (almost) unloaded: no centre of pressure to check
            continue
        pz = c[2] - (c[1] * a_[2] + dL[0] / mass.M) / den
        px = c[0] - (c[1] * a_[0] - dL[2] / mass.M) / den
        W, P = frames[k]
        pts = []
        for cc in act:
            side = cc.point[-1]
            if cc.point.startswith(FOOT_POINTS):
                lift = eng.keys.value(t).get(f"lift_{side}", 0.0)
                names = [f"ballc_{side}", f"toe_{side}"] + ([f"heel_{side}"] if lift < 4 else [])
                for nm in names:
                    p = body.point(nm, W, P)
                    pts += [[p[0] - 0.035, p[2]], [p[0] + 0.035, p[2]]]
            elif cc.point.startswith("palm"):
                p = body.point(cc.point, W, P)
                pts += [[p[0] + dx_, p[2] + dz_] for dx_ in (-0.04, 0.04) for dz_ in (-0.05, 0.05)]
        hull = _hull(np.array(pts))
        dout = _dist_outside(hull, np.array([px, pz]))
        if dout > zmp_worst:
            zmp_worst, zw = dout, f"t={t:.2f}s zmp=({px:.3f},{pz:.3f})"
    if meta.get("apparatus") == "floor":
        res["zmp_outside_support_m"] = (zmp_worst <= TOL["zmp_m"], zmp_worst, zw or "inside")

    # 8. measured timings / angles
    if measurements:
        for name, (val, lo, hi) in measurements.items():
            res[f"measured_{name}"] = (lo <= val <= hi, val, f"range [{lo}, {hi}]")
    return res, peak


def load_measurements(key, folder):
    p = Path(folder) / f"{key}.json"
    if not p.exists():
        return None
    return json.loads(p.read_text())


# Extra physical checks beyond the required set: reported loudly as WARN, they do not fail the build
# (ground phases are kinematic, so the centre of pressure is a diagnostic, not yet a constraint).
ADVISORY = ("zmp_outside_support_m", "max_cm_accel_g")


def report(res):
    ok = True
    lines = []
    for k, (passed, val, det) in res.items():
        adv = k in ADVISORY
        if not adv:
            ok &= bool(passed)
        tag = "ok " if passed else ("WARN" if adv else "FAIL")
        lines.append(f"  [{tag}] {k:42s} {val:10.4f}  {det}")
    return ok, "\n".join(lines)
