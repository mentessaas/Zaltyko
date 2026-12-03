"""Round 9 check = r8_check plus two things. Run from scripts/element-library/animation:
    python3 work/r9_check.py [--landing key=side,...] specs/<edition>/<key>.json ...
1. Take-off spin: the trunk spin on screen over the 4 frames that end each flight's take-off. When the flight spins
   more than 90 deg and the take-off turned more than 8 deg the other way, the line gets CREV (a round-off or swing
   that turns one way followed by a salto that turns the other way). segs= lists C/F segment spins (flights with
   their take-off spin as a third number).
2. Vault landing side instead of 'always table': Tsukahara / Yurchenko / Kasamatsu / '_bwd' keys are backward saltos
   off the table (land facing the table, 'away' after an odd number of half twists in the last flight); for the
   other vaults the last flight is a forward salto when its screen rotation has the sign of the facing at take-off
   (forward -> 'away', swapped by an odd half-twist count).
3. landsnap: the facing changes on the frames right after a touchdown on the hands (r8_check exempts hand-to-hand
   facing changes as round-off pivots, which hid a snap on the vault table)."""
import json, io, contextlib, sys, os, math
sys.path.insert(0, os.getcwd()); sys.path.insert(0, os.path.join(os.getcwd(), 'work'))
import run_spec
import r8_check


def trunk(p, pel):
    j = p.joints(pel)
    return math.degrees(math.atan2(j['neck'][1] - j['pelvis'][1], j['neck'][0] - j['pelvis'][0]))


def contact_spins(s):
    with contextlib.redirect_stdout(io.StringIO()):
        sc, tl, fl = run_spec.build(s)
    F = tl.frames
    segs, cur, kind = [], [], None
    for i, f in enumerate(F):
        k = 'C' if f[2].get('contact') else 'F'
        if k != kind and cur: segs.append((kind, cur)); cur = []
        kind = k; cur.append(i)
    if cur: segs.append((kind, cur))
    out = []
    for n, (k, seg) in enumerate(segs):
        idx = ([seg[0] - 1] if seg[0] > 0 else []) + seg
        spin, prev = 0, None
        for i in idx:
            a = trunk(F[i][0], F[i][1])
            if prev is not None: spin += (a - prev + 180) % 360 - 180
            prev = a
        out.append((k, round(spin)))
    # take-off direction: trunk spin over the last 4 frames before each flight (release / block)
    crev = []
    for n, (k, seg) in enumerate(segs):
        if k != 'F' or abs(out[n][1]) <= 90 or seg[0] < 5: continue
        w = 0
        for i in range(seg[0] - 4, seg[0] + 1):
            a, b = trunk(F[i-1][0], F[i-1][1]), trunk(F[i][0], F[i][1])
            w += (b - a + 180) % 360 - 180
        out[n] = (k, out[n][1], round(w))
        if abs(w) > 8 and (w > 0) != (out[n][1] > 0): crev.append(n)
    return out, crev, sc, tl


BWD_VAULTS = ('tsuk', 'yurchenko', 'kasamatsu', '_bwd')


def vault_expect(s, tl):
    fl = [ph['flight'] for ph in s['timeline'] if 'flight' in ph]
    key = s['elementKey']
    if any(w in key for w in BWD_VAULTS):   # backward salto off the table (Tsukahara / Yurchenko families)
        tw = abs(fl[-1].get('twist', 0)) - (180 if 'kasamatsu' in key else 0)   # the Kasamatsu's own half twist
        odd = round(abs(tw) / 180) % 2 == 1
        return 'away' if odd else 'table'
    F = tl.frames; last = fl[-1]
    i = len(F) - 1
    while i > 0 and F[i][2].get('contact'): i -= 1
    while i > 0 and not F[i-1][2].get('contact'): i -= 1
    face0 = F[i - 1][0].facing
    fwd = (last['rotation'] > 0) == (face0 > 0)
    odd = round(abs(last.get('twist', 0)) / 180) % 2 == 1
    return 'away' if fwd != odd else 'table'


def run(path, expect=None):
    s = json.load(open(path))
    segs, crev, sc, tl = contact_spins(s)
    if expect is None and s.get('scene') == 'vault': expect = vault_expect(s, tl)
    r = r8_check.analyse(path, expect)
    # facing snap on the two frames right after a flight lands on the hands (r8_check lets hand-to-hand facing changes
    # through as round-off pivots; a touchdown is never a pivot)
    F = tl.frames; hs = []
    for i in range(2, len(F)):
        if F[i-1][0].facing != F[i][0].facing and F[i][2].get('contact') and (not F[i-2][2].get('contact') or not F[i-1][2].get('contact')):
            hs.append(i)
    if hs: r['facing'] = (r['facing'] + ',' if r['facing'] != 'OK' else '') + f'landsnap{hs[:3]}'
    r['segs'] = segs; r['crev'] = crev; r['expect'] = expect
    r['ok'] = r['ok'] and not crev and not hs
    return r


if __name__ == '__main__':
    args = sys.argv[1:]; expect = {}
    if args and args[0] == '--landing':
        for kv in args[1].split(','):
            k, v = kv.split('='); expect[k] = v
        args = args[2:]
    for path in args:
        key = os.path.basename(path)[:-5]
        r = run(path, expect.get(key))
        print(('OK  ' if r['ok'] else 'FAIL'), r['key'], f"prob={r['probs']} mom={r['mom']} spins={r['spins']}",
              'REVERSES' if r['reverses'] else '', 'CREV' if r['crev'] else '',
              f"facing={r['facing']} lean={r['lean']} land={r['land']}({r['expect']})",
              'segs=' + ' '.join(x[0] + '/'.join(map(str, x[1:])) for x in r['segs']))
        for x in r['firstProb']: print('      P:', str(x)[:160])
        for x in r['firstMom']: print('      M:', str(x)[:160])
