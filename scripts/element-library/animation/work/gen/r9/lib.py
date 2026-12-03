"""Round 9 helpers for editing specs. Import from work/gen/r9/*.py (run from scripts/element-library/animation)."""
import json, os, copy, sys
sys.path.insert(0, os.getcwd())

ANG = ('torso', 'arm_n', 'arm_f', 'leg_n', 'leg_f')
LIMBS = ('arm_n', 'arm_f', 'leg_n', 'leg_f')


def path(key):
    for ed in ('fig-mag-2025-2028', 'fig-wag-2025-2028'):
        p = f'specs/{ed}/{key}.json'
        if os.path.exists(p): return p
    raise FileNotFoundError(key)


def load(key): return json.load(open(path(key)))


def save(spec, key=None):
    key = key or spec['elementKey']
    try: p = path(key)
    except FileNotFoundError: p = f'specs/{spec["_edition"]}/{key}.json'
    spec.pop('_edition', None)
    json.dump(spec, open(p, 'w'), indent=2); open(p, 'a').write('\n')
    return p


def near(a, ref):
    """a + k*360 closest to ref."""
    return a + 360 * round((ref - a) / 360)


def phases(spec, kind):
    return [(i, ph[kind]) for i, ph in enumerate(spec['timeline']) if kind in ph]


def mirror_rel(pose, axis):
    """Mirror the limbs (and head) of a pose about the line at angle `axis` (absolute): a -> 2*axis - a."""
    q = copy.deepcopy(pose)
    for k in LIMBS:
        if k in q: q[k] = [near(2 * axis - x, x) for x in q[k]]
    if 'head' in q: q['head'] = -q['head']
    return q


def built(spec):
    import io, contextlib, run_spec
    with contextlib.redirect_stdout(io.StringIO()):
        return run_spec.build(spec)


def flight_end_pose(spec, flight_index=-1, landing=False):
    """Angles of the last frame of a flight as the engine drew it (torso and limbs, continuous values);
    landing=True: the touchdown frame right after it (the first frame of the next contact)."""
    sc, tl, fl = built(spec)
    F = tl.frames; ends = [i for i in range(len(F) - 1) if not F[i][2].get('contact') and F[i + 1][2].get('contact')]
    if not F[-1][2].get('contact'): ends.append(len(F) - 1)
    i = ends[flight_index]
    p = F[min(i + 1, len(F) - 1) if landing else i][0]
    return {'torso': p.torso, 'arm_n': list(p.arm_n), 'arm_f': list(p.arm_f), 'leg_n': list(p.leg_n), 'leg_f': list(p.leg_f)}


def xrange_of(spec):
    sc, tl, fl = built(spec)
    xs = [x for p, pel, m in tl.frames for (x, y) in p.joints(pel).values()]
    return min(xs), max(xs), sc.w


def shift(spec, dx):
    """Move every floor@X / mat@X anchor (and [x, y] anchors) by dx px."""
    import re
    def mv(a):
        if isinstance(a, str):
            m = re.match(r'(floor|mat|beam|table)@(-?[\d.]+)$', a)
            return f'{m.group(1)}@{round(float(m.group(2)) + dx, 2)}' if m else a
        if isinstance(a, list): return [round(a[0] + dx, 2), a[1]]
        return a
    for ph in spec['timeline']:
        if 'contact' in ph: ph['contact']['at'] = mv(ph['contact']['at'])
        else: ph['flight']['land']['at'] = mv(ph['flight']['land']['at'])


def joints_at(pose, pinned, point):
    """Joint positions of a pose dict with `pinned` joint at `point`."""
    from authoring import pelvis_of
    from figure import Pose
    pel = pelvis_of(pose, pinned, point)
    p = Pose(torso=pose['torso'], arm_n=tuple(pose['arm_n']), arm_f=tuple(pose['arm_f']), leg_n=tuple(pose['leg_n']),
             leg_f=tuple(pose['leg_f']), head=pose.get('head', 0))
    p.arch = pose.get('arch', 0); p.facing = pose.get('facing', 1)
    return p.joints(pel), pel


def foot_to_floor(pose, pinned, point, side, x, floor_y=268, facing=1):
    """Bend leg `side` so its toe touches (x, floor_y) while `pinned` stays at `point`."""
    from authoring import leg_to
    j, pel = joints_at(pose, pinned, point)
    leg_to(pose, pel, side, (x, floor_y), facing)
    return pose


def engine_joint_before(spec, phase_index, joint):
    """Where the engine draws `joint` on the last frame before timeline phase `phase_index` starts."""
    s = copy.deepcopy(spec); s['timeline'] = s['timeline'][:phase_index]
    sc, tl, fl = built(s)
    p, pel, _ = tl.frames[-1]
    return p.joints(pel)[joint]
