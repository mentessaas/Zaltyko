"""(Round 9b: also used for bb_lobaznyuk_arabian_salto_tucked, bb_jump_fwd_half_twist_salto_bwd_tucked and
mfx_jump_fwd_half_turn_double_salto_bwd_tucked, found by work/r9_saltodir2.py.)
Beam dismounts named backward (salto_bwd, gainer) turned clockwise while facing +1 (a forward salto: the take-off
leans back, then the body turns head-forward), and those named forward turned counter-clockwise (backward). Found by
work/r9_saltodir.py. Flip the salto's rotation sign and keep the landing poses continuous (torso and limbs shifted by
one full turn of 720 deg the other way). Shapes are relative to the trunk, so tucks and pikes are unchanged.
Usage: python3 work/gen/r9/bb_salto_direction.py key [key ...]"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save
LIMBS = ('arm_n', 'arm_f', 'leg_n', 'leg_f')
for key in ([] if any(a.startswith('--') for a in sys.argv[1:]) else sys.argv[1:]):
    s = load(key); tl = s['timeline']
    i = max((j for j, ph in enumerate(tl) if 'flight' in ph), key=lambda j: abs(tl[j]['flight']['rotation']))
    f = tl[i]['flight']; old = f['rotation']; f['rotation'] = -old
    shift = -2 * old   # landing torso = take-off + rotation
    for ph in tl[i + 1:]:
        if 'flight' in ph: break
        for k in ph['contact']['keys']:
            p = k['pose']; p['torso'] += shift
            for n in LIMBS: p[n] = [a + shift for a in p[n]]
    save(s); print(key, 'rotation', old, '->', -old)


def lean_back_takeoff(key, torso=-15, dt=0.16):
    """The take-off of a backward salto must not swing the trunk forward again (CREV): end it leaning back, with the
    same 0.16 s last interval as the other beam saltos (0.3 s made the launch fit swing the trunk 34 deg forward)."""
    s = load(key); kk = s['timeline'][0]['contact']['keys'][-1]; kk['dt'] = dt; k = kk['pose']
    d = torso - k['torso']; k['torso'] = torso
    for n in ('arm_n', 'arm_f'): k[n] = [a + d for a in k[n]]
    save(s); print(key, 'take-off trunk ->', torso)


if __name__ == '__main__' and sys.argv[1:] == ['--gainer-takeoff']:
    lean_back_takeoff('bb_dismount_gainer_salto_tucked_or_piked_end')


def mirror_to_backward_travel(key):
    """Plain backward saltos (not gainers) also travelled forward (+x while facing +1). After the rotation flip above,
    mirror every pose left-right (facing -1, back towards the landing side) and turn the rotation back, keeping the
    take-off and landing points: she now travels backward and turns backward (clockwise for facing -1)."""
    import copy
    def mp(p):
        q = copy.deepcopy(p); q['torso'] = -q['torso']
        for n in ('arm_n', 'arm_f', 'leg_n', 'leg_f'):
            if n in q: q[n] = [-a for a in q[n]]
        if 'head' in q: q['head'] = -q['head']
        q['facing'] = -q.get('facing', 1); return q
    s = load(key)
    for ph in s['timeline']:
        if 'contact' in ph:
            for k in ph['contact']['keys']: k['pose'] = mp(k['pose'])
        else:
            ph['flight']['rotation'] = -ph['flight']['rotation']
            for sh in ph['flight']['shapes']: sh['pose'] = mp(sh['pose'])
    save(s); print(key, 'mirrored: travels backward')


if __name__ == '__main__' and sys.argv[1:2] == ['--mirror']:
    for k in sys.argv[2:]: mirror_to_backward_travel(k)


if __name__ == '__main__' and sys.argv[1:2] == ['--takeoff-dt']:
    # mirrored backward doubles: a 0.2 s last take-off interval keeps the launch speed continuous (0.16 s gave 1.5-1.6 m/s)
    for k in sys.argv[2:]:
        s = load(k); s['timeline'][0]['contact']['keys'][-1]['dt'] = 0.2
        if 'twist' in k: s['timeline'][1]['flight']['riseM'] = 0.9   # twisting doubles: 0.94 -> 0.9 m
        save(s); print(k, 'last take-off interval 0.2 s')


if __name__ == '__main__' and sys.argv[1:] == ['--arabian-double-takeoff']:
    # round 9b: after the flip, the push-off (back to vertical in 0.05 s) turned the trunk forward 11 deg at
    # release (CREV); end it 5 deg back. More lean or a longer interval breaks the launch fit (momentum warning).
    s = load('bb_dismount_arabian_double_salto_fwd_tucked'); kk = s['timeline'][0]['contact']['keys'][-1]
    kk['dt'] = 0.05; kk['pose'].update(torso=-5, arm_n=[0, 0], arm_f=[0, 0]); save(s); print('arabian double take-off -5')
