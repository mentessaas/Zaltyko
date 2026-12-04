"""Timeline engine: ground contact, flight and bar swing phases on the anatomical body.

Root orientation channels (degrees): yaw (heading about world Y), wheel (cartwheel rotation about
the body's antero-posterior axis), salto (somersault about the body's left-right axis, + = forward),
tilt (side tilt of the long axis out of the somersault plane, the lever of a twist) and twist (about
the body's long axis). Root rotation = Ry(yaw) Rz(wheel) Rx(salto) Rz(tilt) Ry(twist).

Phase kinds
  ground : body posed from keyframes; a named body point is pinned to a world point (primary);
           other contacts are reached with two-bone IK (with a short reach-in blend before touch).
  flight : centre of mass on a parabola under g; the salto angle follows conservation of the
           angular momentum about the CM: L = a(shape, shape rates, twist) + b(shape) * salto_rate,
           solved every step from the finite-difference momentum of all segments.
  swing  : grip point pinned on a bar axis (world X); salto angle from dL/dt = gravity torque
           (+ an optional muscular torque profile) about the bar, L computed as in flight.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

from anatomy import PARAMS, SIDES, limb_ik
from mathutil import rx, ry, rz, frame, slerp_mat
from mass import G

D = np.pi / 180.0


def root_rot(v):
    return (ry(v.get("yaw", 0) * D) @ rz(v.get("wheel", 0) * D) @ rx(v.get("salto", 0) * D)
            @ rz(v.get("tilt", 0) * D) @ ry(v.get("twist", 0) * D))


def smooth(u):
    u = min(max(u, 0.0), 1.0)
    return u * u * u * (u * (6 * u - 15) + 10)


FOOT_POINTS = ("ballc", "heel", "toe")


def com_path_at(p, t, rate=False):
    """Cubic Hermite CM path between (ca, va) at ta and (cb, vb) at tb."""
    h = p["tb"] - p["ta"]
    s = min(max((t - p["ta"]) / h, 0.0), 1.0)
    s2, s3 = s * s, s * s * s
    if rate:
        return ((6 * s2 - 6 * s) * p["ca"] + (3 * s2 - 4 * s + 1) * h * p["va"] + (-6 * s2 + 6 * s) * p["cb"]
                + (3 * s2 - 2 * s) * h * p["vb"]) / h
    return ((2 * s3 - 3 * s2 + 1) * p["ca"] + (s3 - 2 * s2 + s) * h * p["va"] + (-2 * s3 + 3 * s2) * p["cb"]
            + (s3 - s2) * h * p["vb"])


@dataclass
class Contact:
    point: str                     # body point name (ballc_l, heel_l, palm_l ...)
    t0: float
    t1: float
    target: np.ndarray | None = None   # world point; None = captured (set by the element builder)
    heading: float | None = None   # hands: finger direction yaw (deg); feet: foot yaw (None = follow leg)
    blend: float = 0.12            # reach-in time before t0
    blend_out: float = 0.0         # orientation release time after t1
    primary: tuple = ()            # ((ta, tb), ...) intervals where this contact pins the body
    pole: tuple | None = None      # IK bend direction (world) override
    orient: bool = True            # hands: put the palm flat on the floor


@dataclass
class Grab:
    """Body-relative hand target, e.g. hands on the shins in a tuck."""
    side: str
    t0: float
    t1: float
    seg: str                       # bone the hand holds (calf_l ...)
    along: float                   # metres from the bone head along the bone
    out: tuple = (0.0, 0.0, 0.06)  # offset in the segment's anatomical frame
    blend: float = 0.10
    pole: tuple = (0.0, -0.3, -1.0)  # elbow direction in the root frame (per side x is mirrored)


@dataclass
class Phase:
    kind: str                      # ground | flight | swing
    t0: float
    t1: float
    name: str = ""
    bar: np.ndarray | None = None  # swing: point on the bar axis (axis = world X)
    torque: object = None          # swing: callable t -> extra torque about +X (N m)
    salto0: float | None = None    # integrated phases: initial salto (deg)
    L0: float | None = None        # initial angular momentum about X
    v0: np.ndarray | None = None   # flight: CM velocity at t0
    c0: np.ndarray | None = None   # flight: CM position at t_ref (default t0)
    t_ref: float | None = None     # flight anchored at its end (lead-in): integrate backwards from here
    track: dict = field(default_factory=dict)


class Engine:
    def __init__(self, body, mass, keys, phases, contacts, grabs=(), fps=60):
        self.body, self.mass, self.keys = body, mass, keys
        self.phases, self.contacts, self.grabs, self.fps = phases, contacts, list(grabs), fps
        self.sk = body.sk
        self.com_paths = []

    # ---------------------------------------------------------------- helpers
    def phase_at(self, t):
        for ph in self.phases:
            if ph.t0 - 1e-9 <= t < ph.t1 - 1e-9:
                return ph
        return self.phases[-1]

    def pose_at(self, t, salto=None):
        v = self.keys.value(t)
        if salto is not None:
            v = dict(v, salto=salto)
        pose = {k: v.get(k, 0.0) for k in PARAMS}
        return pose, root_rot(v), v

    def _hand_flat(self, side, heading_deg):
        palm = self.body.palm_local[side]
        Fl = frame(np.array([0, 1.0, 0]), palm)
        fd = np.array([np.sin(heading_deg * D), 0.0, np.cos(heading_deg * D)])
        Ft = frame(fd, np.array([0, -1.0, 0]))
        return Ft @ Fl.T

    def _foot(self, W, side, lift, heading=None):
        sk, body = self.sk, self.body
        kf, kb = sk.i(f"foot_{side}"), sk.i(f"ball_{side}")
        Gf = W[kf] @ body.zero_r[kf].T
        fwd = Gf @ np.array([0, 0, 1.0])
        yaw = np.arctan2(fwd[0], fwd[2]) if heading is None else heading * D
        return {f"foot_{side}": ry(yaw) @ rx(lift * D) @ body.zero_r[kf], f"ball_{side}": ry(yaw) @ body.zero_r[kb]}

    def _bar_hand(self, W, side):
        """Hand wrapped round a bar along world X; it rolls round the bar following the forearm."""
        sk, body = self.sk, self.body
        k, kf = sk.i(f"hand_{side}"), sk.i(f"lowerarm_{side}")
        fa = W[kf][:, 1]
        d = fa - np.array([1.0, 0, 0]) * fa[0]
        d /= np.linalg.norm(d)
        Fl = frame(np.array([0, 1.0, 0]), body.palm_local[side])
        n = np.cross(d, np.array([1.0, 0, 0]))
        n /= np.linalg.norm(n)
        cands = [frame(d, n) @ Fl.T, frame(d, -n) @ Fl.T]
        # keep the palm facing the same way as the anatomical hand (overgrip from the arm rotation)
        return max(cands, key=lambda R: np.trace(W[k].T @ R))

    def _weight(self, c, t):
        if t < c.t0:
            return smooth((t - (c.t0 - c.blend)) / c.blend) if c.blend > 0 else 0.0
        if t > c.t1:
            return 1.0 - smooth((t - c.t1) / c.blend_out) if c.blend_out > 0 else 0.0
        return 1.0

    def active(self, t):
        return [c for c in self.contacts if c.target is not None and c.t0 - c.blend - 1e-9 <= t <= c.t1 + c.blend_out + 1e-9]

    # ---------------------------------------------------------------- body shape (root at origin)
    def shape(self, t, salto=None, ph=None, fingers=True):
        """World rotations/positions with the pelvis at the origin, including every orientation-only
        override (feet/hands in contact, bar grip, grabs). Used for rendering and for momentum."""
        ph = ph or self.phase_at(t)
        pose, R, v = self.pose_at(t, salto)
        body = self.body
        W, P = body.world(pose, R, np.zeros(3), fingers=fingers)
        override = {}
        bar = ph.kind == "swing" or any(c.point.startswith("grip") and t >= c.t0 - c.blend * 0.5 for c in self.active(t))
        if bar:
            for s in SIDES:
                override[f"hand_{s}"] = self._bar_hand(W, s)
        for c in self.active(t):
            side = c.point[-1]
            w = self._weight(c, t)
            if c.point.startswith(FOOT_POINTS):
                o = self._foot(W, side, v.get(f"lift_{side}", 0.0), c.heading)
            elif c.point.startswith("palm") and c.orient:
                o = {f"hand_{side}": self._hand_flat(side, c.heading or 0.0)}
            else:
                o = {}
            for b, Rb in o.items():
                override[b] = slerp_mat(W[self.sk.i(b)], Rb, w) if w < 1 else Rb
        if override:
            W, P = body.world(pose, R, np.zeros(3), override, fingers=fingers)
        for g in self.grabs:
            if not (g.t0 - g.blend <= t <= g.t1 + g.blend):
                continue
            w = smooth((t - (g.t0 - g.blend)) / g.blend) if t < g.t0 else (1 - smooth((t - g.t1) / g.blend) if t > g.t1 else 1.0)
            if w <= 0:
                continue
            k = self.sk.i(g.seg)
            Gs = W[k] @ body.zero_r[k].T
            palm_t = P[k] + W[k][:, 1] * g.along + Gs @ np.array(g.out)
            kh = self.sk.i(f"hand_{g.side}")
            off = body.point(f"palm_{g.side}", W, P) - P[kh]
            sg = 1 if g.side == "l" else -1
            pole = R @ np.array([sg * g.pole[0], g.pole[1], g.pole[2]])
            ik, _ = limb_ik(body, W, P, g.side, "arm", palm_t - off, pole)
            for b, Rb in ik.items():
                override[b] = slerp_mat(W[self.sk.i(b)], Rb, w) if w < 1 else Rb
            W, P = body.world(pose, R, np.zeros(3), override, fingers=fingers)
        return W, P, pose, R, v, override

    # ---------------------------------------------------------------- full configuration
    def configure(self, t, salto=None):
        ph = self.phase_at(t)
        if ph.kind in ("flight", "swing") and salto is None:
            salto = self.salto_track(ph, t)
        W, P, pose, R, v, override = self.shape(t, salto, ph)
        body = self.body
        info = {"phase": ph, "v": v, "pose": pose, "R": R}
        if ph.kind == "flight":
            P = P + (self.flight_com(ph, t) - self.mass.com(W, P))
            return W, P, info
        if ph.kind == "swing":
            g = 0.5 * (body.point("grip_l", W, P) + body.point("grip_r", W, P))
            return W, P + (ph.bar - g), info
        act = self.active(t)
        prim = [c for c in act if any(a - 1e-9 <= t <= b + 1e-9 for a, b in c.primary)]
        if prim:
            c = prim[0]
            if c.point.startswith("grip"):
                g = 0.5 * (body.point("grip_l", W, P) + body.point("grip_r", W, P))
                tg = np.mean([gc.target for gc in act if gc.point.startswith("grip")], axis=0)
                P = P + (tg - g)
            else:
                P = P + (np.asarray(c.target) - body.point(c.point, W, P))
        grip_prim = any(c.point.startswith("grip") for c in prim)
        # every limb in contact is solved by IK (the primary one too, so the limb geometry does not
        # switch between channel-driven and IK-driven when the primary contact changes)
        ik_set = [c for c in act if not (grip_prim and c.point.startswith("grip"))]
        W, P = self._ik(W, P, pose, R, override, ik_set, t)
        if prim and not grip_prim:
            c = prim[0]
            P = P + (np.asarray(c.target) - body.point(c.point, W, P))
            W, P = self._ik(W, P, pose, R, override, [c for c in ik_set if c not in prim], t)
        path = next((p for p in self.com_paths if p["ta"] - 1e-9 <= t <= p["tb"] + 1e-9), None)
        if path is None and "com_y" in self.keys.channels:
            path = "keys"
        if path is not None:
            # CM-driven contact phase: the pelvis is placed so the CM follows the prescribed path
            # and every limb in contact is re-solved by IK (a few fixed-point passes).
            target = (np.array([v.get("com_x", 0.0), v["com_y"], v["com_z"]]) if path == "keys"
                      else com_path_at(path, t))
            for _ in range(5):
                c = self.mass.com(W, P)
                P = P + (target - c)
                W, P = self._ik(W, P, pose, R, override, act, t)
        return W, P, info

    def _ik(self, W, P, pose, R, override, contacts, t):
        body = self.body
        for c in contacts:
            w = self._weight(c, t)          # reach-in before t0, release over blend_out after t1
            if w <= 0:
                continue
            side = c.point[-1]
            kind = "leg" if c.point.startswith(FOOT_POINTS) else "arm"
            ke = self.sk.i(f"foot_{side}" if kind == "leg" else f"hand_{side}")
            off = body.point(c.point, W, P) - P[ke]
            joint_target = np.asarray(c.target) - off
            if w < 1:   # reach-in: the end point travels towards the mark, the limb stays a valid chain
                joint_target = P[ke] + w * (joint_target - P[ke])
            if c.pole is not None:
                pole = np.array(c.pole, float)
            else:
                pole = R @ np.array([0, 0, 1.0]) if kind == "leg" else R @ np.array([0, 0, -1.0])
            ik, _ = limb_ik(body, W, P, side, kind, joint_target, pole)
            override.update(ik)
            W, P = body.world(pose, R, P[self.sk.i("pelvis")].copy(), override)
        return W, P

    # ---------------------------------------------------------------- integrated phases
    def salto_track(self, ph, t):
        """Cubic Hermite through the integration nodes using the ODE rate at each node."""
        ts, ys, ws = ph.track["t"], ph.track["salto"], ph.track["w"]
        if t <= ts[0]:
            return float(ys[0])
        if t >= ts[-1]:
            return float(ys[-1])
        k = min(int(np.searchsorted(ts, t, side="right") - 1), len(ts) - 2)
        h = ts[k + 1] - ts[k]
        s = (t - ts[k]) / h
        s2, s3 = s * s, s * s * s
        return float((2 * s3 - 3 * s2 + 1) * ys[k] + (s3 - 2 * s2 + s) * h * ws[k] + (-2 * s3 + 3 * s2) * ys[k + 1]
                     + (s3 - s2) * h * ws[k + 1])

    def flight_com(self, ph, t):
        s = t - (ph.t0 if ph.t_ref is None else ph.t_ref)
        return ph.c0 + ph.v0 * s + np.array([0, -0.5 * G * s * s, 0])

    def _raw(self, t, salto, ph):
        W, P, *_ = self.shape(t, salto, ph, fingers=False)
        if ph.kind == "swing":
            g = 0.5 * (self.body.point("grip_l", W, P) + self.body.point("grip_r", W, P))
            P = P - g
        return self.mass.state(W, P)

    def momentum_x(self, ph, t, salto, rate, h=1e-3):
        """Angular momentum at t (central difference) when the salto angle moves at `rate`."""
        s0 = self._raw(t - h / 2, salto - rate * h / 2, ph)
        s1 = self._raw(t + h / 2, salto + rate * h / 2, ph)
        about = "com" if ph.kind == "flight" else "point"
        return self.mass.momentum(s0, s1, h, about=about, point=np.zeros(3)), s0

    def salto_rate(self, ph, t, salto, L, h=1e-3):
        """Salto rate that gives momentum L at t (central differences, linear in the rate)."""
        about = "com" if ph.kind == "flight" else "point"
        s_m, s_p = self._raw(t - h / 2, salto, ph), self._raw(t + h / 2, salto, ph)
        a = self.mass.momentum(s_m, s_p, h, about=about, point=np.zeros(3))[0]
        b = self.mass.momentum(self._raw(t - h / 2, salto - 50.0 * h, ph), self._raw(t + h / 2, salto + 50.0 * h, ph), h,
                               about=about, point=np.zeros(3))[0]
        s0 = self._raw(t, salto, ph) if ph.kind == "swing" else s_m
        return (L - a) * 100.0 / (b - a), s0

    def torque(self, ph, t, s0):
        m = self.mass.m
        cz = (m * s0[0][:, 2]).sum() / self.mass.M
        tau = self.mass.M * G * cz        # gravity about the bar (bar at the raw origin)
        if ph.torque is not None:
            tau += ph.torque(t)
        return tau

    def integrate(self, ph, t_end=None, dt=1 / 240, stop=None):
        """RK4 on (salto, L). stop(t, salto) -> True ends the phase (event time refined linearly)."""
        back = ph.t_ref is not None and abs(ph.t_ref - ph.t1) < 1e-9
        t = ph.t1 if back else ph.t0
        t_end = (ph.t0 if back else ph.t1) if t_end is None else t_end
        phi, L = ph.salto0, ph.L0
        ts, ps, Ls, prev = [t], [phi], [L], None
        ws = []
        swing = ph.kind == "swing"
        while (t > t_end + 1e-9) if back else (t < t_end - 1e-9):
            h = -min(dt, t - t_end) if back else min(dt, t_end - t)

            def f(tt, p, l):
                w, st = self.salto_rate(ph, tt, p, l)
                return w, (self.torque(ph, tt, st) if swing else 0.0)
            k1 = f(t, phi, L)
            ws.append(k1[0])
            k2 = f(t + h / 2, phi + k1[0] * h / 2, L + k1[1] * h / 2)
            k3 = f(t + h / 2, phi + k2[0] * h / 2, L + k2[1] * h / 2)
            k4 = f(t + h, phi + k3[0] * h, L + k3[1] * h)
            phi += h / 6 * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0])
            L += h / 6 * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])
            t += h
            ts.append(t)
            ps.append(phi)
            Ls.append(L)
            if stop is not None:
                val = stop(t, phi)
                if val <= 0:
                    a = prev if prev is not None else val
                    u = a / (a - val) if a != val else 1.0
                    te = ts[-2] + u * (ts[-1] - ts[-2])
                    pe = ps[-2] + u * (ps[-1] - ps[-2])
                    Le = Ls[-2] + u * (Ls[-1] - Ls[-2])
                    ts[-1], ps[-1], Ls[-1] = te, pe, Le
                    break
                prev = val
        ws = ws[:len(ts) - 1] + [self.salto_rate(ph, ts[-1], ps[-1], Ls[-1])[0]]
        if back:
            ts, ps, Ls, ws = ts[::-1], ps[::-1], Ls[::-1], ws[::-1]
        ph.track = {"t": np.array(ts), "salto": np.array(ps), "L": np.array(Ls), "w": np.array(ws)}
        return ph.track

    # ---------------------------------------------------------------- measurements
    def measure(self, t, side, h=1 / 600):
        """CM position/velocity and L about the CM of the rendered motion just before (left) or
        just after (right) t."""
        e = 1e-7
        a, b = (t - h - e, t - e) if side == "left" else (t + e, t + h + e)
        Wa, Pa, _ = self.configure(a)
        Wb, Pb, _ = self.configure(b)
        sa, sb = self.mass.state(Wa, Pa), self.mass.state(Wb, Pb)
        m = self.mass.m[:, None]
        ca, cb = (m * sa[0]).sum(0) / self.mass.M, (m * sb[0]).sum(0) / self.mass.M
        L = self.mass.momentum(sa, sb, h, about="com")
        return (cb if side == "left" else ca), (cb - ca) / h, L

    def fit_tangents(self, t, chans, side, target, scales=None, delta=50.0, natural=2.0, which=(0, 1, 2)):
        """Choose the key tangents at t (incoming side 'in' = motion before t, measured from the left;
        'out' = after t, from the right) so the CM velocity (y, z) and L_x of the contact motion equal
        `target` = (vy, vz, Lx). A channel name without side (knee) moves knee_l and knee_r together.
        Minimises sum((change / scale)^2): scales are the plausible rates (deg/s) of each channel."""
        msr = "left" if side == "in" else "right"
        tan = self.keys.tan_in if side == "in" else self.keys.tan_out
        groups = [[c] if c in self.keys.channels else [f"{c}_l", f"{c}_r"] for c in chans]
        kk = {c: self.keys.key_index(c, t) for g in groups for c in g}
        if natural:
            for g in groups:
                for c in g:
                    self.keys.natural(c, t, side, natural)

        which = list(which)

        def meas():
            _, v, L = self.measure(t, msr)
            return np.array([v[1], v[2], L[0]])[which]
        sc = np.ones(len(groups)) * 300.0 if scales is None else np.asarray(scales, float)
        Winv = np.diag(sc ** 2)
        for _ in range(3):                       # Newton steps (the map is nearly linear)
            base = meas()
            rhs = np.asarray(target, float)[which] - base
            if np.abs(rhs).max() < 0.003:
                break
            A = np.zeros((len(which), len(groups)))
            for j, g in enumerate(groups):
                for c in g:
                    tan[c][kk[c]] += delta
                A[:, j] = (meas() - base) / delta
                for c in g:
                    tan[c][kk[c]] -= delta
            x = Winv @ A.T @ np.linalg.solve(A @ Winv @ A.T, rhs)
            self.last_fit = (A, base, rhs, x)
            for j, g in enumerate(groups):
                for c in g:
                    tan[c][kk[c]] += x[j]
        base = meas()
        return {"/".join(g): float(tan[g[0]][kk[g[0]]]) for g in groups}, base

    def render(self):
        T = self.phases[-1].t1
        n = int(np.floor(T * self.fps + 1e-6)) + 1
        frames, coms = [], []
        for k in range(n):
            t = k / self.fps
            W, P, _ = self.configure(min(t, T - 1e-6))
            frames.append((W, P))
            coms.append(self.mass.com(W, P))
        return frames, np.array(coms)
