"""Facing snap at the landing after an odd number of half twists (r8_check `snap[...]`).
The engine flips `facing` inside the flight (shapes keep the take-off facing), so the contact after it must be
written with the NEW facing and with its limbs mirrored about the trunk (knees and arms toward the new chest side).
Round 8 and earlier specs kept the old facing in the landing keys: the figure snapped back at touchdown and landed
as if it had not twisted. For each such contact (up to the next flight): first key = the flight's last frame with the
new facing; on a foot landing the second key becomes a balanced absorption leaning toward the new chest side; the
other keys are the old keys mirrored left-right (about the vertical), kept continuous with the key before and
with each limb's change capped (32 deg/frame arms, 28 legs) so the mirrored landing never snaps.
Face-on poses (front: 1) keep their geometry and only change facing.
Usage: python3 work/gen/r9/snapfix.py [--arms-up] key [key ...]   (--arms-up: landing arms overhead;
--shapes: also mirror the flight shapes that come after the twist window)"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save, near, LIMBS, flight_end_pose, mirror_rel
FEET = ('ton', 'tof', 'ann', 'anf')


def fix(key, arms_up=False, shapes=False, template=True):
    s = load(key); tl = s['timeline']; changed = []
    fl_idx = [i for i, ph in enumerate(tl) if 'flight' in ph]
    for n, fi in enumerate(fl_idx):
        f = tl[fi]['flight']; tw = abs(f.get('twist', 0))
        if round(tw / 180) % 2 != 1: continue
        f0 = f['shapes'][0]['pose'].get('facing', 1)
        new = -f0
        if shapes:   # shapes after the twist window: limbs mirrored about the trunk (arms stay in front of the new chest)
            w1 = f.get('twistWindow', [0.15, 0.85])[1]
            prev = None
            for sh in f['shapes']:
                if sh['u'] >= w1 - 1e-9:
                    fc = sh['pose'].get('facing', f0); t = sh['pose'].get('torso', 0)
                    q = mirror_rel(sh['pose'], t); q['facing'] = fc
                    for k in LIMBS:   # exact mirror, then the turn nearest to the shape before (no long-way swings)
                        if k in q: q[k] = [near(2 * t - x, r) for x, r in zip(sh['pose'][k], (prev or sh['pose'])[k])]
                    sh['pose'] = q
                prev = sh['pose']
        end = flight_end_pose(s, n, landing=True)
        ref = {k: end[k] for k in LIMBS}
        j = fi + 1
        while j < len(tl) and 'contact' in tl[j]:
            c = tl[j]['contact']
            if c['keys'][0]['pose'].get('facing', 1) == new: break
            for m, kk in enumerate(c['keys']):
                p = kk['pose']
                if p.get('front'):
                    q = dict(p)   # a face-on pose looks the same either way: only the facing changes
                elif j == fi + 1 and m == 0:
                    q = dict(p); q.update({k: list(end[k]) for k in LIMBS}); q['torso'] = p['torso']
                elif template and j == fi + 1 and m == 1 and c['joint'] in FEET:
                    # absorption: balanced squat leaning toward the new chest side (the salto keeps turning that way)
                    up = near(0, p['torso']); f_ = new
                    q = dict(p); q['torso'] = up + 12 * f_
                    for k in ('leg_n', 'leg_f'): q[k] = [up + 180 - 40 * f_, up + 180 + 30 * f_]
                    for k in ('arm_n', 'arm_f'): q[k] = [up + 35 * f_, up + 40 * f_] if not arms_up else [up + 22 * f_, up + 20 * f_]
                    q['head'] = 0
                else:
                    up = near(0, p['torso'])
                    q = mirror_rel(p, up); q['torso'] = near(2 * up - p['torso'], p['torso'])
                    if arms_up:   # arms overhead, a little in front of the new chest (keeps the hands on the canvas)
                        for k in ('arm_n', 'arm_f'):
                            if k in q: q[k] = [p['torso'] + 15 * new, p['torso'] + 12 * new]
                q['facing'] = new
                for k in LIMBS:
                    if k in q:
                        vals = [near(a, r) for a, r in zip(q[k], ref[k])]
                        cap = max(1.0, kk['dt'] * 30) * (32 if k.startswith('arm') else 28)   # deg per frame
                        vals = [r + max(-cap, min(cap, a - r)) for a, r in zip(vals, ref[k])]
                        q[k] = [round(a, 2) for a in vals]; ref[k] = q[k]
                kk['pose'] = q
            changed.append(j); j += 1
    if changed: save(s)
    return changed


if __name__ == '__main__':
    a = sys.argv[1:]; up = '--arms-up' in a; sh = '--shapes' in a
    for k in [x for x in a if not x.startswith('--')]: print(k, 'contacts changed:', fix(k, up, sh))
