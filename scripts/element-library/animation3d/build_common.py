"""Shared building blocks for elements: static balance of keys, the take-off -> flight -> landing
pipeline with momentum/velocity matching."""
from __future__ import annotations

import numpy as np

from engine import Engine, Phase, Contact, root_rot
from spline import Keys
from anatomy import PARAMS

D = np.pi / 180.0


def secant(f, x0, x1, tol=1e-4, it=30):
    f0, f1 = f(x0), f(x1)
    for _ in range(it):
        if abs(f1) < tol or f1 == f0:
            return x1
        x0, x1, f0 = x1, x1 - f1 * (x1 - x0) / (f1 - f0), f1
        f1 = f(x1)
    return x1


def match_leg_rates(body, eng, T, h=1 / 600, cap=1200.0):
    """During a push the legs are solved by IK; in the air they follow their channels. Give the
    channels, at take-off, the joint angles and rates the IK legs had (no jump in leg pose, speed or
    momentum). Rates are capped (deg/s): near a straight knee the IK speed is singular."""
    from validate import joint_angles
    Wa, _, _ = eng.configure(T - h - 1e-7)
    Wb, _, _ = eng.configure(T - 1e-7)
    a, b = joint_angles(body, Wa), joint_angles(body, Wb)
    out = {}
    for s in ("l", "r"):
        for ch in ("knee", "hip_flex"):
            c = f"{ch}_{s}"
            if eng.keys.has_key(c, T):
                rate = float(np.clip((b[c] - a[c]) / h, -cap, cap))
                k = eng.keys.key_index(c, T)
                eng.keys.v[c][k] = b[c]
                eng.keys.tan_out[c][k] = rate
                out[c] = (round(float(b[c]), 1), round(float(rate)))
    return out


def bracket_root(f, xs, tol=1e-3, it=40):
    """Find a sign change of f on the grid xs, then regula falsi (Illinois) inside it."""
    prev_x, prev_f = None, None
    for x in xs:
        fx = f(x)
        if prev_f is not None and np.sign(fx) != np.sign(prev_f):
            a, fa, b, fb = prev_x, prev_f, x, fx
            side = 0
            for _ in range(it):
                c = b - fb * (b - a) / (fb - fa)
                fc = f(c)
                if abs(fc) < tol:
                    return c
                if np.sign(fc) == np.sign(fb):
                    b, fb = c, fc
                    if side == -1:
                        fa /= 2
                    side = -1
                else:
                    a, fa = c, fc
                    if side == 1:
                        fb /= 2
                    side = 1
            return c
        prev_x, prev_f = x, fx
    raise RuntimeError(f"no root on grid {xs[0]}..{xs[-1]} (last f={prev_f})")


def static_engine(body, mass, values, contacts):
    keys = Keys([(0.0, values)])
    cs = [Contact(c.point, -1.0, 1.0, target=c.target, heading=c.heading, blend=0.0, primary=((-1, 1),) if c.primary else (),
                  pole=c.pole, orient=c.orient) for c in contacts]
    return Engine(body, mass, keys, [Phase("ground", -1.0, 1.0)], cs)


def balance_salto(body, mass, values, contacts, offset, chan="salto", axis=2):
    """Solve the root `chan` so that the CM lies `offset` from the primary contact (along `axis`)."""
    prim = [c for c in contacts if c.primary][0]

    def f(s):
        eng = static_engine(body, mass, dict(values, **{chan: s}), contacts)
        W, P, _ = eng.configure(0.0)
        return mass.com(W, P)[axis] - (np.asarray(prim.target)[axis] + offset)
    return secant(f, values.get(chan, 0.0), values.get(chan, 0.0) + 2.0, tol=1e-4)


def feet_targets(body, mass, z=0.0):
    """Ball-of-foot contact points in the zero pose, standing at z."""
    from anatomy import zero_pose
    W, P = body.world(zero_pose(), np.eye(3), body.pelvis_rest)
    out = {}
    for s in ("l", "r"):
        p = body.point(f"ballc_{s}", W, P)
        out[s] = np.array([p[0], 0.0, z + p[2] - body.point("ballc_l", W, P)[2]])
    heel = body.point("heel_l", W, P)
    ankle = P[body.sk.i("foot_l")]
    out["heel_dz"] = heel[2] - body.point("ballc_l", W, P)[2]
    out["ankle_dz"] = ankle[2] - body.point("ballc_l", W, P)[2]
    return out


class FlightElement:
    """[lead-in flight ->] ground (take-off) -> flight -> ground (landing), with matched CM velocity
    and angular momentum at every boundary.

    make_keys(T_to, T_land, salto_land) -> list of (t, dict); balance(T_to, T_land) -> {t: (offset, contacts)}.
    Push-off and landing absorption are CM-driven (see Engine.com_paths): the CM follows a cubic
    path from rest (bottom of the dip) to the take-off velocity, and from the touchdown velocity to
    rest; the legs follow by IK. The salto tangents are fitted so the momentum matches the flight.
    lead = dict(t_td, v_td, L_td): the clip starts in the air (e.g. the end of a back handspring);
    the touchdown state is given and the lead-in flight is integrated backwards from it.
    """

    def __init__(self, body, mass, *, make_keys, base, T_to, takeoff_contacts, land_points, v_target,
                 salto_land_target, fit_in, fit_out, end, fit_in_scales=None, fit_out_scales=None, grabs_fn=None,
                 lead=None, balance=None, land_blend=0.10, flight_dt=1 / 240, L_grid=None, push_start=None,
                 absorb=0.20, post_flight=None, natural_in=("lift",)):
        self.body, self.mass = body, mass
        self.make_keys, self.base, self.T_to = make_keys, base, T_to
        self.takeoff_contacts = takeoff_contacts
        self.land_points = land_points
        self.v_target = v_target
        self.salto_land_target = salto_land_target
        self.fit_in, self.fit_out, self.end = fit_in, fit_out, end
        self.fit_in_scales, self.fit_out_scales = fit_in_scales, fit_out_scales
        self.grabs_fn = grabs_fn or (lambda T_to, T_land: [])
        self.balance = balance or (lambda T_to, T_land: {})
        self.land_blend = land_blend
        self.flight_dt = flight_dt
        self.push_start, self.absorb = push_start, absorb
        self.lead = lead
        self.post_flight = post_flight
        self.natural_in = natural_in
        self.L_grid = np.linspace(-4, -60, 15) if L_grid is None else L_grid
        self.log = []
        self._dt = flight_dt

    def _engine(self, T_land, salto_land, land_targets):
        keys = Keys(self.make_keys(self.T_to, T_land, salto_land), base=self.base)
        bal = self.balance(self.T_to, T_land)
        if bal:
            for t, (zt, cts) in bal.items():
                keys.set_value("salto", t, balance_salto(self.body, self.mass, keys.value(t), cts, zt))
            keys.retangent()
        T_end = T_land + self.end
        phases = []
        t_ground = 0.0
        if self.lead:
            t_ground = self.lead["t_td"]
            phases.append(Phase("flight", 0.0, t_ground, "lead", t_ref=t_ground))
        phases += [Phase("ground", t_ground, self.T_to, "takeoff"), Phase("flight", self.T_to, T_land, "flight"),
                   Phase("ground", T_land, T_end, "landing")]
        contacts = list(self.takeoff_contacts(self.T_to))
        for k, p in enumerate(self.land_points):
            tg = land_targets.get(p) if land_targets else None
            contacts.append(Contact(p, T_land, T_end, target=tg if tg is not None else np.zeros(3),
                                    blend=self.land_blend, primary=((T_land, T_end),) if k == 0 else ()))
        eng = Engine(self.body, self.mass, keys, phases, contacts, self.grabs_fn(self.T_to, T_land))
        if self.lead:
            self._lead(eng)
        return eng

    def _ph(self, eng, name):
        return next(p for p in eng.phases if p.name == name)

    def _lead(self, eng):
        """Lead-in flight integrated backwards from the touchdown state; the salto tangent at
        touchdown is fitted to that momentum."""
        t_td = self.lead["t_td"]
        W, P, _ = eng.configure(t_td + 1e-6)
        c_td = self.mass.com(W, P)
        if isinstance(self.lead["v_td"], str):
            # 'auto': touchdown velocity such that the CM path of the rebound has a constant
            # acceleration (smooth, stiff-legged rebound) between the two key poses
            Wb, Pb, _ = eng.configure(self.T_to - 1e-7)
            cb = self.mass.com(Wb, Pb)
            v0 = np.array([0.0, self.v_target[0], self.v_target[1]])
            self.v_td = 2 * (cb - c_td) / (self.T_to - t_td) - v0
            self.v_td[0] = 0.0
        else:
            self.v_td = np.asarray(self.lead["v_td"], float)
        ph = self._ph(eng, "lead")
        ph.c0, ph.v0 = c_td, self.v_td
        ph.L0, ph.salto0 = self.lead["L_td"], eng.keys.value(t_td)["salto"]
        eng.integrate(ph, dt=self.flight_dt)
        self.c_td = c_td

    def _fit_touchdown(self, eng):
        if not self.lead:
            return
        eng.fit_tangents(self.lead["t_td"], ["salto"], "out", (0, 0, self.lead["L_td"]), [200], natural=None, which=(2,))

    def _flight(self, eng, c0, v0, L0, salto0, dt=None):
        ph = self._ph(eng, "flight")
        ph.c0, ph.v0, ph.L0, ph.salto0 = c0, v0, L0, salto0
        T_to = self.T_to

        def height(t, phi):
            if t < T_to + 0.15:
                return 1.0
            W, P, *_ = eng.shape(t, phi, ph, fingers=False)
            shift = eng.flight_com(ph, t) - self.mass.com(W, P)
            return min(self.body.point(p, W, P)[1] + shift[1] for p in self.land_points)
        tr = eng.integrate(ph, t_end=T_to + 3.0, dt=dt or self._dt, stop=height)
        return tr["t"][-1], tr["salto"][-1]

    def _fit_takeoff(self, eng, v0, L):
        self._takeoff_path(eng, v0)
        k0 = self.lead["t_td"] if self.lead else self.push_start
        if not self.lead:
            kk = eng.keys.key_index("salto", k0)
            eng.keys.tan_out["salto"][kk] = eng.keys.tan_in["salto"][kk] = 0.0
        for g in self.natural_in:      # e.g. the heel rise accelerates through toe-off
            for c in ([g] if g in eng.keys.channels else [f"{g}_l", f"{g}_r"]):
                if eng.keys.has_key(c, self.T_to):
                    eng.keys.natural(c, self.T_to, "in", 2.0)
        for _ in range(2 if self.lead else 1):
            rates, _ = eng.fit_tangents(self.T_to, self.fit_in, "in", (v0[1], v0[2], L), self.fit_in_scales,
                                        natural=2.0, which=(2,))
            self._fit_touchdown(eng)
        return rates

    def build(self, iters=5):
        T_land = self.T_to + 0.7
        salto_land = self.salto_land_target
        land_targets = None
        L_guess = None
        v0 = np.array([0.0, self.v_target[0], self.v_target[1]])
        for it in range(iters):
            self._dt = self.flight_dt * (2 if it < 2 else 1)
            eng = self._engine(T_land, salto_land, land_targets)
            self._takeoff_path(eng, v0)
            c0, _, _ = eng.measure(self.T_to, "left")
            salto0 = eng.keys.value(self.T_to)["salto"]

            def miss(L):
                _, s = self._flight(eng, c0, v0, L, salto0)
                return s - self.salto_land_target
            grid = self.L_grid if L_guess is None else np.linspace(L_guess * 0.85, L_guess * 1.15, 4)
            try:
                L_star = bracket_root(miss, grid, tol=0.05)
            except RuntimeError:
                L_star = bracket_root(miss, self.L_grid, tol=0.05)
            L_guess = L_star
            rates = self._fit_takeoff(eng, v0, L_star)
            c0, v_act, L_act = eng.measure(self.T_to, "left")
            T_new, s_new = self._flight(eng, c0, v_act, L_act[0], salto0)
            self.log.append(dict(it=it, T_land=T_new, salto_land=s_new, L=L_act[0], v=v_act, rates=rates))
            changed = abs(T_new - T_land) > 2e-4 or abs(s_new - salto_land) > 0.05
            T_land, salto_land = T_new, s_new
            land_targets = self._touchdown(eng, T_land, s_new)
            if not changed and it >= 2:
                break
        # final engine: flight integrated exactly to the landing key time
        eng = self._engine(T_land, salto_land, land_targets)
        self.rates_in = self._fit_takeoff(eng, v0, L_guess)
        for g in self.fit_in:          # limbs keep moving through take-off (follow-through), no rate jump
            for c in ([g] if g in eng.keys.channels else [f"{g}_l", f"{g}_r"]):
                if c != "salto":
                    k = eng.keys.key_index(c, self.T_to)
                    eng.keys.tan_out[c][k] = eng.keys.tan_in[c][k]
        self._match_leg_rates(eng)
        c0, v_act, L_act = eng.measure(self.T_to, "left")
        ph = self._ph(eng, "flight")
        ph.c0, ph.v0, ph.L0, ph.salto0 = c0, v_act, L_act[0], eng.keys.value(self.T_to)["salto"]
        eng.integrate(ph, t_end=T_land, dt=self.flight_dt / 2)    # finer nodes for rendering
        phi_end = ph.track["salto"][-1]
        eng.keys.set_value("salto", T_land, phi_end)
        land = self._touchdown(eng, T_land, phi_end)
        self.touchdown_error = max(abs(p[1]) for p in land.values())
        for c in eng.contacts:
            if c.point in land and abs(c.t0 - T_land) < 1e-9:
                c.target = land[c.point] * np.array([1, 0, 1])
        # landing: CM from the touchdown velocity to rest; salto tangent matches the momentum
        c1, v1, L1 = eng.measure(T_land, "left")
        tb = T_land + self.absorb
        Wb, Pb, _ = eng.configure(tb)
        eng.com_paths.append(dict(tag="landing", ta=T_land, tb=tb, ca=c1 + v1 * 1e-7, va=v1,
                                  cb=self.mass.com(Wb, Pb), vb=np.zeros(3)))
        self.rates_out, _ = eng.fit_tangents(T_land, self.fit_out, "out", (v1[1], v1[2], L1[0]), self.fit_out_scales,
                                             natural=None, which=(2,))
        self.T_land, self.engine = T_land, eng
        return eng

    def _match_leg_rates(self, eng):
        self.leg_rates = match_leg_rates(self.body, eng, self.T_to)

    def _takeoff_path(self, eng, v0):
        """Push-off: the CM goes from rest at the bottom of the dip (or from the touchdown state of a
        rebound) to the take-off velocity along a cubic path; the legs follow by IK."""
        eng.com_paths = [p for p in eng.com_paths if p.get("tag") != "takeoff"]
        if self.lead:
            ta, ca, va = self.lead["t_td"], self.c_td, self.v_td
        else:
            ta = self.push_start
            Wa, Pa, _ = eng.configure(ta)
            ca, va = self.mass.com(Wa, Pa), np.zeros(3)
        Wb, Pb, _ = eng.configure(self.T_to - 1e-7)
        eng.com_paths.append(dict(tag="takeoff", ta=ta, tb=self.T_to, ca=ca, va=va,
                                  cb=self.mass.com(Wb, Pb), vb=np.asarray(v0, float)))

    def _touchdown(self, eng, T, phi):
        ph = self._ph(eng, "flight")
        W, P, *_ = eng.shape(T, phi, ph)
        shift = eng.flight_com(ph, T) - self.mass.com(W, P)
        return {p: self.body.point(p, W, P) + shift for p in self.land_points}


def contact_element(body, mass, keys_list, base, contacts, T_end, line_x=0.0, balance=None):
    """Ground-only element (e.g. a cartwheel): keyframed body, contacts pinned. A contact without a
    target is captured where the free limb arrives at its touch time, projected onto the floor and
    onto the line of the element (x = line_x); the reach-in blend then puts it exactly there."""
    keys = Keys(keys_list, base=base)
    if balance:
        for t, (off, cts) in balance.items():
            keys.set_value("salto", t, balance_salto(body, mass, keys.value(t), cts, off))
        keys.retangent()
    eng = Engine(body, mass, keys, [Phase("ground", 0.0, T_end, "ground")], contacts)
    for c in sorted(contacts, key=lambda c: c.t0):
        if c.target is None:
            W, P, _ = eng.configure(c.t0)
            p = body.point(c.point, W, P)
            c.free = p.copy()
            c.target = np.array([line_x, 0.0, p[2]])
    return eng


class SwingElement:
    """Ground (hands reach the bar, push) -> swing about the bar (prescribed shape, salto from the
    angular momentum about the bar: dL/dt = gravity torque [+ muscular torque]) -> support (keyed,
    hands pinned). Velocity and salto rate are continuous at both boundaries."""

    def __init__(self, body, mass, *, keys_list, base, bar, T_to, T_s, end, contacts, push_start, v_speed,
                 torque=None, balance=None, dt=1 / 240):
        self.body, self.mass = body, mass
        self.keys_list, self.base, self.bar = keys_list, base, np.asarray(bar, float)
        self.T_to, self.T_s, self.end = T_to, T_s, end
        self.contacts, self.push_start, self.v_speed = contacts, push_start, v_speed
        self.torque, self.balance, self.dt = torque, balance or {}, dt

    def build(self):
        keys = Keys(self.keys_list, base=self.base)
        for t, (off, cts) in self.balance.items():
            keys.set_value("salto", t, balance_salto(self.body, self.mass, keys.value(t), cts, off))
        keys.retangent()
        phases = [Phase("ground", 0.0, self.T_to, "takeoff"),
                  Phase("swing", self.T_to, self.T_s, "swing", bar=self.bar, torque=self.torque),
                  Phase("ground", self.T_s, self.end, "support")]
        eng = Engine(self.body, self.mass, keys, phases, self.contacts)
        # push: the body hangs from the grip (primary) with the feet on the floor (IK); the salto
        # rate at take-off is the swing speed given by the push
        keys.tan_in["salto"][keys.key_index("salto", self.T_to)] = self.v_speed
        self.leg_rates = match_leg_rates(self.body, eng, self.T_to, cap=4000.0)
        c0, v0, Lc = eng.measure(self.T_to, "left")
        Lbar = Lc[0] + self.mass.M * np.cross(c0 - self.bar, v0)[0]
        ph = phases[1]
        # start the swing with the same salto rate the push ends with (the legs, solved by IK in the
        # push and keyed in the air, may differ slightly in speed; this keeps the CM velocity continuous)
        ph.salto0 = keys.value(self.T_to)["salto"]
        ph.L0 = eng.momentum_x(ph, self.T_to + 1e-6, ph.salto0, self.v_speed)[0][0]
        eng.integrate(ph, dt=self.dt)
        tr = ph.track
        # support: continuous salto and salto rate
        s_end = tr["salto"][-1]
        rate = tr["w"][-1]
        keys.set_value("salto", self.T_s, s_end)
        keys.tan_out["salto"][keys.key_index("salto", self.T_s)] = rate
        self.engine, self.Lbar0, self.v_to = eng, Lbar, v0
        return eng
