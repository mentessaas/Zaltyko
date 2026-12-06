# animation3d — 3D motion engine for gymnastics elements (prototype)

First version of the engine that turns a coach-level description of an element into a 3D clip for
the gymnast body `gimnasta-f.glb` (MPFB/MakeHuman CC0, built by `docs/prototipos/mortal-3d/tools/build_gymnast.py`).
Output clips (format v3) are read by `docs/prototipos/mortal-3d/visor.html`.

## Run

```bash
python3.12 -m venv ../../../../.venv-anim3d && ../../../../.venv-anim3d/bin/pip install numpy   # numpy only
cd scripts/element-library/animation3d
python build.py                       # all clips; or: python build.py fx_salto_bwd_tucked ub_glide_kip
python build.py --proto <prototype dir> --measures <medidas dir>
# or set ANIM3D_PROTO and ANIM3D_MEASURES; both folders live outside the repository
python posetest.py                    # static pose gallery (clip test_poses) to check the mapping
```

`build.py` writes `<prototype>/clips/<key>.json`, `clips/index.json` (picker list) and
`clips/validation.json` (every validator value, measured-timing checks, deliberate deviations), prints
a report and exits with code 1 if any validator fails. Contact sheets:
`node <prototype>/tools/sheet.mjs <key> side,front,three 12` (Playwright from `repo/node_modules`;
set `ZOOM=0.7` for a closer camera).

## Modules

| file | what it does |
|---|---|
| `skeleton.py` | reads the glb (JSON + BIN chunks), bone names/parents, rest local and world transforms, linear-blend skinning of the mesh. All kinematics use the file's rest offsets, so the viewer (local quaternions + pelvis translation) shows exactly the engine's pose. |
| `anatomy.py` | coach-language pose → bone rotations. Zero pose = standing, feet together, arms by the sides, palms to the thighs; a constant per-bone correction maps the rig's A-pose to it. Channels: spine flex/side/twist, neck, and per side shoulder flex/abd/rot (+ automatic clavicle shrug overhead), elbow, wrist, finger grip, thumb, hip flex/abd/rot, knee, ankle, toe. Two-bone IK for limbs in contact. |
| `mass.py` | segment masses, CM locations and radii of gyration from **de Leva (1996), J. Biomech. 29:1223–1230, Table 4 (female)**, placed on the rig's joints → whole-body CM, inertia tensor, angular momentum (finite differences of segment positions and orientations). Body mass 45 kg (rotations do not depend on it). |
| `spline.py` | per-channel keys, monotone cubic Hermite (no overshoot), explicit tangents where momentum/velocity must be matched. |
| `engine.py` | phases: **ground** (contacts pinned, all limbs in contact by IK, optional CM path), **flight** (CM on a parabola, salto from conservation of angular momentum about the CM, RK4), **swing** (grip pinned on the bar axis, salto from dL/dt = gravity torque [+ muscular torque] about the bar, RK4). |
| `build_common.py` | `FlightElement` (lead-in flight → push → flight → landing with matched CM velocity and momentum), `SwingElement` (hang/push → swing → support), `contact_element` (cartwheel-type elements). |
| `elements.py` | the 4 test elements + the CMU cartwheel. |
| `bvh.py` | BVH reader and direction-based retarget of CMU mocap onto the anatomical channels. |
| `validate.py` | validators (below). `calib.py`: checks against the video measurements. |
| `clip.py` | clip JSON writer (format v3). |

## What is physical and what is prescribed

* **Prescribed (keyframes, coach terms):** body shape over time (all joint angles), the twist profile,
  the body orientation while in contact, contact marks and contact times.
* **Physical:**
  * flight: CM parabola under g = 9.81; the somersault angle is integrated from conservation of the
    angular momentum about the CM with the pose-dependent inertia (and the momentum of moving limbs),
    so tucking speeds the rotation and opening slows it; the momentum is *shot* so the salto lands
    at the target angle;
  * take-off: the push is CM-driven (the CM goes from rest at the bottom of the dip to the take-off
    velocity on a cubic path, the legs follow by IK); the trunk/arm rates at take-off are fitted so the
    angular momentum of the ground motion equals the one the flight needs (continuity, no teleport);
  * landing: CM from the touchdown velocity to rest over 0.20–0.22 s, salto rate fitted to the momentum;
  * swing (kip): salto about the bar integrated from dL/dt = M g (horizontal CM offset); no
    muscular torque term was needed (the shape change pumps the swing); the final front support is keyed;
  * cartwheel: the CM height is solved so the supporting arms are straight; the wheel angle is solved
    in double support so both arms are straight.
* **Twist:** prescribed (smooth 0→360°) with a side tilt of the long axis (13°) as the lever; only the
  somersault component of the momentum is conserved exactly. `validation.json` reports the size of
  the other components (L_y, L_z) as a measure of how far the prescribed twist is from a free twist.

## Validators (fail loudly)

CM parabola in flight, flight acceleration = g, angular momentum drift in flight, skin penetration of
floor and bars (skinned mesh, every 2nd frame), pinned contacts not sliding (< 1 cm), joint ranges
recovered from the final bone rotations (after IK), CM position/velocity continuity at every phase
boundary, CM acceleration (teleport guard), zero-moment point inside the support area during floor
contact, and the measured timings/ratios within the measured range ± 0.05 s.

## Known weaknesses (state on 2026-12-04)

* Validators that still fail: tucked salto — angular-momentum drift 6.0 % in flight (tolerance 3 %;
  it comes from the leg speed at toe-off: IK legs in the push vs keyed legs in the air, capped at
  1200 deg/s); cartwheel — wrist 111 deg at the release of the 2nd hand and ankle dorsiflexion
  -47 deg on the 1st foot landing (limit -45); kip — CM velocity jump 0.16 m/s at take-off (tol 0.12)
  and its timing (hips reach the bar 0.04 s late, crouch less piked than the club video); CMU
  cartwheel — penetration, sliding and joint limits (see validation.json).
* Ground phases are kinematic: the zero-moment point check (advisory) is outside the feet in the
  arm swing of the tucked salto, in the landings and in the cartwheel entry; contact forces are not
  yet a constraint.
* The twist is prescribed: the off-axis momentum (L_y, L_z up to 5 and 11 kg m^2/s against
  L_x = 41) shows it is not a free twist; a proper version should get the twist from an asymmetric
  arm action with the full momentum vector conserved.
* Hands on the floor use a flat palm with the thumb lifted; fingers do not adapt to the floor.
* The rig is a 1.525 m MPFB body; its arms are short compared with an acrobat's, so the CMU take
  needs a lower CM in the support (visible crouch at the first hand).
* Mass-table values were transcribed from the paper, not re-derived.

## Sources and licences

* Body: MPFB / MakeHuman assets, CC0.
* Mass model: de Leva P. (1996) "Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters",
  J. Biomech. 29(9):1223–1230 (values used as published, female table).
* Motion capture: see `reference/cmu/README.md`.
* Apparatus dimensions: FIG apparatus norms (public): low bar 1.70 m, high bar 2.50 m above the floor,
  bar Ø 4 cm, length 2.40 m, 0.20 m landing mat.
