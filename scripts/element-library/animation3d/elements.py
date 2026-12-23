"""The test elements. Each builder returns (engine, meta)."""
from __future__ import annotations

import numpy as np

from anatomy import sym
from build_common import FlightElement, feet_targets
from engine import Contact, Grab

D = np.pi / 180.0
STAND = sym(hip_abd=0.0)


def full(**kw):
    """A key that holds every main channel (unlisted ones at 0); root channels only if given."""
    base = dict(sh_flex=0, sh_abd=0, sh_rot=0, elbow=0, wrist=0, hip_flex=0, hip_abd=0, hip_rot=0, knee=0, ankle=0,
                lift=0, spine_flex=0, neck_flex=0)
    extra = sym(**{k: kw.pop(k) for k in list(kw) if k in ("grip", "thumb")})
    side = {k: kw.pop(k) for k in list(kw) if k in base}
    base.update(side)
    root = {k: kw.pop(k) for k in list(kw) if k in ("salto", "twist", "wheel", "yaw", "spine_side", "spine_twist", "neck_twist")}
    out = sym(**{k: v for k, v in base.items() if k not in ("spine_flex", "neck_flex")})
    out.update(spine_flex=base["spine_flex"], neck_flex=base["neck_flex"], **root)
    out.update(kw)
    out.update(extra)
    return out


def feet_contacts(ft, t0, t1, blend=0.0, blend_out=0.0):
    return [Contact("ballc_l", t0, t1, target=ft["l"], blend=blend, blend_out=blend_out, primary=((t0, t1),)),
            Contact("ballc_r", t0, t1, target=ft["r"], blend=blend, blend_out=blend_out)]


# ------------------------------------------------------------------------------------------
def salto_bwd_tucked(body, mass, meas=None):
    ft = feet_targets(body, mass, z=0.0)
    mid = ft["ankle_dz"] + 0.035               # CM over the middle of the foot (slightly before the ankle)
    T_to = 1.02
    stand_c = lambda: feet_contacts(ft, 0, 1)

    # Timing calibrated on the video measurements (fx_salto_bwd_tucked.json, t=0 = arm swing start
    # = 0.15 s here): lowest bend +0.65, take-off +0.87, tightest tuck +0.375 after take-off, opening
    # 0.10 s before landing, flight ~0.61 s, stand 0.73 s after landing.
    def make_keys(T_to, T_land, salto_land):
        L = T_land
        return [
            (0.00, full(sh_flex=178, salto=0)),
            (0.15, full(sh_flex=178, salto=0)),
            (0.40, sym(sh_flex=20)),
            (0.58, full(sh_flex=-35, hip_flex=48, knee=50, elbow=8, spine_flex=10, neck_flex=5, salto=0)),
            (0.80, full(sh_flex=60, hip_flex=80, knee=82, elbow=10, spine_flex=14, neck_flex=0, salto=0)),
            (0.90, sym(lift=0)),
            (T_to, full(sh_flex=165, hip_flex=14, knee=28, lift=38, ankle=45, spine_flex=-4, neck_flex=-8, salto=-8)),
            (T_to + 0.05, full(sh_flex=172, hip_flex=2, knee=2, ankle=45, spine_flex=-4, neck_flex=-6)),
            (T_to + 0.11, full(sh_flex=150, hip_flex=55, knee=60, ankle=45, neck_flex=-2)),
            (T_to + 0.18, full(sh_flex=60, hip_flex=122, knee=128, elbow=45, ankle=45, spine_flex=22, neck_flex=10)),
            (T_to + 0.375, full(sh_flex=50, hip_flex=134, knee=142, elbow=50, ankle=45, spine_flex=26, neck_flex=14)),
            (L - 0.12, full(sh_flex=55, hip_flex=126, knee=132, elbow=45, ankle=45, spine_flex=22, neck_flex=10)),
            (L - 0.05, full(sh_flex=110, hip_flex=48, knee=40, elbow=5, ankle=25, lift=18, spine_flex=6)),
            (L, full(sh_flex=110, hip_flex=42, knee=42, elbow=5, ankle=22, lift=12, spine_flex=8, salto=salto_land)),
            (L + 0.20, full(sh_flex=95, hip_flex=56, knee=60, elbow=5, spine_flex=14, neck_flex=2, salto=-360)),
            (L + 0.73, full(sh_flex=178, salto=-360)),
            (L + 1.05, full(sh_flex=178, salto=-360)),
        ]

    def balance(T_to, T_land):
        st = stand_c()
        land = [Contact("ballc_l", 0, 1, target=ft["l"] - np.array([0, 0, 0]), primary=((0, 1),)), Contact("ballc_r", 0, 1, target=ft["r"])]
        return {0.0: (mid, st), 0.15: (mid, st), 0.58: (mid + 0.01, st), 0.80: (mid + 0.01, st), T_to: (-0.15, st),
                T_land + 0.20: (mid, land), T_land + 0.73: (mid, land), T_land + 1.05: (mid, land)}

    def takeoff_contacts(T_to):
        return feet_contacts(ft, 0.0, T_to, blend=0.0, blend_out=0.10)

    def grabs(T_to, T_land):
        g0, g1 = T_to + 0.18, T_land - 0.12
        return [Grab(s, g0, g1, f"calf_{s}", along=0.11, out=((0.012 if s == "l" else -0.012), 0.0, 0.065), blend=0.07,
                     pole=(0.55, -0.2, -0.8)) for s in ("l", "r")]

    fe = FlightElement(body, mass, make_keys=make_keys, base={"salto": 0.0}, T_to=T_to,
                       takeoff_contacts=takeoff_contacts, land_points=("ballc_l", "ballc_r"),
                       v_target=(2.75, -0.30), salto_land_target=-342.0,
                       fit_in=["salto", "sh_flex", "spine_flex", "neck_flex"], fit_in_scales=[250, 400, 300, 300], push_start=0.80,
                       fit_out=["salto", "spine_flex", "sh_flex"], fit_out_scales=[200, 200, 300], absorb=0.20, end=1.05, grabs_fn=grabs,
                       balance=balance)
    eng = fe.build()
    T_land = fe.T_land
    phases = [
        {"t": 0.0, "name": "Posición inicial", "cue": "Brazos arriba, cuerpo alineado."},
        {"t": 0.15, "name": "Impulso", "cue": "Bajan los brazos por detrás y se flexionan rodillas y caderas."},
        {"t": 0.80, "name": "Batida", "cue": "Los brazos suben con fuerza y las piernas empujan el suelo hacia arriba."},
        {"t": round(T_to + 0.06, 3), "name": "Agrupamiento", "cue": "Rodillas al pecho y manos a las espinillas: así gira más rápido."},
        {"t": round(T_land - 0.10, 3), "name": "Apertura", "cue": "Abre caderas y rodillas antes de ver el suelo para frenar el giro."},
        {"t": round(T_land, 3), "name": "Recepción", "cue": "Pies juntos, rodillas flexionadas para amortiguar."},
        {"t": round(T_land + 0.3, 3), "name": "Final", "cue": "Se estira y termina con los brazos arriba."},
    ]
    meta = dict(key="fx_salto_bwd_tucked", title="Mortal atrás agrupado", apparatus="floor",
                apparatus_params={"floorSize": 12}, phases=phases, events={"takeoff": T_to, "landing": T_land},
                log=fe.log)
    return eng, meta


# ------------------------------------------------------------------------------------------
def salto_bwd_stretched_full_twist(body, mass, meas=None, tilt_sign=None):
    """Layout back salto with a full twist out of a back handspring snap-down.
    Calibrated on fx_salto_bwd_stretched_full_twist.json: rebound contact ~0.08 s, flight ~0.82 s,
    twist between 0.25 and 0.70 of the flight, arms in during the twist, open before landing."""
    ft = feet_targets(body, mass, z=0.0)
    mid = ft["ankle_dz"] + 0.035
    t_td, T_to = 0.20, 0.30
    ts_f, te_f = 0.25, 0.70
    tilt_peak = 13.0 * (tilt_sign if tilt_sign is not None else 1.0)

    def make_keys(T_to, T_land, salto_land):
        L = T_land
        Tf = T_land - T_to
        ts, te = T_to + ts_f * Tf, T_to + te_f * Tf
        tm = 0.5 * (ts + te)
        arms_in = dict(sh_flex=25, sh_abd=-8, elbow=120, sh_rot=-35)
        return [
            (0.00, full(sh_flex=172, hip_flex=4, knee=0, ankle=45, spine_flex=-10, neck_flex=-10)),
            (0.10, full(sh_flex=174, hip_flex=30, knee=2, ankle=40, spine_flex=-2, neck_flex=-6)),
            (t_td, full(sh_flex=176, hip_flex=18, knee=6, lift=22, ankle=35, spine_flex=0, neck_flex=-4, salto=20)),
            (t_td + 0.05, full(sh_flex=176, hip_flex=10, knee=14, lift=14, spine_flex=0, neck_flex=-4)),
            (T_to, full(sh_flex=178, hip_flex=12, knee=26, lift=36, ankle=45, spine_flex=-5, neck_flex=-6, salto=-6)),
            (T_to + 0.06, full(sh_flex=178, hip_flex=-3, ankle=45, spine_flex=-6, neck_flex=-6)),
            (ts - 0.07, {**full(sh_flex=110, sh_abd=-5, elbow=50, hip_flex=0, ankle=45, spine_flex=-2, neck_flex=-2), "sh_rot_l": -20, "sh_rot_r": -20}),
            (ts, {**full(hip_flex=0, ankle=45, spine_flex=0, neck_flex=0, **arms_in), **sym(sh_rot=-35), "twist": 0, "tilt": 0}),
            (tm, {"tilt": tilt_peak}),
            (te, {**full(hip_flex=2, ankle=45, spine_flex=0, neck_flex=0, **arms_in), **sym(sh_rot=-35), "twist": 360, "tilt": 0}),
            (te + 0.09, {**full(sh_flex=70, sh_abd=70, elbow=10, hip_flex=8, ankle=40, spine_flex=2), **sym(sh_rot=0)}),
            (L - 0.05, full(sh_flex=95, sh_abd=40, elbow=5, hip_flex=22, knee=14, ankle=25, lift=20, spine_flex=4)),
            (L, full(sh_flex=95, sh_abd=35, elbow=5, hip_flex=32, knee=32, ankle=22, lift=12, spine_flex=6, salto=salto_land)),
            (L + 0.22, full(sh_flex=90, sh_abd=20, elbow=5, hip_flex=68, knee=72, spine_flex=18, neck_flex=4, salto=-360)),
            (L + 0.75, full(sh_flex=178, salto=-360)),
            (L + 1.05, full(sh_flex=178, salto=-360)),
        ]

    def balance(T_to, T_land):
        land = [Contact("ballc_l", 0, 1, target=ft["l"], primary=((0, 1),)), Contact("ballc_r", 0, 1, target=ft["r"])]
        return {T_land + 0.22: (mid, land), T_land + 0.75: (mid, land), T_land + 1.05: (mid, land)}

    def takeoff_contacts(T_to):
        return [Contact("ballc_l", t_td, T_to, target=ft["l"], blend=0.10, blend_out=0.10, primary=((t_td, T_to),)),
                Contact("ballc_r", t_td, T_to, target=ft["r"], blend=0.10, blend_out=0.10)]

    fe = FlightElement(body, mass, make_keys=make_keys, base={"salto": 0.0, "twist": 0.0, "tilt": 0.0}, T_to=T_to,
                       takeoff_contacts=takeoff_contacts, land_points=("ballc_l", "ballc_r"),
                       v_target=(3.85, -1.6), salto_land_target=-345.0,
                       fit_in=["salto", "sh_flex"], fit_in_scales=[200, 200],
                       fit_out=["salto", "sh_flex"], fit_out_scales=[150, 300], absorb=0.22, end=1.05,
                       balance=balance, lead=dict(t_td=t_td, v_td="auto", L_td=-26.0),
                       L_grid=np.linspace(-15, -90, 16))
    eng = fe.build()
    T_land = fe.T_land
    Tf = T_land - T_to
    ts, te = T_to + ts_f * Tf, T_to + te_f * Tf
    phases = [
        {"t": 0.0, "name": "Final de la flic-flac", "cue": "Las piernas bajan rápido al suelo (látigo) con los brazos arriba."},
        {"t": t_td, "name": "Rebote", "cue": "Contacto corto y cuerpo firme: rebota hacia arriba sin hundirse."},
        {"t": T_to, "name": "Despegue", "cue": "Brazos arriba y cuerpo recto: sube antes de girar."},
        {"t": round(ts - 0.07, 3), "name": "Pirueta", "cue": "Brazos al pecho y cuerpo apretado: gira sobre su eje."},
        {"t": round(te + 0.03, 3), "name": "Apertura", "cue": "Abre los brazos para frenar la pirueta y busca el suelo."},
        {"t": round(T_land, 3), "name": "Recepción", "cue": "Pies juntos, rodillas flexionadas, brazos al frente."},
        {"t": round(T_land + 0.35, 3), "name": "Final", "cue": "Se estira y termina con los brazos arriba."},
    ]
    meta = dict(key="fx_salto_bwd_stretched_full_twist", title="Mortal atrás extendido con pirueta", apparatus="floor",
                apparatus_params={"floorSize": 12}, phases=phases,
                events={"touchdown": t_td, "takeoff": T_to, "landing": T_land, "twist_start": ts, "twist_end": te},
                log=fe.log, fe=fe)
    return eng, meta


def straight_arm_support(eng, times, bend=0.0008):
    """For each time, move the keyed CM height so the farther supporting hand is reached with a
    straight arm (shoulder-to-wrist distance = arm length - bend)."""
    from build_common import secant
    body, sk = eng.body, eng.sk
    K = eng.keys

    def arm_err(t):
        W, P, _ = eng.configure(t)
        errs = []
        for c in eng.active(t):
            if not c.point.startswith("palm") or not (c.t0 <= t <= c.t1):
                continue
            s = c.point[-1]
            hand = sk.i(f"hand_{s}")
            wrist_t = np.asarray(c.target) - (body.point(c.point, W, P) - P[hand])
            L = np.linalg.norm(sk.rest_t[sk.i(f"lowerarm_{s}")]) + np.linalg.norm(sk.rest_t[hand])
            errs.append(np.linalg.norm(wrist_t - P[sk.i(f"upperarm_{s}")]) - (L - bend))
        return np.array(errs)

    def setk(t, y, z):
        K.set_value("com_y", t, y)
        K.set_value("com_z", t, z)
        K.retangent()
    def solve_y(t, y, z):
        for _ in range(10):
            setk(t, y, z)
            e = arm_err(t)
            if len(e) == 0 or abs(e.max()) < 4e-4:
                break
            setk(t, y + 0.01, z)
            j = (arm_err(t).max() - e.max()) / 0.01
            y -= np.clip(e.max() / j, -0.05, 0.05)
        setk(t, y, z)
        return y, arm_err(t)

    for t in times:
        y0, z0 = K.value(t)["com_y"], K.value(t)["com_z"]
        y, e = solve_y(t, y0, z0)
        if len(e) == 2 and K.has_key("wheel", t):
            # two hands: tilt the wheel so the shoulder line follows the hands (both arms straight)
            w0 = K.value(t)["wheel"]
            best = (abs(e[0] - e[1]), y, w0)
            for dw in np.linspace(-24, 24, 17):
                K.set_value("wheel", t, w0 + dw)
                yy, ee = solve_y(t, y, z0)
                if abs(ee[0] - ee[1]) < best[0]:
                    best = (abs(ee[0] - ee[1]), yy, w0 + dw)
            K.set_value("wheel", t, best[2])
            setk(t, best[1], z0)


# ------------------------------------------------------------------------------------------
CARTWHEEL_T = dict(hand1=0.54, hand2=0.72, vertical=0.84, foot1=1.22, foot2=1.43, finish=1.63, end=2.05)


def cartwheel(body, mass, meas=None):
    """Left cartwheel along +Z from a lunge to a lunge facing back. Timing from fx_cartwheel.json
    (medians from the lunge start). Clean technique instead of the measured club-level angles:
    straight arms and knees, straight line through the handstand, straddle of ~160 deg."""
    from build_common import contact_element
    T = CARTWHEEL_T
    h1, h2, vt, f1, f2, fin, end = (T[k] for k in ("hand1", "hand2", "vertical", "foot1", "foot2", "finish", "end"))
    # Body orientation and limb shapes are keyed; the CM follows a keyed arc along the line and
    # every limb in contact is solved by IK onto its mark (hands 0.26 m apart = 0.17 body heights,
    # feet landing 0.45 m apart = 0.29 body heights, as measured).
    zh1, zh2, zf1, zf2 = 0.86, 1.12, 1.70, 2.15
    C = lambda y, z: {"com_y": y, "com_z": z, "com_x": 0.0}
    keys = [
        (0.00, {**full(sh_flex=178, hip_flex_l=55, knee_l=58, hip_flex_r=-22, lift_r=28, hip_abd=-4),
                "yaw": 0, "wheel": 0, "salto": 6, **C(0.82, -0.17)}),
        (0.22, {**full(sh_flex=178, hip_flex_l=70, knee_l=62, hip_flex_r=-28, lift_r=32, hip_abd=-4, spine_flex=4),
                "yaw": -12, "wheel": -12, "salto": 26, **C(0.78, 0.00)}),
        (0.40, {**full(sh_flex=178, hip_flex_l=40, knee_l=40, hip_flex_r=-10, hip_abd_r=55, hip_abd_l=30, ankle_r=40, lift_l=32),
                "yaw": -62, "wheel": -72, "salto": 12, **C(0.72, 0.26)}),
        (h1, {**full(sh_flex=178, hip_flex_l=10, knee_l=15, hip_abd_l=60, hip_abd_r=80, ankle_r=45, lift_l=40), "yaw": -90,
              "wheel": -118, "salto": 0, **C(0.73, 0.52)}),
        (0.62, {"lift_l": 48}),
        (0.40, {"thumb_l": 0, "grip_l": 0}), (0.30, {"lift_l": 26}), (h1 - 0.04, {"thumb_l": -60, "grip_l": -0.3}), (0.93, {"thumb_l": -60, "grip_l": -0.3}), (1.05, {"thumb_l": 0, "grip_l": 0}),
        (h2 - 0.18, {"thumb_r": 0, "grip_r": 0}), (h2 - 0.04, {"thumb_r": -60, "grip_r": -0.3}), (1.26, {"thumb_r": -60, "grip_r": -0.3}), (1.38, {"thumb_r": 0, "grip_r": 0}),
        (h2, {**full(sh_flex=178, hip_abd_l=70, hip_abd_r=84, ankle=45), "yaw": -90, "wheel": -152, "salto": 0, **C(0.74, 0.80)}),
        (vt, {**full(sh_flex=178, hip_abd=80, ankle=45), "yaw": -90, "wheel": -180, "salto": 0, **C(0.76, 0.99)}),
        (1.03, {**full(sh_flex=178, hip_abd_l=84, hip_abd_r=72, ankle=45), "yaw": -90, "wheel": -212, "salto": 0, **C(0.75, 1.22)}),
        (f1, {**full(sh_flex=178, hip_abd_l=80, hip_abd_r=55, ankle_l=45, lift_r=25), "yaw": -90, "wheel": -255, "salto": 0,
              **C(0.80, 1.48)}),
        (1.30, {"lift_r": 32}), (1.45, {"lift_r": 0}), (1.32, {"hip_abd_l": 55, "hip_flex_l": 0}),
        (f2, {**full(sh_flex=178, hip_abd_l=45, hip_abd_r=25, knee_r=25, lift_l=10), "yaw": -110, "wheel": -335, "salto": 0,
              **C(0.74, 1.84)}),
        (1.52, {"lift_l": 0}),
        (fin, {**full(sh_flex=178, hip_flex_r=48, knee_r=50, hip_flex_l=-20, hip_abd=-4, lift_l=20), "yaw": -180, "wheel": -360,
               "salto": -4, **C(0.80, 1.90)}),
        (end, {**full(sh_flex=178, hip_flex_r=48, knee_r=50, hip_flex_l=-20, hip_abd=-4, lift_l=20), "yaw": -180, "wheel": -360,
               "salto": -4, **C(0.80, 1.90)}),
    ]
    P0 = lambda z: np.array([0.0, 0.0, z])
    cts = [
        Contact("ballc_l", 0.0, h1 - 0.02, target=P0(0.0), blend=0.0, blend_out=0.10),
        Contact("ballc_r", 0.0, 0.12, target=P0(-0.50), blend=0.0, blend_out=0.10),
        Contact("palm_l", h1, 0.93, target=P0(zh1), heading=-90, blend=0.16, blend_out=0.10),
        Contact("palm_r", h2, 1.26, target=P0(zh2), heading=-90, blend=0.10, blend_out=0.06),
        Contact("ballc_r", f1, end, target=P0(zf1), blend=0.14),
        Contact("ballc_l", f2, end, target=P0(zf2), blend=0.05),
    ]
    # straight arms in the support: CM height re-solved at sample times so that the farther hand is
    # reached with a straight arm (the keyed CM heights above are only the first guess)
    from spline import Keys as _K
    guess = _K(keys, base={"yaw": 0, "wheel": 0, "salto": 0})
    samples = [round(x, 3) for x in np.arange(h1, 1.27, 0.02)]
    keys = [(t, ({k: v for k, v in d.items() if k not in ("com_y", "com_z", "com_x")} if h1 - 1e-6 < t < 1.27 else d))
            for t, d in keys] + \
        [(t, {"com_y": float(guess.value(t)["com_y"]), "com_z": float(guess.value(t)["com_z"]), "com_x": 0.0,
              **({"wheel": float(guess.value(t)["wheel"])} if h2 < t < 0.93 and abs(t - vt) > 0.011 else {})})
         for t in samples]
    eng = contact_element(body, mass, keys, {"yaw": 0, "wheel": 0, "salto": 0}, cts, end)
    straight_arm_support(eng, samples)
    straight_arm_support(eng, samples)
    phases = [
        {"t": 0.0, "name": "Estocada", "cue": "Pierna adelantada flexionada, brazos arriba pegados a las orejas."},
        {"t": 0.25, "name": "Entrada", "cue": "Se inclina hacia delante y gira de lado; la pierna de atrás sube con fuerza."},
        {"t": h1, "name": "Primera mano", "cue": "Mano en la línea, brazo recto: una mano, la otra, un pie, el otro."},
        {"t": h2, "name": "Segunda mano", "cue": "La segunda mano un palmo más allá, en la misma línea."},
        {"t": vt, "name": "Vertical", "cue": "Paso por la vertical con piernas muy abiertas y cuerpo en línea recta."},
        {"t": f1, "name": "Primer pie", "cue": "Baja primero la pierna que subió primero, cerca de las manos."},
        {"t": f2, "name": "Segundo pie", "cue": "El segundo pie cae más lejos, en la misma línea."},
        {"t": fin, "name": "Final", "cue": "Termina en estocada mirando hacia donde empezó, brazos arriba."},
    ]
    meta = dict(key="fx_cartwheel", title="Rueda lateral", apparatus="floor", apparatus_params={"floorSize": 12},
                phases=phases, events=dict(T), contacts=cts, extra_bones=["thumb_01_l", "thumb_02_l", "thumb_01_r", "thumb_02_r"])
    return eng, meta


# ------------------------------------------------------------------------------------------
# Uneven bars (FIG apparatus norms, public): low bar 1.70 m and high bar 2.50 m above the floor,
# bar diameter 4 cm, length 2.40 m; 0.20 m landing mat. World y = 0 is the top of the mat.
UB = dict(lowBarHeight=1.70, highBarHeight=2.50, lowBarZ=0.0, highBarZ=1.50, barRadius=0.02, barLength=2.40,
          matThickness=0.20, matWidth=3.0, matLength=6.0, matCenterZ=0.4)


def glide_kip(body, mass, meas=None, Tt=0.55, v_speed=-120.0, torque=None, shape=None):
    """Glide kip on the low bar (piked glide, legs together). Timing targets from ub_glide_kip.json
    (from take-off): glide end 0.58, feet to bar 1.05, hips reach bar 1.43, front support 1.68."""
    from build_common import SwingElement
    y_bar = UB["lowBarHeight"] - UB["matThickness"]
    bar = np.array([0.0, y_bar, UB["lowBarZ"]])
    hx = 0.19
    S = shape or {}
    rel = lambda x: Tt + x
    T_s = rel(S.get("t_hips", 1.43))
    end = rel(2.15)
    keys = [
        (0.00, {**full(sh_flex=90, elbow=5), "salto": 0}),
        (0.30, {**full(sh_flex=130, grip=1, lift=25), "salto": 12}),
        (0.45, {**full(sh_flex=178, grip=1, hip_flex=105, knee=95, lift=8, spine_flex=8), "salto": 36}),
        (Tt, {**full(sh_flex=176, grip=1, hip_flex=100, knee=40, lift=30, ankle=40, spine_flex=6), "salto": 34}),
        (rel(0.06), full(sh_flex=152, grip=1, hip_flex=100, knee=18, ankle=45, spine_flex=5)),
        (rel(0.14), full(sh_flex=155, grip=1, hip_flex=82, knee=0, ankle=45, spine_flex=4)),
        (rel(0.35), full(sh_flex=162, grip=1, hip_flex=S.get("hip_bottom", 52), ankle=45, spine_flex=0)),
        (rel(S.get("t_ext", 0.58)), full(sh_flex=165, grip=1, hip_flex=S.get("hip_ext", 18), ankle=45, spine_flex=-4)),
        (rel(0.74), full(sh_flex=160, grip=1, hip_flex=75, ankle=45, spine_flex=4)),
        (rel(S.get("t_pike", 1.05)), full(sh_flex=S.get("sh_pike", 135), grip=1, hip_flex=S.get("hip_pike", 142), ankle=45, spine_flex=20, neck_flex=8)),
        (rel(1.25), full(sh_flex=S.get("sh_mid", 95), grip=1, hip_flex=95, ankle=45, spine_flex=12, neck_flex=4)),
        (T_s, {**full(sh_flex=S.get("sh_hips", 45), grip=1, hip_flex=60, ankle=45, spine_flex=4), "salto": 0}),
        (rel(1.68), {**full(sh_flex=S.get("sh_sup", 22), grip=1, hip_flex=S.get("hip_sup", 6), ankle=45, spine_flex=-4, neck_flex=0), "salto": S.get("salto_sup", 22)}),
        (end, {**full(sh_flex=S.get("sh_sup", 22), grip=1, hip_flex=S.get("hip_sup", 6), ankle=45, spine_flex=-4), "salto": S.get("salto_sup", 22)}),
    ]
    ft = feet_targets(body, mass, z=-0.58)
    cts = [
        Contact("ballc_l", 0.0, Tt, target=ft["l"], blend=0.0, blend_out=0.10, primary=((0.0, 0.30),)),
        Contact("ballc_r", 0.0, Tt, target=ft["r"], blend=0.0, blend_out=0.10),
        Contact("grip_l", 0.30, end, target=bar + np.array([hx, 0, 0]), blend=0.22, primary=((0.30, Tt), (T_s, end))),
        Contact("grip_r", 0.30, end, target=bar + np.array([-hx, 0, 0]), blend=0.22),
    ]
    sup = [Contact("grip_l", 0, 1, target=bar + np.array([hx, 0, 0]), primary=((0, 1),)),
           Contact("grip_r", 0, 1, target=bar + np.array([-hx, 0, 0]))]
    se = SwingElement(body, mass, keys_list=keys, base={"salto": 0.0}, bar=bar, T_to=Tt, T_s=T_s, end=end,
                      contacts=cts, push_start=0.45, v_speed=v_speed, torque=torque,
                      balance={})
    eng = se.build()
    phases = [
        {"t": 0.0, "name": "Preparación", "cue": "De pie frente a la barra baja, brazos al frente."},
        {"t": 0.30, "name": "Agarre", "cue": "Agarra la barra con los brazos estirados, caderas atrás."},
        {"t": Tt, "name": "Planeo", "cue": "Salta y deslízate por debajo de la barra con las piernas juntas y estiradas."},
        {"t": rel(0.58), "name": "Extensión", "cue": "Cuerpo largo al final del planeo, pies cerca de la colchoneta."},
        {"t": rel(0.80), "name": "Tobillos a la barra", "cue": "Sube los pies rápido hasta la barra, piernas rectas."},
        {"t": rel(1.15), "name": "Kip", "cue": "Empuja las piernas y baja los brazos: la barra sube por las piernas hasta la cadera."},
        {"t": rel(1.60), "name": "Apoyo", "cue": "Termina en apoyo, brazos rectos y cuerpo firme."},
    ]
    up = dict(UB)
    meta = dict(key="ub_glide_kip", title="Kip en la barra baja", apparatus="uneven_bars", apparatus_params=up,
                phases=phases, events={"takeoff": Tt, "hips": T_s, "support": rel(1.68)}, grip=True, floor_y=0.0,
                bar_axes=[(y_bar, UB["lowBarZ"], UB["barRadius"]),
                          (UB["highBarHeight"] - UB["matThickness"], UB["highBarZ"], UB["barRadius"])],
                se=se, bar=bar)
    return eng, meta


# ------------------------------------------------------------------------------------------
def cartwheel_cmu(body, mass, meas=None, take="88_07"):
    """CMU 88_07 (acrobat, right-handed cartwheel travelling -Z), mirrored to a left cartwheel along
    +Z, retargeted to the anatomical channels and cleaned to gymnastics technique: straight knees
    and elbows when free or supporting, pointed toes in the air, straddle opened to ~160 deg in
    the inverted part, contacts re-pinned on one line with the same CM-driven contact engine."""
    from pathlib import Path
    import bvh as B
    from build_common import contact_element
    here = Path(__file__).resolve().parent
    mo = B.BVH(here / "reference" / "cmu" / f"{take}.bvh")
    step = 4                                      # 120 fps -> 30 fps keys
    frames = list(range(4, len(mo.data), step))     # frame 0 is the T-pose added by the BVH conversion
    ch, pos, scale = B.retarget(mo, body, frames, mirror=True, refl=np.diag([1.0, 1.0, -1.0]))
    dt = mo.dt * step
    ts = np.arange(len(frames)) * dt
    n = len(ts)
    # contacts: wrist / toe close to the floor and slow
    floor = min(pos["toe_l"][:, 1].min(), pos["toe_r"][:, 1].min())

    def spans(y, v, thr, vthr=0.8):
        on = (y - floor < thr) & (v < vthr)
        out, k = [], 0
        while k < n:
            if on[k]:
                j = k
                while j + 1 < n and on[j + 1]:
                    j += 1
                if j > k:
                    out.append((k, j))
                k = j + 1
            else:
                k += 1
        return out
    speed = {k: np.r_[0, np.linalg.norm(np.diff(p, axis=0), axis=1) / dt] for k, p in pos.items()}
    cts, events = [], {}
    z0 = None
    for name, key, thr in (("palm_l", "hand_l", 0.13), ("palm_r", "hand_r", 0.13), ("ballc_l", "toe_l", 0.06), ("ballc_r", "toe_r", 0.06)):
        base = pos[key][:, 1].min() - floor if key.startswith("hand") else 0.0
        for a, b in spans(pos[key][:, 1] - base, speed[key], thr, 9.0 if key.startswith("hand") else 0.8):
            zc = float(np.median(pos[key][a:b + 1, 2]))
            cts.append([name, ts[a], ts[b], zc])
    zmin = min(c[3] for c in cts if c[1] < 0.05)          # start feet at z ~ 0
    dz = -zmin
    contacts = []
    T_end = ts[-1]
    for name, t0, t1, zc in sorted(cts, key=lambda c: c[1]):
        hand = name.startswith("palm")
        start = t0 < 0.05
        contacts.append(Contact(name, float(t0), float(min(t1, T_end) if t1 < T_end - 0.05 else T_end),
                                target=np.array([0.0, 0.0, zc + dz]), heading=-90 if hand else None,
                                blend=0.0 if start else (0.10 if hand else 0.08), blend_out=0.0 if t1 >= T_end - 0.05 else 0.08))
        events.setdefault(name, []).append(round(float(t0), 3))
    # cleaned channels as keys
    inv = np.zeros(n, bool)
    keys = []
    from mathutil import rx as _rx
    for k in range(n):
        v = {c: float(ch[c][k]) for c in ch}
        t = ts[k]
        in_contact = {c.point: c.t0 - 0.02 <= t <= c.t1 + 0.02 for c in contacts}
        for s in ("l", "r"):
            foot_on = any(c.point == f"ballc_{s}" and c.t0 - 0.02 <= t <= c.t1 + 0.02 for c in contacts)
            v[f"elbow_{s}"] = 0.0                                   # straight arms
            if not foot_on:
                v[f"knee_{s}"] = 0.0                                # straight legs in the air
                v[f"ankle_{s}"] = 45.0                              # pointed toes
        # inverted part: straight line through the body, wide straddle (~160 deg)
        upside = np.cos(np.radians(v["wheel"])) * np.cos(np.radians(v["salto"])) < -0.3
        inv[k] = upside
        if upside:
            v["spine_flex"] *= 0.3
            v["spine_side"] *= 0.3
            for s in ("l", "r"):
                v[f"hip_flex_{s}"] *= 0.3
                v[f"hip_abd_{s}"] = max(v[f"hip_abd_{s}"], 78.0)
        v["spine_twist"] *= 0.5
        for s in ("l", "r"):
            palm = any(c.point == f"palm_{s}" and c.t0 - 0.1 <= t <= c.t1 + 0.05 for c in contacts)
            v[f"thumb_{s}"] = -60.0 if palm else 0.0
            v[f"grip_{s}"] = -0.3 if palm else 0.0
            v[f"lift_{s}"] = 25.0 if t < 0.35 else 0.0       # on the balls of the feet in the entry
        keys.append((round(float(t), 4), v))
    # CM path: rig CM placed at the performer's hips trajectory (scaled, mirrored)
    from engine import root_rot
    from anatomy import PARAMS
    for k in range(n):
        t, v = keys[k]
        pose = {p: v.get(p, 0.0) for p in PARAMS}
        W, P = body.world(pose, root_rot(v), np.zeros(3), fingers=False)
        c = mass.com(W, P) - P[body.sk.i("pelvis")]
        hip = pos["hips"][k] + np.array([0.0, -floor, dz])
        v.update(com_x=0.0, com_y=float(hip[1] + c[1]), com_z=float(hip[2] + c[2]))
    eng = contact_element(body, mass, keys, {"yaw": 0, "wheel": 0, "salto": 0}, contacts, T_end)
    # hands on the performer's marks (projected on the line); the gymnast's arms are shorter than
    # the acrobat's, so the CM height is re-solved for straight-arm support
    hand_ts = [t for t, _ in keys if any(c.point.startswith("palm") and c.t0 <= t <= c.t1 for c in contacts)]
    straight_arm_support(eng, hand_ts)
    straight_arm_support(eng, hand_ts)
    order = sorted([(min([x for x in v if x > 0.05] or [9.9]), k) for k, v in events.items()])
    names = {"palm_l": "Primera mano", "palm_r": "Segunda mano", "ballc_r": "Primer pie", "ballc_l": "Segundo pie"}
    phases = [{"t": 0.0, "name": "Entrada", "cue": "Paso adelante y brazos arriba (captura de un acróbata, limpiada)."}]
    for t, k in order:
        if 0.05 < t < 9:
            phases.append({"t": t, "name": names[k], "cue": "Una mano, la otra, un pie, el otro, en la misma línea."})
    meta = dict(key="fx_cartwheel_cmu", title="Rueda lateral (captura CMU)", apparatus="floor",
                apparatus_params={"floorSize": 12}, phases=phases, events={k: v for k, v in events.items()},
                contacts=contacts, source="captura-cmu", scale=scale,
                notes=f"CMU {take} (acróbata), espejada y reorientada, limpiada a técnica de gimnasia y re-anclada.",
                extra_bones=["thumb_01_l", "thumb_02_l", "thumb_01_r", "thumb_02_r"])
    return eng, meta
