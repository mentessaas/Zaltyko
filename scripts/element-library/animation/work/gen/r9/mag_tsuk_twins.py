"""MAG Tsukahara with a full / double twist (mvt_tsukahara_stretched_twist_360, mvt_tsukahara_tucked_twist_720) had no
turn onto the table: a handspring entry, a forward 1 1/2 salto off it and a landing with the back to the table. They are
the same vaults as the accepted WAG vt_tsuk_bwd_layout_tw360 / vt_tsuk_bwd_tuck_tw720 (round 5-6: half turn onto the
table, backward salto, landing facing the table), so they take those timelines, as round 6 did for the untwisted ones."""
import sys, os, copy
sys.path.insert(0, os.path.dirname(__file__))
from lib import load, save
for mag, wag in (('mvt_tsukahara_stretched_twist_360', 'vt_tsuk_bwd_layout_tw360'),
                 ('mvt_tsukahara_tucked_twist_720', 'vt_tsuk_bwd_tuck_tw720')):
    m, w = load(mag), load(wag)
    m['timeline'] = copy.deepcopy(w['timeline'])
    for k in ('poster', 'holdS', 'view'): m[k] = copy.deepcopy(w[k])
    print(save(m))
