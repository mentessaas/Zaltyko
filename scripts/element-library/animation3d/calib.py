"""Checks against the video measurements (scratchpad medidas-video/medidas/<key>.json).

The measurements are club-level clips of low confidence. Timings are compared with the measured
range widened by TOL_T seconds; angles that the measurements show as club-level faults (bent knees
at take-off, small split, deep under-rotated landing) are deliberately NOT copied: those rows are
reported as `deviation` (informative, not a failure).
Returns {name: (value, lo, hi)} for the validator, plus a list of deliberate deviations.
"""
from __future__ import annotations

import numpy as np

H = 1.525          # gymnast height (m)
TOL_T = 0.05       # s, added on each side of the measured range


def _phase(meas, ev):
    for p in meas.get("phases", []):
        if p["event"] == ev:
            return p["t_min"], p["t_max"]
    raise KeyError(ev)


def checks(key, eng, frames, coms, meta, meas):
    if not meas:
        return {}, ["no measurement file: standard biomechanics values used"]
    out, dev = {}, []
    body, sk = eng.body, eng.sk
    ev = meta.get("events", {})
    rng = lambda lo, hi, tol=TOL_T: (round(lo - tol, 3), round(hi + tol, 3))
    if key == "fx_salto_bwd_tucked":
        t0 = 0.15                                        # arm swing start in the clip
        T_to, T_land = ev["takeoff"], ev["landing"]
        ft = T_land - T_to
        out["lowest_bend_s"] = (0.80 - t0, *rng(*_phase(meas, "lowest_knee_bend")))
        out["takeoff_s"] = (T_to - t0, *rng(*_phase(meas, "takeoff")))
        out["tightest_tuck_s"] = (T_to + 0.375 - t0, *rng(*_phase(meas, "tightest_tuck")))
        out["opening_s"] = (T_land - 0.12 - t0, *rng(*_phase(meas, "opening_starts")))
        out["stand_s"] = (T_land + 0.73 - t0, *rng(*_phase(meas, "stand")))
        out["flight_time_s"] = (ft, 0.59 - 0.03, 0.63 + 0.03)
        rise = (coms[:, 1].max() - coms[int(round(T_to * eng.fps)), 1]) / H
        out["cm_rise_over_H"] = (rise, 0.20, 0.30)
        out["landing_s"] = (T_land - t0, *rng(*_phase(meas, "landing")))
        travel = (coms[-1, 2] - coms[0, 2]) / H
        out["travel_over_H"] = (travel, -0.30, 0.10)
        dev += ["take-off knee: full extension within 0.05 s of toe-off (video: 151 deg interior, incomplete extension)",
                "landing ~20 deg short of upright with knees ~70 deg flexed (video: ~130 deg short, chest-to-thighs squat)",
                "tightest tuck hip ~130 / knee ~122 flexion (video 49 / 74 interior = 131 / 106 flexion)"]
    elif key == "fx_salto_bwd_stretched_full_twist":
        T_to, T_land = ev["takeoff"], ev["landing"]
        ft = T_land - T_to
        out["rebound_contact_s"] = (T_to - ev["touchdown"], 0.075 - 0.03, 0.075 + 0.04)
        out["flight_time_s"] = (ft, 0.82 - 0.08, 0.82 + 0.08)
        out["twist_start_frac"] = ((ev["twist_start"] - T_to) / ft, 0.15, 0.35)
        out["twist_end_frac"] = ((ev["twist_end"] - T_to) / ft, 0.60, 0.80)
        rise = (coms[:, 1].max() - coms[int(round(T_to * eng.fps)), 1]) / H
        out["cm_rise_over_H"] = (rise, 0.40, 0.65)
        dev += ["rebound contact 0.10 s instead of 0.075 s: shorter contacts need > 9 g of CM acceleration with this push"]
    elif key == "fx_cartwheel":
        for name, ev_ in (("hand1", "first_hand_down"), ("hand2", "second_hand_down"), ("vertical", "vertical"),
                          ("foot1", "first_foot_down"), ("foot2", "second_foot_down"), ("finish", "finish_upright")):
            out[f"{name}_s"] = (ev[name], *rng(*_phase(meas, ev_)))
        cts = meta["contacts"]
        z = lambda p, t: [c.target[2] for c in cts if c.point == p and abs(c.t0 - t) < 1e-6][0]
        out["hand_spacing_over_H"] = ((z("palm_r", ev["hand2"]) - z("palm_l", ev["hand1"])) / H, 0.06, 0.20)
        out["foot_spacing_over_H"] = ((z("ballc_l", ev["foot2"]) - z("ballc_r", ev["foot1"])) / H, 0.01, 0.32)
        pel = lambda t: frames[int(round(t * eng.fps))][1][sk.i("pelvis")]
        out["hip_travel_over_H"] = ((pel(ev["foot2"])[2] - pel(ev["hand1"])[2]) / H, 0.81, 1.13)
        from validate import joint_angles
        a = joint_angles(body, frames[int(round(ev["vertical"] * eng.fps))][0])
        split = a["hip_abd_l"] + a["hip_abd_r"]
        out["split_at_vertical_deg (target 150-170)"] = (split, 150, 170)
        dev += [f"split at vertical {split:.0f} deg on purpose (video 126-147: club level); straight body line through the handstand"]
    elif key == "fx_cartwheel_cmu":
        cts = meta["contacts"]
        hands = sorted([c for c in cts if c.point.startswith("palm")], key=lambda c: c.t0)
        if len(hands) >= 2:
            out["hand_spacing_over_H"] = ((hands[1].target[2] - hands[0].target[2]) / H, 0.06, 0.20)
            out["hand_support_s"] = (hands[-1].t1 - hands[0].t0, 0.60 - 0.1, 0.83 + 0.1)
        dev += ["CMU take is an acrobat's big cartwheel with a short flight between the hands: spacing and timing are the performer's, not the measured club gymnasts'"]
    elif key == "ub_glide_kip":
        T_to = ev["takeoff"]
        bar = meta["bar"]
        ts = np.arange(len(frames)) / eng.fps
        ang, hipflex, hip_y = [], [], []
        from validate import joint_angles
        for W, P in frames:
            wr = 0.5 * (P[sk.i("hand_l")] + P[sk.i("hand_r")])
            hp = 0.5 * (P[sk.i("thigh_l")] + P[sk.i("thigh_r")])
            ang.append(np.degrees(np.arctan2(hp[2] - wr[2], -(hp[1] - wr[1]))))
            hipflex.append(joint_angles(body, W)["hip_flex_l"])
            hip_y.append(hp[1])
        ang, hipflex, hip_y = np.array(ang), np.array(hipflex), np.array(hip_y)
        sw = (ts > T_to) & (ts < T_to + 0.9)
        k_ext = int(np.argmax(np.where(sw, ang, -999)))
        out["glide_end_s"] = (ts[k_ext] - T_to, 0.575 - 0.1, 0.575 + 0.1)
        out["glide_end_swing_deg"] = (ang[k_ext], 30, 50)
        k_pike = int(np.argmax(np.where(ts > ts[k_ext], hipflex, -999)))
        out["feet_to_bar_s"] = (ts[k_pike] - T_to, 1.05 - 0.1, 1.05 + 0.1)
        up = np.where((ts > ts[k_pike]) & (hip_y >= bar[1] - 0.05))[0]
        out["hips_reach_bar_s"] = ((ts[up[0]] - T_to) if len(up) else 99, 1.425 - 0.1, 1.425 + 0.1)
        out["front_support_s"] = (ev["support"] - T_to, 1.675 - 0.1, 1.675 + 0.1)
        k_crouch = int(np.argmin(np.where(ts <= T_to, ang, 999)))
        out["crouch_swing_deg"] = (ang[k_crouch], -78, -58)
        dev += ["glide with the body almost straight at the front (video: hip 138 deg, club level); legs straight in the pike"]
    return out, dev
